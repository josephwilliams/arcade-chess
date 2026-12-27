import { createHash, randomInt } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync, type StatementSync } from "node:sqlite";
import { STANDARD } from "../shared/chess";
import { today } from "../shared/dares";
import { nameFrom } from "../shared/names";
import type { Color, EndReason, Leader, PastGame, PlayerInfo, Profile, RatingChange, Standing, TimeControlId } from "../shared/protocol";
import type { Slot } from "../shared/wardrobe";
import { LEADERS_SHOWN, START_RATING } from "./tuning";

interface PlayerRow {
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
};

const newSeed = () => randomInt(2 ** 31);

/** Player profiles, badges and finished games. Players are anonymous: the key is a hash of their browser's secret token. */
export class Store {
  private db: DatabaseSync;
  /** Preparing a statement costs more than running it, and the same few run on every move. */
  private statements = new Map<string, StatementSync>();
  private prepare(sql: string): StatementSync {
    let statement = this.statements.get(sql);
    if (!statement) this.statements.set(sql, (statement = this.db.prepare(sql)));
    return statement;
  }

  constructor(path = process.env.DATABASE_PATH ?? "data/arcade.db") {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`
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
    `);
    const existing = new Set(this.prepare("SELECT name FROM pragma_table_info('players')").all().map(({ name }) => name));
    for (const [name, type] of Object.entries(LATER_COLUMNS)) {
      if (!existing.has(name)) this.db.exec(`ALTER TABLE players ADD COLUMN ${name} ${type}`);
    }
    // Mitosis became Moat.
    this.db.exec("UPDATE players SET goo = 'moat' WHERE goo = 'mitosis'");
  }

  /** New players get a random name and colour the first time they're looked up. */
  player(token: string): PlayerInfo {
    return infoOf(this.row(token));
  }

  profile(token: string): Profile {
    const { games, wins, best_streak, dare_day, dare_streak } = this.row(token);
    const day = today();
    return {
      ...this.player(token),
      games,
      wins,
      ranked: this.ranked(token),
      bestStreak: best_streak,
      found: this.found(token),
      dare: { done: dare_day === day, streak: dare_day >= day - 1 ? dare_streak : 0 },
    };
  }

  found(token: string): Record<string, number> {
    const rows = this.prepare("SELECT item, times FROM found WHERE player = ?").all(key(token));
    return Object.fromEntries(rows.map(({ item, times }) => [item, times])) as Record<string, number>;
  }

  games = (token: string) => this.row(token).games;

  /** Matched games have a rating for each time control, apart from the one for friends and bots. */
  standing(token: string, timeControl: TimeControlId): Standing {
    return this.ranked(token)[timeControl] ?? { rating: START_RATING, games: 0, wins: 0 };
  }

  private ranked(token: string): Profile["ranked"] {
    const rows = this.prepare("SELECT time_control, rating, games, wins FROM ladder WHERE player = ?").all(key(token));
    return Object.fromEntries(rows.map(({ time_control, ...standing }) => [time_control, standing]));
  }

  /** The best at a time control, then `token`'s own place if it's further down. */
  leaders(token: string, timeControl: TimeControlId): Leader[] {
    const id = key(token);
    const rows = this.prepare(`
        SELECT * FROM (
          SELECT ladder.player, ladder.rating AS ladder_rating, ladder.games AS ladder_games, ladder.wins AS ladder_wins,
            ROW_NUMBER() OVER (ORDER BY ladder.rating DESC, ladder.wins DESC, ladder.player) AS rank
          FROM ladder WHERE time_control = ?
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
    }));
  }

  reroll(token: string, what: "name" | "bot") {
    this.row(token);
    // Colours go round in order, so every press shows a new one.
    if (what === "bot") this.prepare("UPDATE players SET bot = (bot + 1) % 2147483648 WHERE id = ?").run(key(token));
    else this.prepare("UPDATE players SET name = ? WHERE id = ?").run(newSeed(), key(token));
  }

  wear(token: string, slot: Slot, item: string | null) {
    this.row(token);
    this.prepare(`UPDATE players SET ${{ goo: "goo", piece: "piece", hat: "hat", dance: "dance" }[slot]} = ? WHERE id = ?`).run(slot === "goo" ? (item ?? "goo") : slot === "piece" ? (item ?? "pawn") : item, key(token));
  }

  /** `ladder` is the time control of a matched game, whose own rating moves instead of the general one. */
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

  /** Only ever called with a game that's over. */
  saveGame({ id, start, moves, timeControl, players, result, view, endedAt }: PastGame) {
    this.prepare("INSERT OR REPLACE INTO games (id, fen, chess960, moves, time_control, players, winner, reason, view, ended_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(id, start.fen === STANDARD.fen ? null : start.fen, start.chess960 ? 1 : 0, moves, timeControl, JSON.stringify(players), result.winner, result.reason, view, endedAt);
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
    this.prepare("INSERT INTO players (id, name, bot, rating) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING").run(id, newSeed(), newSeed(), START_RATING);
    return this.prepare("SELECT * FROM players WHERE id = ?").get(id) as unknown as PlayerRow;
  }
}

const infoOf = ({ name, bot, rating, goo, piece, hat, dance, streak }: PlayerRow): PlayerInfo => ({ name: nameFrom(name), bot, rating, goo, piece, hat, dance, streak });
const key = (token: string) => createHash("sha256").update(token).digest("hex");
