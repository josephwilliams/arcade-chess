import { createHash, randomInt } from "node:crypto";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync, type StatementSync } from "node:sqlite";
import { STANDARD } from "../shared/chess";
import { today } from "../shared/dares";
import { DEFAULT_LOOKS, type LookKind, type Looks } from "../shared/looks";
import { isMember } from "../lib/pass";
import { nameFrom } from "../shared/names";
import { startingBot } from "../shared/wardrobe";
import type { Color, EndReason, HistoryGame, Leader, PastGame, PlayerInfo, Profile, PublicProfile, RatingChange, Standing, TimeControlId } from "../shared/protocol";
import type { Slot } from "../shared/wardrobe";
import type { ServerStats } from "../shared/admin";
import { HISTORY_PAGE, LEADERS_SHOWN, START_RATING } from "./tuning";

interface PlayerRow {
  id: string;
  name: number;
  bot: number;
  rating: number;
  games: number;
  wins: number;
  streak: number;
  best_streak: number;
  goo: string;
  piece: string;
  hat: string | null;
  dance: string | null;
  dare_day: number;
  dare_streak: number;
  username: string | null;
  weapon: string | null;
  board: string | null;
  pieces: string | null;
  tint: string | null;
  /** 1 once signed in. Only members are ranked: the anonymous profiles from before accounts stay off the board. */
  member: number;
}

interface GameRow {
  fen: string | null;
  chess960: number;
  moves: string;
  time_control: TimeControlId;
  players: string;
  winner: Color | null;
  reason: EndReason;
  view: Color;
  ended_at: number;
}

/** Columns added since the first version, so older databases can catch up. */
const LATER_COLUMNS = {
  streak: "INTEGER NOT NULL DEFAULT 0",
  best_streak: "INTEGER NOT NULL DEFAULT 0",
  goo: "TEXT NOT NULL DEFAULT 'goo'",
  piece: "TEXT NOT NULL DEFAULT 'pawn'",
  hat: "TEXT",
  dance: "TEXT",
  dare_day: "INTEGER NOT NULL DEFAULT 0",
  dare_streak: "INTEGER NOT NULL DEFAULT 0",
  username: "TEXT",
  member: "INTEGER NOT NULL DEFAULT 0",
  weapon: "TEXT",
  board: "TEXT",
  pieces: "TEXT",
  tint: "TEXT",
};

const newSeed = () => randomInt(2 ** 31);

/** Player profiles, badges and finished games. The key is a hash of a guest's browser token, or of a member's Clerk id. */
export class Store {
  private db: DatabaseSync;
  /** Preparing a statement costs more than running it, and the same few run on every move. */
  private statements = new Map<string, StatementSync>();
  private prepare(sql: string): StatementSync {
    let statement = this.statements.get(sql);
    if (!statement) this.statements.set(sql, (statement = this.db.prepare(sql)));
    return statement;
  }

