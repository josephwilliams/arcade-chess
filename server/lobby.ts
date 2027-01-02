import { randomBytes, randomInt } from "node:crypto";
import { chess960Start, STANDARD } from "../shared/chess";
import type { BotLevel, Color, LiveGame, ServerMessage, TimeControlId, Variant } from "../shared/protocol";
import type { Mission } from "../shared/story";
import { Game, type Connection, type GameEngines, type GameOptions } from "./game";
import type { Store } from "./store";
import { TopFeed } from "./topFeed";
import { FINISHED_TTL_MS, WAITING_TTL_MS } from "./tuning";

export interface Terms {
  timeControl: TimeControlId;
  variant: Variant;
}

interface Seek {
  token: string;
  connection: Connection;
}

const LIVE_SHOWN = 6;
/** House games: how deep each bot searches, how often the lobby checks whether one is wanted, and the gap between moves. */
const HOUSE_NODES: Record<BotLevel, number> = { easy: 200, medium: 1_500, hard: 8_000 };
const HOUSE_CHECK_MS = 10_000;
const HOUSE_THINK_MS = [1_000, 4_000] as const;
/** Common first moves, so the house games don't all go the same way. */
const HOUSE_OPENINGS = [
  "e2e4 e7e5 g1f3 b8c6",
  "e2e4 c7c5 g1f3 d7d6",
  "e2e4 e7e6 d2d4 d7d5",
  "e2e4 c7c6 d2d4 d7d5",
  "e2e4 d7d5 e4d5 d8d5",
  "d2d4 d7d5 c2c4 e7e6",
  "d2d4 g8f6 c2c4 g7g6",
  "d2d4 g8f6 c2c4 e7e6",
  "c2c4 e7e5 b1c3 g8f6",
  "g1f3 d7d5 g2g3 g8f6",
].map((line) => line.split(" "));
const HOUSE_SEAT = "house";
/** Everyone in the lobby asks for the list every few seconds, and they can all have the same one. */
const LIVE_CACHE_MS = 2_000;
const startFor = (variant: Variant) => (variant === "chess960" ? chess960Start(randomInt(960)) : STANDARD);
const other = (color: Color): Color => (color === "white" ? "black" : "white");
const randomColor = (): Color => (Math.random() < 0.5 ? "white" : "black");

export class Lobby {
  private games = new Map<string, Game>();
  private seeks = new Map<string, Seek>();
  private listed: { message: ServerMessage; until: number } | null = null;
  readonly top = new TopFeed(() => this.games.values());
  private house: Game | null = null;
  private housing: NodeJS.Timeout | undefined;

  constructor(private engines: GameEngines, private store: Store, house = false) {
    if (house && engines.play) (this.housing = setInterval(() => this.startHouse(), HOUSE_CHECK_MS)).unref();
  }

  find = (id: string) => this.games.get(id);

  /** Calls off every game still going, so each is kept and its link still works after the server stops. */
  abortAll() {
    clearInterval(this.housing);
    for (const game of this.games.values()) game.abort();
  }

  /**
   * With no one playing anyone, the bots play each other, so the homepage always has a game on. It's listed under the
   * bots' own names, kept nowhere, and counts for nothing; a real game takes the homepage from it at once.
   */
  startHouse() {
    if (this.house || !this.engines.play) return;
    if ([...this.games.values()].some(({ status, options }) => status === "playing" && options.open)) return;
    const levels: BotLevel[] = ["easy", "medium", "hard"];
    const [a, b] = levels.sort(() => Math.random() - 0.5);
    const game = this.newGame({ timeControl: "3+2", start: STANDARD, open: true, bot: { color: randomColor(), level: a }, house: b });
    const seat = game.seat(HOUSE_SEAT)!;
    const levelOf = (color: Color) => (color === seat ? b : a);
    const opening = HOUSE_OPENINGS[randomInt(HOUSE_OPENINGS.length)];
    const driver: Connection = { send: () => {} };
    game.connections.set(driver, seat);
    this.house = game;
    const next = async () => {
      if (game.status !== "playing") return;
      const ply = game.moves.length + 1;
      const uci = opening[ply - 1] ?? (await this.engines.play!({ start: game.start, moves: [...game.moves] }, HOUSE_NODES[levelOf(ply % 2 ? "white" : "black")]));
      const [least, most] = HOUSE_THINK_MS;
      setTimeout(() => uci && game.status === "playing" && game.move(driver, uci, ply), least + Math.random() * (most - least)).unref();
    };
    this.houseMoves.set(game, next);
    void next();
  }

  /** After each move of a house game, the next one. */
  private houseMoves = new Map<Game, () => Promise<void>>();