  constructor(private readonly path = process.env.DATABASE_PATH ?? "data/arcade.db") {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`
      -- A second copy started by two visitors at once waits its turn here, then finds the port taken and exits.
      PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      -- Safe with WAL: a crash loses nothing, and power loss at worst the last moment's badges.
      PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY,
        name INTEGER NOT NULL,
        bot INTEGER NOT NULL,
        rating INTEGER NOT NULL,
        games INTEGER NOT NULL DEFAULT 0,
        wins INTEGER NOT NULL DEFAULT 0
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS found (
        player TEXT NOT NULL,
        item TEXT NOT NULL,
        times INTEGER NOT NULL DEFAULT 1,
        first_at INTEGER NOT NULL,
        PRIMARY KEY (player, item)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS ladder (
        player TEXT NOT NULL,
        time_control TEXT NOT NULL,
        rating INTEGER NOT NULL,
        games INTEGER NOT NULL,
        wins INTEGER NOT NULL,
        PRIMARY KEY (player, time_control)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS games (
        id TEXT PRIMARY KEY,
        fen TEXT, -- empty for the usual start
        chess960 INTEGER NOT NULL,
        moves TEXT NOT NULL,
        time_control TEXT NOT NULL,
        players TEXT NOT NULL,
        winner TEXT,
        reason TEXT NOT NULL,
        view TEXT NOT NULL,
        ended_at INTEGER NOT NULL
      ) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS ladder_order ON ladder (time_control, rating DESC, wins DESC, player);
      CREATE TABLE IF NOT EXISTS usage (
        day TEXT PRIMARY KEY, -- YYYY-MM-DD, UTC
        awake_ms INTEGER NOT NULL DEFAULT 0,
        cpu_ms INTEGER NOT NULL DEFAULT 0
      ) WITHOUT ROWID;
    `);
    const existing = new Set(this.prepare("SELECT name FROM pragma_table_info('players')").all().map(({ name }) => name));
    for (const [name, type] of Object.entries(LATER_COLUMNS)) {
      if (!existing.has(name)) this.db.exec(`ALTER TABLE players ADD COLUMN ${name} ${type}`);
    }
    const gameColumns = new Set(this.prepare("SELECT name FROM pragma_table_info('games')").all().map(({ name }) => name));
    if (!gameColumns.has("white_player")) {
      // Who played each side, for their history. Games from before are matched to members by the name they played under.
      this.db.exec(`
        ALTER TABLE games ADD COLUMN white_player TEXT;
        ALTER TABLE games ADD COLUMN black_player TEXT;
        UPDATE games SET
          white_player = (SELECT id FROM players WHERE member = 1 AND username = json_extract(games.players, '$.white.name') AND json_extract(games.players, '$.white.goo') IS NOT NULL),
          black_player = (SELECT id FROM players WHERE member = 1 AND username = json_extract(games.players, '$.black.name') AND json_extract(games.players, '$.black.goo') IS NOT NULL);
      `);
    }
    this.db.exec(`
      CREATE INDEX IF NOT EXISTS games_white ON games (white_player, ended_at) WHERE white_player IS NOT NULL;
      CREATE INDEX IF NOT EXISTS games_black ON games (black_player, ended_at) WHERE black_player IS NOT NULL;
      CREATE INDEX IF NOT EXISTS players_username ON players (username COLLATE NOCASE) WHERE member = 1;
    `);
    // The start moved to the bottom of the ladder: anyone yet to finish a game starts there too.
    this.prepare("UPDATE players SET rating = ? WHERE games = 0 AND rating <> ?").run(START_RATING, START_RATING);
    // Mitosis became Moat.
    this.db.exec("UPDATE players SET goo = 'moat' WHERE goo = 'mitosis'");
  }

  /** New players get a random name and colour the first time they're looked up. */
  player(token: string): PlayerInfo {
    const info = infoOf(this.row(token));
    return isMember(token) ? info : { ...info, guest: true };
  }

  /** A member's username, from their pass. Null until they've picked an allowed one. */
  setUsername(token: string, username: string | null) {
    const row = this.row(token);
    if (row.username !== username || !row.member) this.prepare("UPDATE players SET username = ?, member = 1 WHERE id = ?").run(username, key(token));
  }

  profile(token: string): Profile {
    const { games, wins, best_streak, dare_day, dare_streak, board, pieces, tint } = this.row(token);
    const day = today();
    return {
      ...this.player(token),
      games,
      wins,
      ranked: this.ranked(token),
      bestStreak: best_streak,
      found: this.found(token),
      dare: { done: dare_day === day, streak: dare_day >= day - 1 ? dare_streak : 0 },
      member: isMember(token),
      looks: { ...DEFAULT_LOOKS, ...(board && { board }), ...(pieces && { pieces }), ...(tint && { tint }) } as Looks,
    };
  }

  found(token: string): Record<string, number> {
    return this.foundOf(key(token));
  }

  private foundOf(id: string): Record<string, number> {
    const rows = this.prepare("SELECT item, times FROM found WHERE player = ?").all(id);
    return Object.fromEntries(rows.map(({ item, times }) => [item, times])) as Record<string, number>;
  }

  games = (token: string) => this.row(token).games;

  /** Games against people have a rating for each time control, apart from the one for bots. */
  standing(token: string, timeControl: TimeControlId): Standing {
    return this.ranked(token)[timeControl] ?? { rating: START_RATING, games: 0, wins: 0 };
  }

  private ranked(token: string): Profile["ranked"] {
    return this.rankedOf(key(token));
  }

  /** Standings at each time control, with the place in the world where it's on the board. */
  private rankedOf(id: string): Profile["ranked"] {
    const rows = this.prepare("SELECT time_control, rating, games, wins FROM ladder WHERE player = ?").all(id) as unknown as (Standing & { time_control: TimeControlId })[];
    return Object.fromEntries(rows.map(({ time_control, ...standing }) => [time_control, { ...standing, ...this.placeAt(id, time_control) }]));
  }

  /** `token`'s place in the world at a time control, in the leaderboard's order: only if it's on the board. */
  placeOf(token: string, timeControl: TimeControlId): { place?: number } {
    return this.placeAt(key(token), timeControl);
  }

  private placeAt(id: string, timeControl: TimeControlId): { place?: number } {
    const mine = this.prepare("SELECT ladder.rating, ladder.wins FROM ladder JOIN players ON players.id = ladder.player WHERE player = ? AND time_control = ? AND players.member = 1").get(id, timeControl) as
      | { rating: number; wins: number }
      | undefined;
    if (!mine) return {};
    const { place } = this.prepare(`
        SELECT COUNT(*) + 1 AS place FROM ladder JOIN players ON players.id = ladder.player
        WHERE time_control = ? AND players.member = 1
          AND (ladder.rating > ? OR (ladder.rating = ? AND (ladder.wins > ? OR (ladder.wins = ? AND ladder.player < ?))))`)
      .get(timeControl, mine.rating, mine.rating, mine.wins, mine.wins, id) as { place: number };
    return place <= LEADERS_SHOWN ? { place } : {};
  }

  /** The best at a time control, then `token`'s own place if it's further down. */
  leaders(token: string, timeControl: TimeControlId): Leader[] {
    const id = key(token);
    const rows = this.prepare(`
        SELECT * FROM (
          SELECT ladder.player, ladder.rating AS ladder_rating, ladder.games AS ladder_games, ladder.wins AS ladder_wins,
            ROW_NUMBER() OVER (ORDER BY ladder.rating DESC, ladder.wins DESC, ladder.player) AS rank
          FROM ladder JOIN players ON players.id = ladder.player WHERE time_control = ? AND players.member = 1
        ) JOIN players ON players.id = player
        WHERE rank <= ? OR player = ? ORDER BY rank`)
      .all(timeControl, LEADERS_SHOWN, id) as unknown as (PlayerRow & { player: string; rank: number; ladder_rating: number; ladder_games: number; ladder_wins: number })[];
    return rows.map((row) => ({
      ...infoOf(row),
      rating: row.ladder_rating,
      games: row.ladder_games,
      wins: row.ladder_wins,
      rank: row.rank,
      you: row.player === id,
      page: row.username !== null,
    }));
  }

  reroll(token: string, what: "name" | "bot") {
    this.row(token);
    // Colours go round in order, so every press shows a new one.
    if (what === "bot") this.prepare("UPDATE players SET bot = (bot + 1) % 2147483648 WHERE id = ?").run(key(token));
    else this.prepare("UPDATE players SET name = ? WHERE id = ?").run(newSeed(), key(token));
  }

  colour(token: string, bot: number) {
    this.row(token);
    this.prepare("UPDATE players SET bot = ? WHERE id = ?").run(bot, key(token));
  }

  wear(token: string, slot: Slot, item: string | null) {
    this.row(token);
    this.prepare(`UPDATE players SET ${{ goo: "goo", piece: "piece", hat: "hat", weapon: "weapon", dance: "dance" }[slot]} = ? WHERE id = ?`).run(slot === "goo" ? (item ?? "goo") : slot === "piece" ? (item ?? "pawn") : item, key(token));
  }

  look(token: string, kind: LookKind, id: string) {
    this.row(token);
    this.prepare(`UPDATE players SET ${{ board: "board", pieces: "pieces", tint: "tint" }[kind]} = ? WHERE id = ?`).run(id, key(token));
  }

  /** `ladder` is the time control of a game against a person, whose own rating moves instead of the general one. */
  recordGame(token: string, change: number, won: boolean, ladder?: TimeControlId): RatingChange {
    const row = this.row(token);
    const streak = won ? row.streak + 1 : 0;
    const rating = row.rating + (ladder ? 0 : change);
    this.prepare("UPDATE players SET rating = ?, games = games + 1, wins = wins + ?, streak = ?, best_streak = MAX(best_streak, ?) WHERE id = ?")
      .run(rating, won ? 1 : 0, streak, streak, key(token));
    if (!ladder) return { rating, change, streak };
    const standing = this.standing(token, ladder);
    const ranked = standing.rating + change;
    this.prepare("INSERT OR REPLACE INTO ladder (player, time_control, rating, games, wins) VALUES (?, ?, ?, ?, ?)")
      .run(key(token), ladder, ranked, standing.games + 1, standing.wins + (won ? 1 : 0));
    return { rating: ranked, change, streak };
  }

  /** Returns how many days in a row that makes, or null if it was already done today. */
  completeDare(token: string, day = today()): number | null {
    const { dare_day, dare_streak } = this.row(token);
    if (dare_day === day) return null;
    const streak = dare_day === day - 1 ? dare_streak + 1 : 1;
    this.prepare("UPDATE players SET dare_day = ?, dare_streak = ? WHERE id = ?").run(day, streak, key(token));
    return streak;
  }

  /** Adds time awake and CPU used, to today: what the host bills for. */
  addUsage(awakeMs: number, cpuMs: number, day = new Date().toISOString().slice(0, 10)) {
    this.prepare("INSERT INTO usage (day, awake_ms, cpu_ms) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET awake_ms = awake_ms + excluded.awake_ms, cpu_ms = cpu_ms + excluded.cpu_ms")
      .run(day, Math.round(awakeMs), Math.round(cpuMs));
  }

  /** The database's side of the admin dashboard. */
  gamesPlayed(): number {
    return (this.prepare("SELECT COUNT(*) AS n FROM games").get() as { n: number }).n;
  }

  stats(now = Date.now()): Pick<ServerStats, "players" | "games" | "ratings" | "badges" | "usage"> {
    const days = Array.from({ length: 30 }, (_, i) => new Date(now - (29 - i) * 86_400_000).toISOString().slice(0, 10));
    const since = Date.parse(`${days[0]}T00:00:00Z`);
    const all = <T>(sql: string, ...args: (string | number)[]) => this.prepare(sql).all(...args) as unknown as T[];
    const one = <T>(sql: string, ...args: (string | number)[]) => this.prepare(sql).get(...args) as unknown as T;

    const players = one<{ total: number; members: number | null }>("SELECT COUNT(*) AS total, SUM(member) AS members FROM players");
    const { ranked } = one<{ ranked: number }>("SELECT COUNT(DISTINCT player) AS ranked FROM ladder JOIN players ON players.id = ladder.player WHERE players.member = 1");
    // A robot has no goo: those are the bot games. Story bosses have goos, so story battles count with people.
    const daily = all<{ day: string; bots: number; total: number }>(
      `SELECT date(ended_at / 1000, 'unixepoch') AS day, COUNT(*) AS total,
        SUM(json_extract(players, '$.white.goo') IS NULL OR json_extract(players, '$.black.goo') IS NULL) AS bots
       FROM games WHERE ended_at >= ? GROUP BY day`,
      since,
    );
    const byDay = new Map(daily.map((row) => [row.day, row]));
    const counts = (column: string) =>
      Object.fromEntries(all<{ key: string; n: number }>(`SELECT ${column} AS key, COUNT(*) AS n FROM games GROUP BY ${column} ORDER BY n DESC`).map(({ key, n }) => [key, n]));
    const recent = all<{ id: string; ended_at: number; players: string; winner: string | null; reason: string; time_control: string; moves: string }>(
      "SELECT id, ended_at, players, winner, reason, time_control, moves FROM games ORDER BY ended_at DESC LIMIT 25",
    ).map((row) => {
      const sides = JSON.parse(row.players) as Record<Color, PlayerInfo>;
      return { id: row.id, endedAt: row.ended_at, white: sides.white.name, black: sides.black.name, winner: row.winner, reason: row.reason, timeControl: row.time_control, moves: row.moves.match(/[\w-][\w-](?:\.[1-4])?/g)?.length ?? 0 };
    });
    const ratings: Record<string, number[]> = {};
    for (const { time_control, rating } of all<{ time_control: string; rating: number }>(
      "SELECT time_control, ladder.rating FROM ladder JOIN players ON players.id = ladder.player WHERE players.member = 1",
    )) (ratings[time_control] ??= []).push(rating);
    const usage = new Map(all<{ day: string; awake_ms: number; cpu_ms: number }>("SELECT * FROM usage WHERE day >= ?", days[0]).map((row) => [row.day, row]));

    return {
      players: { total: players.total, members: players.members ?? 0, guests: players.total - (players.members ?? 0), ranked },
      games: {
        total: one<{ n: number }>("SELECT COUNT(*) AS n FROM games").n,
        byDay: days.map((day) => {
          const row = byDay.get(day);
          return { day, bots: row?.bots ?? 0, people: (row?.total ?? 0) - (row?.bots ?? 0) };
        }),
        byReason: counts("reason"),
        byTimeControl: counts("time_control"),
        recent,
      },
      ratings,
      badges: all<{ id: string; players: number }>("SELECT item AS id, COUNT(*) AS players FROM found GROUP BY item ORDER BY players DESC LIMIT 15"),
      usage: days.map((day) => ({ day, awakeMin: Math.round((usage.get(day)?.awake_ms ?? 0) / 60_000), cpuMin: Math.round((usage.get(day)?.cpu_ms ?? 0) / 60_000) })),
    };
  }

  /** Megabytes on disk. */
  size(): number {
    return this.path === ":memory:" || !existsSync(this.path) ? 0 : statSync(this.path).size / 1e6;
  }

  /**
   * Erases a deleted account: its player, finds and ranks go, and its username is taken out of the games it played,
   * which stay for the other side.
   */
  forget(token: string) {
    const id = key(token);
    const { username } = (this.prepare("SELECT username FROM players WHERE id = ?").get(id) ?? {}) as { username?: string | null };
    this.together(() => {
      for (const table of ["found", "ladder"]) this.prepare(`DELETE FROM ${table} WHERE player = ?`).run(id);
      this.prepare("DELETE FROM players WHERE id = ?").run(id);
      for (const side of ["white", "black"]) this.prepare(`UPDATE games SET ${side}_player = NULL WHERE ${side}_player = ?`).run(id);
      if (username) {
        for (const side of ["white", "black"]) {
          this.prepare(`UPDATE games SET players = json_set(players, '$.${side}.name', ?) WHERE json_extract(players, '$.${side}.name') = ?`)
            .run(DELETED_NAME, username);
        }
      }
    });
  }

  /** Runs `work` as one transaction: much cheaper than a transaction for each write. */
  together<T>(work: () => T): T {
    this.db.exec("BEGIN");
    try {
      const result = work();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  /** Records a badge and returns true if it's this player's first of its kind. */
  award(token: string, item: string): boolean {
    const row = this.prepare("INSERT INTO found (player, item, first_at) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET times = times + 1 RETURNING times")
      .get(key(token), item, Date.now());
    return row?.times === 1;
  }

  /** Only ever called with a game that's over. `seats` are the players' tokens; a bot's side has none. */
  saveGame({ id, start, moves, timeControl, players, result, view, endedAt }: PastGame, seats: Record<Color, string | null> = { white: null, black: null }) {
    const player = (token: string | null) => (token && isMember(token) ? key(token) : null);
    this.prepare(
      "INSERT OR REPLACE INTO games (id, fen, chess960, moves, time_control, players, winner, reason, view, ended_at, white_player, black_player) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(id, start.fen === STANDARD.fen ? null : start.fen, start.chess960 ? 1 : 0, moves, timeControl, JSON.stringify(players), result.winner, result.reason, view, endedAt, player(seats.white), player(seats.black));
  }

  /** A member's public page, found by username: null for anyone else. */
  publicProfile(username: string): { id: string; profile: PublicProfile } | null {
    const row = this.prepare("SELECT * FROM players WHERE member = 1 AND username = ? COLLATE NOCASE").get(username) as unknown as PlayerRow | undefined;
    if (!row) return null;
    return {
      id: row.id,
      profile: { ...infoOf(row), games: row.games, wins: row.wins, bestStreak: row.best_streak, ranked: this.rankedOf(row.id), found: this.foundOf(row.id) },
    };
  }

  /** A page of a member's finished games, newest first, ending before `before`. */
  history(id: string, before = Number.MAX_SAFE_INTEGER, size = HISTORY_PAGE): { games: HistoryGame[]; more: boolean } {
    const rows = this.prepare(`
        SELECT * FROM (
          SELECT id, fen, chess960, moves, time_control, players, winner, reason, ended_at, 'white' AS color, black_player AS opponent FROM games WHERE white_player = ? AND ended_at < ? AND reason != 'aborted'
          UNION ALL
          SELECT id, fen, chess960, moves, time_control, players, winner, reason, ended_at, 'black' AS color, white_player AS opponent FROM games WHERE black_player = ? AND ended_at < ? AND reason != 'aborted'
        ) ORDER BY ended_at DESC, id LIMIT ?`)
      .all(id, before, id, before, size + 1) as unknown as (GameRow & { id: string; color: Color; opponent: string | null })[];
    const games = rows.slice(0, size).map((row): HistoryGame => {
      const players = JSON.parse(row.players) as Record<Color, PlayerInfo>;
      const opponent = players[row.color === "white" ? "black" : "white"];
      return {
        id: row.id,
        endedAt: row.ended_at,
        timeControl: row.time_control,
        chess960: row.chess960 === 1,
        color: row.color,
        opponent,
        opponentPage: row.opponent !== null && (this.prepare("SELECT username FROM players WHERE id = ?").get(row.opponent) as { username: string | null } | undefined)?.username != null,
        result: row.winner === null ? "draw" : row.winner === row.color ? "won" : "lost",
        reason: row.reason,
        moves: row.moves.match(/[\w-][\w-](?:\.[1-4])?/g)?.length ?? 0,
      };
    });
    return { games, more: rows.length > size };
  }

  past(id: string): PastGame | null {
    const row = this.prepare("SELECT * FROM games WHERE id = ?").get(id) as unknown as GameRow | undefined;
    if (!row) return null;
    return {
      id,
      start: { fen: row.fen ?? STANDARD.fen, chess960: row.chess960 === 1 },
      moves: row.moves,
      timeControl: row.time_control,
      players: JSON.parse(row.players),
      result: { winner: row.winner, reason: row.reason },
      view: row.view,
      endedAt: row.ended_at,
    };
  }

  private row(token: string): PlayerRow {
    const id = key(token);
    this.prepare("INSERT INTO players (id, name, bot, rating) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING").run(id, newSeed(), startingBot(newSeed()), START_RATING);
    return this.prepare("SELECT * FROM players WHERE id = ?").get(id) as unknown as PlayerRow;
  }
}

const infoOf = ({ name, username, bot, rating, goo, piece, hat, weapon, dance, streak }: PlayerRow): PlayerInfo => ({ name: username ?? nameFrom(name), bot, rating, goo, piece, hat, weapon, dance, streak });
/** Stands in for a deleted account's username in the games it played. */
export const DELETED_NAME = "Deleted player";

const key = (token: string) => createHash("sha256").update(token).digest("hex");