  invite(token: string, { timeControl, variant }: Terms): Game {
    const game = this.newGame({ timeControl, start: startFor(variant) });
    game.seat(token);
    setTimeout(() => {
      if (game.status === "waiting") game.abort();
    }, WAITING_TTL_MS).unref();
    return game;
  }

  playBot(token: string, { timeControl, variant }: Terms, level: BotLevel): Game {
    const game = this.newGame({ timeControl, start: startFor(variant), bot: { color: randomColor(), level } });
    game.seat(token);
    return game;
  }

  playMission(token: string, mission: Mission): Game {
    const { timeControl, fen = STANDARD.fen, chess960 = false } = mission.battle!;
    const game = this.newGame({ timeControl, start: { fen, chess960 }, mission });
    game.seat(token);
    return game;
  }

  /** Pairs with whoever is waiting for the same terms, or waits. */
  seek(token: string, connection: Connection, terms: Terms) {
    this.unseek(token);
    const key = `${terms.timeControl} ${terms.variant}`;
    const opponent = this.seeks.get(key);
    if (!opponent) {
      this.seeks.set(key, { token, connection });
      return;
    }
    this.seeks.delete(key);
    const game = this.newGame({ timeControl: terms.timeControl, start: startFor(terms.variant), open: true });
    game.seat(opponent.token, randomColor());
    game.seat(token);
    opponent.connection.send({ t: "created", id: game.options.id });
    connection.send({ t: "created", id: game.options.id });
  }

  unseek(token: string) {
    for (const [key, seek] of this.seeks) if (seek.token === token) this.seeks.delete(key);
  }

  seeking = (connection: Connection) => [...this.seeks.values()].some((seek) => seek.connection === connection);

  /** Drops a seek only if it belongs to this connection; the player may have another tab open. */
  disconnected(connection: Connection) {
    this.top.unfollow(connection);
    for (const [key, seek] of this.seeks) if (seek.connection === connection) this.seeks.delete(key);
  }

  /** Everything going on, for the admin dashboard. */
  census() {
    const games = [...this.games.values()].filter(({ options }) => !options.house);
    const playing = games.filter(({ status }) => status === "playing");
    return {
      playing: playing.length,
      waiting: games.filter(({ status }) => status === "waiting").length,
      seeking: this.seeks.size,
      bots: playing.filter(({ options }) => options.bot || options.mission).length,
      people: playing.filter(({ options }) => !options.bot && !options.mission).length,
    };
  }

  /** People in a game right now: two in each game between people, one in each against a bot or in the story. */
  players() {
    const { people, bots } = this.census();
    return people * 2 + bots;
  }

  /** Quick-match games in progress. Invite games stay private to whoever has the link. */
  live(): ServerMessage {
    if (!this.listed || Date.now() >= this.listed.until) {
      this.listed = { message: { t: "live", games: this.liveGames() }, until: Date.now() + LIVE_CACHE_MS };
    }
    return this.listed.message;
  }

  private liveGames(): LiveGame[] {
    return [...this.games.values()]
      .filter(({ status, options }) => options.open && status === "playing")
      .map((game) => ({
        id: game.options.id,
        players: game.cast(),
        moves: game.moves.length,
        watching: game.crowdSize(),
      }))
      .sort((a, b) => b.watching - a.watching || b.moves - a.moves)
      .slice(0, LIVE_SHOWN);
  }

  /** Same players, same terms, other colours. The boss of a story battle keeps its side. */
  private rematch = (old: Game) => {
    const { timeControl, bot, mission, open } = old.options;
    const { white, black } = old.score;
    const game = this.newGame({
      timeControl,
      mission,
      open,
      start: old.start.chess960 && !mission ? startFor("chess960") : old.start,
      bot: bot && { ...bot, color: other(bot.color) },
      score: mission ? undefined : { white: black, black: white },
      // Whoever lost comes back as the other colour, which is the side that won.
      grudge: old.result!.winner,
    });
    for (const color of ["white", "black"] as const) if (old.seats[color]) game.seat(old.seats[color], other(color));
    old.broadcast({ t: "created", id: game.options.id });
  };

  private newGame(options: Omit<GameOptions, "id" | "engines" | "store">): Game {
    const id = randomBytes(6).toString("base64url");
    const game = new Game({
      ...options,
      id,
      engines: this.engines,
      store: this.store,
      onChange: (game) => {
        this.top.changed(game);
        if (game.status === "playing") void this.houseMoves.get(game)?.();
        else if (game === this.house) {
          this.house = null;
          this.houseMoves.delete(game);
        }
      },
      onOver: () => setTimeout(() => this.games.delete(id), FINISHED_TTL_MS).unref(),
      onRematch: this.rematch,
    });
    this.games.set(id, game);
    return game;
  }
}
