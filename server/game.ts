import { isMember } from "../lib/pass";
import type { Chess } from "chessops/chess";
import { makeFen } from "chessops/fen";
import { positionAfter, positionKey, STANDARD, tryPlay, type Line, type Start } from "../shared/chess";
import { dareFor, today } from "../shared/dares";
import { DRAWN, initialFxState, nextFx, balanceOf, START, type FxState } from "../shared/effects";
import type { EmoteId, ThrowId } from "../shared/emotes";
import { sacrificeBetween, tookBetween } from "../shared/sacrifice";
import type {
  BotLevel,
  Clocks,
  Color,
  EndReason,
  Find,
  GameResult,
  GameState,
  PastGame,
  PlayerInfo,
  RatingChange,
  Sender,
  ServerMessage,
  Spectator,
  TimeControlId,
  TopGame,
} from "../shared/protocol";
import { TIME_CONTROLS } from "../shared/protocol";
import { packMoves } from "../shared/replay";
import { castInfo, type Mission } from "../shared/story";
import type { Eval } from "../shared/uci";
import { gooFrom } from "../shared/wardrobe";
import { eloChange } from "./elo";
import { DARE_BADGES, DARE_STREAK_BADGES, FeatTracker, RANK_BADGES, STORY_BADGES, STREAK_BADGES, type Feat } from "./feats";
import { openingAt, openingId, theoryGoesOn } from "./openings";
import type { Store } from "./store";
import { BOT_PLAYERS, BOT_SPREAD, FIRST_MOVE_MS, FX_DELAY_MS } from "./tuning";

export interface GameEngines {
  analyse(line: Line, key: string, before: (Eval | null)[]): Promise<Eval | null>;
  /** How busy the engines are, for the admin dashboard. */
  stats?(): { size: number; busy: number; queued: number; searches: number; quick: number };
  /** A move for a bot the server plays itself, from a search this many nodes deep. */
  play?(line: Line, nodes: number): Promise<string | null>;
}

/** A connected browser tab. */
export interface Connection {
  send(message: ServerMessage): void;
}

const COLORS = ["white", "black"] as const;
const other = (color: Color): Color => (color === "white" ? "black" : "white");
const CROWD_SHOWN = 24;

export interface GameOptions {
  id: string;
  timeControl: TimeControlId;
  engines: GameEngines;
  store?: Store;
  start?: Start;
  bot?: { color: Color; level: BotLevel };
  /** A story battle: the boss takes the other side. */
  mission?: Mission;
  /** Matched by the lobby: listed for anyone to watch, and it counts for the leaderboard. */
  open?: boolean;
  /** The server playing itself, for the homepage while no one else is: the seated side is this bot too. */
  house?: BotLevel;
  score?: Record<Color, number>;
  /** The side that lost the game this is a rematch of. */
  grudge?: Color | null;
  clock?: { initialMs: number; incrementMs: number };
  /** After every move, and when the game ends. */
  onChange?: (game: Game) => void;
  onOver?: () => void;
  onRematch?: (game: Game) => void;
}

/**
 * The referee: rules, clocks, results, badges and ratings. Between people it also works out the effects.
 * Against a bot, the player's browser runs Stockfish for both the bot's moves and the effects,
 * since there's nobody to cheat.
 */
export class Game {
  readonly connections = new Map<Connection, Color | Spectator>();
  readonly seats: Record<Color, string | null> = { white: null, black: null };
  readonly start: Start;
  readonly bot: Color | null;
  /** The bot as it plays this game: its rating is rolled once, within its spread. */
  private readonly botPlayer: PlayerInfo | null;
  /** In a house game, the bot in the seat. */
  private readonly housePlayer: PlayerInfo | null;
  status: GameState["status"] = "waiting";
  result: GameResult | null = null;
  score: Record<Color, number>;
  moves: string[] = [];
  private pos: Chess;
  private keys: string[];
  private evals: (Eval | null)[] = [START];
  private fxState: FxState = initialFxState;
  private feats: FeatTracker;
  private opening = "";
  /** The opening last called out to everyone. */
  private named = "";
  private clock: { initialMs: number; incrementMs: number };
  private remaining: Record<Color, number>;
  /** Clock times after each ply, so takebacks can restore them. */
  private remainingAt: Record<Color, number>[];
  private tookBack = false;
  private turnStartedAt = 0;
  private timer: NodeJS.Timeout | undefined;
  private rematchOffers = new Set<Color>();
  private nextSpectator = 1;
  private everWatched = false;
  private players: Record<Color, PlayerInfo> | null = null;

  constructor(readonly options: GameOptions) {
    const { mission, bot, start = STANDARD, clock = TIME_CONTROLS[options.timeControl], score = { white: 0, black: 0 } } = options;
    this.start = start;
    this.bot = mission?.battle ? other(mission.battle.you) : (bot?.color ?? null);
    const rolled = (level: BotLevel) => ({ ...BOT_PLAYERS[level], rating: BOT_PLAYERS[level].rating + Math.round((Math.random() * 2 - 1) * BOT_SPREAD[level]) });
    this.botPlayer = bot ? rolled(bot.level) : null;
    this.housePlayer = options.house ? rolled(options.house) : null;
    this.pos = positionAfter([], start);
    this.keys = [positionKey(this.pos)];
    this.feats = new FeatTracker(start);
    this.clock = clock;
    this.score = { ...score };
    this.remaining = { white: clock.initialMs, black: clock.initialMs };
    this.remainingAt = [{ ...this.remaining }];
  }

  /** Returns the player's colour, taking a free seat if needed, or null if there's none: they can watch. */
  seat(token: string, preferred?: Color): Color | null {
    for (const color of COLORS) if (this.seats[color] === token) return color;
    // A game against people is for members: a guest following an invite watches until they sign in.
    if (this.bot === null && !isMember(token)) return null;
    const free = COLORS.filter((color) => !this.seats[color] && this.bot !== color);
    if (!free.length || this.status !== "waiting") return null;
    const color = preferred && free.includes(preferred) ? preferred : free[Math.floor(Math.random() * free.length)];
    this.seats[color] = token;
    if (COLORS.every((side) => this.seats[side] || this.bot === side)) this.begin();
    return color;
  }

  connect(connection: Connection, token: string) {
    const color = this.seat(token);
    if (color) this.connections.set(connection, color);
    else {
      const { bot, goo, hat } = this.options.store?.player(token) ?? { bot: 0, goo: "goo", hat: null };
      this.connections.set(connection, { id: this.nextSpectator++, bot, goo, hat });
      if (this.status === "playing") this.everWatched = true;
      this.broadcastCrowd();
    }
    connection.send({ t: "state", state: this.stateFor(connection) });
  }

  disconnect(connection: Connection) {
    const seat = this.connections.get(connection);
    this.connections.delete(connection);
    if (typeof seat === "object") this.broadcastCrowd();
    else if (seat && this.status === "over" && ![...this.connections.values()].includes(seat)) {
      this.rematchOffers.delete(seat);
      this.broadcast({ t: "left", side: seat });
    }
  }

  move(connection: Connection, uci: string, ply: number) {
    const color = this.playing(connection);
    if (!color) return;
    const mover = this.pos.turn;
    const allowed = this.status === "playing" && (mover === color || mover === this.bot) && ply === this.moves.length + 1;
    // Kept so the move's effects can compare before and after without replaying the game.
    const before = allowed ? this.pos.clone() : null;
    const standard = allowed ? tryPlay(this.pos, uci, this.start.chess960) : null;
    // Illegal, late or out of turn: put that player's board right again.
    if (!standard) return this.resync(color);

    if (this.clockRunning()) {
      this.remaining[mover] += this.clock.incrementMs - (Date.now() - this.turnStartedAt);
    }
    this.moves.push(standard);
    this.turnStartedAt = Date.now();
    const key = positionKey(this.pos);
    this.keys.push(key);
    this.remainingAt.push({ ...this.remaining });

    const feats = this.feats.move(standard);
    const result = this.boardResult(mover, key) ?? this.missionResult(mover, feats);
    this.broadcast({ t: "move", ply, uci: standard, clocks: this.clocks() });
    this.announceMove(mover, feats, key);
    if (!this.bot) this.scheduleFx(ply, mover, key, result, before!, standard);
    if (result) return this.finish(result);
    this.startTurn();
    this.options.onChange?.(this);
  }

  /** Against a bot: undoes the player's last move, and the bot's reply if it has made one. */
  takeback(connection: Connection) {
    const color = this.playing(connection);
    if (!color || !this.bot || this.status !== "playing") return;
    const ply = this.moves.length - (this.pos.turn === color ? 2 : 1);
    if (ply < (color === "white" ? 0 : 1)) return;
    this.tookBack = true;
    this.moves = this.moves.slice(0, ply);
    this.pos = positionAfter(this.moves, this.start);
    this.keys.length = this.remainingAt.length = ply + 1;
    this.remaining = { ...this.remainingAt[ply] };
    this.feats.rewind(ply);
    this.turnStartedAt = Date.now();
    this.resync();
    this.startTurn();
  }

  resign(connection: Connection) {
    const color = this.playing(connection);
    if (!color || this.status !== "playing") return;
    // Before both sides have moved there is no game to lose yet.
    this.finish(this.moves.length < 2 ? { winner: null, reason: "aborted" } : { winner: other(color), reason: "resign" });
  }

  abort() {
    if (this.status !== "over") this.finish({ winner: null, reason: "aborted" });
  }

  rematch(connection: Connection) {
    const color = this.playing(connection);
    if (!color || this.status !== "over" || this.rematchOffers.has(color)) return;
    this.rematchOffers.add(color);
    if (COLORS.every((side) => this.rematchOffers.has(side) || this.bot === side)) this.options.onRematch?.(this);
    else this.broadcast({ t: "rematch", by: color });
  }

  emote(connection: Connection, id: EmoteId) {
    const from = this.senderOf(connection);
    if (from !== null) this.broadcast({ t: "emote", from, id });
  }

  throw(connection: Connection, item: ThrowId, at: Color) {
    const from = this.senderOf(connection);
    if (from !== null) this.broadcast({ t: "throw", from, item, at });
  }

  broadcast(message: ServerMessage) {
    for (const connection of this.connections.keys()) connection.send(message);
  }

  player(color: Color): PlayerInfo | null {
    const { mission, store } = this.options;
    // Other You is drawn as whoever it's playing.
    if (this.bot === color) return mission?.battle ? castInfo(mission.battle.boss, mission.battle.rating, this.player(color === "white" ? "black" : "white") ?? undefined) : this.botPlayer!;
    if (this.housePlayer) return this.housePlayer;
    const token = this.seats[color];
    if (!token || !store) return null;
    const ladder = this.ladder();
    return ladder ? { ...store.player(token), rating: store.standing(token, ladder).rating, ...store.placeOf(token, ladder) } : store.player(token);
  }

  /** Both players, looked up once: the lobby asks far more often than they change. Only for games with two players. */
  cast(): Record<Color, PlayerInfo> {
    return (this.players ??= { white: this.player("white")!, black: this.player("black")! });
  }

  /** For the lobby. Only for games that have two players and a move. */
  top(): TopGame {
    return {
      id: this.options.id,
      fen: makeFen(this.pos.toSetup()),
      lastMove: this.moves.at(-1)!,
      moves: this.moves.length,
      players: this.cast(),
      clocks: this.clocks(),
      watching: this.crowdSize(),
      ...(this.result && { winner: this.result.winner }),
    };
  }

  crowdSize = () => [...this.connections.values()].filter((seat) => typeof seat === "object").length;

  private playing(connection: Connection): Color | null {
    const seat = this.connections.get(connection);
    return typeof seat === "string" ? seat : null;
  }

  private senderOf(connection: Connection): Sender | null {
    const seat = this.connections.get(connection);
    return (typeof seat === "object" ? seat.id : seat) ?? null;
  }

  private crowd = () => [...this.connections.values()].filter((seat) => typeof seat === "object").slice(0, CROWD_SHOWN);
  private broadcastCrowd = () => this.broadcast({ t: "crowd", crowd: this.crowd() });

  private begin() {
    this.status = "playing";
    this.turnStartedAt = Date.now();
    this.resync();
    this.startTurn();
  }

  /** Sends the whole game again, to one side or to everyone. */
  private resync(color?: Color) {
    for (const [connection, seat] of this.connections) {
      if (!color || seat === color) connection.send({ t: "state", state: this.stateFor(connection) });
    }
  }

  /** Clocks only run once both sides have made a move. */
  private clockRunning() {
    return this.status === "playing" && this.moves.length >= 2;
  }

  private startTurn() {
    clearTimeout(this.timer);
    const turn = this.pos.turn;
    this.timer = this.clockRunning()
      ? setTimeout(() => this.flag(turn), this.remaining[turn])
      : setTimeout(() => this.abort(), FIRST_MOVE_MS);
    this.timer.unref(); // never the reason a process stays up
  }

  private flag(color: Color) {
    this.remaining[color] = 0;
    // A bot only runs out of time when the browser thinking for it has gone, which shouldn't earn a win.
    if (color === this.bot) return this.abort();
    const winner = this.pos.hasInsufficientMaterial(other(color)) ? null : other(color);
    // Missing against a bot, where the player's browser has it instead.
    const now = this.evals[this.moves.length];
    this.finish({ winner, reason: "timeout", ...(now && { balance: balanceOf(now) }) });
  }

  private boardResult(mover: Color, key: string): GameResult | null {
    const draw = (reason: EndReason): GameResult => ({ winner: null, reason });
    if (this.pos.isCheckmate()) return { winner: mover, reason: "checkmate" };
    if (this.pos.isStalemate()) return draw("stalemate");
    if (this.pos.isInsufficientMaterial()) return draw("material");
    if (this.keys.filter((other) => other === key).length >= 3) return draw("threefold");
    if (this.pos.halfmoves >= 100) return draw("fifty");
    return null;
  }

  private missionResult(mover: Color, feats: Feat[]): GameResult | null {
    const { mission } = this.options;
    if (!mission || mover === this.bot) return null;
    const { goal } = mission;
    const done =
      (goal.kind === "survive" && Math.ceil(this.moves.length / 2) >= goal.moves) ||
      (goal.kind === "feat" && feats.some(({ id }) => id === goal.feat));
    return done ? { winner: mover, reason: "mission" } : null;
  }

  /** Story positions can start with a pattern already on the board, so only normal games earn badges. */
  private earnsBadges = () => this.start.fen === STANDARD.fen || this.start.chess960;

  private announceMove(mover: Color, feats: Feat[], key: string) {
    const items: Omit<Find, "isNew" | "goo">[] = this.earnsBadges() ? [...feats] : [];
    const opening = this.start.chess960 ? null : openingAt(key);
    if (opening && opening !== this.opening) {
      this.opening = opening;
      items.push({ id: openingId(opening), name: opening, group: "Openings", big: false });
    }
    // Called out once it's settled: no named line goes further, or the game just left them all.
    if (this.opening && !theoryGoesOn(key) && this.opening !== this.named) {
      this.named = this.opening;
      this.broadcast({ t: "opening", name: this.opening });
    }
    this.announce(mover, items);
  }

  private announce(side: Color, items: Omit<Find, "isNew" | "goo">[]) {
    if (!items.length) return;
    const token = this.seats[side];
    const { store } = this.options;
    // Looked up once: which goo a badge unlocks depends on what was found before this move.
    // Guests see what they found, but only members keep it.
    const keeper = isMember(token) ? token : null;
    const find = () => {
      const found = keeper && store ? store.found(keeper) : null;
      return items.map(({ id, name, group, big }): Find => {
        const goo = found ? gooFrom(id, found) : null;
        return { id, name, group, big, isNew: (keeper && store?.award(keeper, id)) || false, goo };
      });
    };
    const finds = store ? store.together(find) : find();
    for (const [connection, seat] of this.connections) {
      // Whether it's new is only the finder's business.
      connection.send({ t: "finds", side, finds: seat === side ? finds : finds.map((find) => ({ ...find, isNew: false, goo: null })) });
    }
  }

  private scheduleFx(ply: number, mover: Color, key: string, result: GameResult | null, before: Chess, standard: string) {
    if (result) this.evals[ply] = result.winner ? null : DRAWN;
    else {
      void this.options.engines.analyse({ start: this.start, moves: [...this.moves] }, key, this.evals.slice(Math.max(0, ply - 2), ply)).then((value) => {
        this.evals[ply] = value;
      });
    }

    const offer = result ? null : sacrificeBetween(before, this.pos, standard);
    const took = tookBetween(before, this.pos, standard);
    // Fixed delay on every move, so timing says nothing about the position.
    setTimeout(() => {
      const { state, fx } = nextFx(this.fxState, {
        ply,
        mover,
        checkmate: result?.reason === "checkmate",
        now: this.evals[ply] ?? null,
        previous: this.evals[ply - 1] ?? null,
        beforePrevious: this.evals[ply - 2] ?? null,
        offer,
        took,
      });
      if (!result && !this.evals[ply]) console.warn(`Game ${this.options.id}: eval for ply ${ply} missed the deadline`);
      this.fxState = state;
      this.broadcast({ t: "fx", ...fx });
    }, FX_DELAY_MS);
  }

  private finish(result: GameResult) {
    clearTimeout(this.timer);
    const clocks = { ...this.clocks(), running: null };
    this.remaining = { white: clocks.white, black: clocks.black };
    this.status = "over";
    this.result = result;
    if (result.reason !== "aborted") {
      if (result.winner) this.score[result.winner]++;
      else for (const color of COLORS) this.score[color] += 0.5;
    }
    // Every game with both players is kept, called off ones too, so its link always opens it. Histories skip those.
    // The house's games are only filler for the homepage, and aren't kept.
    const kept = !this.options.house && this.player("white") && this.player("black");
    if (kept) this.options.store?.saveGame(this.record(result), this.seats);
    const ratings = this.rate(result);
    this.players = null;
    this.broadcast({ t: "end", result, clocks, ratings, score: this.score });
    if (result.reason !== "aborted") for (const color of COLORS) this.announce(color, this.prizes(color, result, clocks[color], ratings));
    this.options.onChange?.(this);
    this.options.onOver?.();
  }

  /** What's kept for good. No seats, which are the players' secrets, and nothing from the engine. */
  private record({ winner, reason }: GameResult): PastGame {
    return {
      id: this.options.id,
      start: this.start,
      moves: packMoves(this.moves),
      timeControl: this.options.timeControl,
      players: { white: this.player("white")!, black: this.player("black")! },
      result: { winner, reason },
      view: this.bot ? other(this.bot) : "white",
      endedAt: Date.now(),
    };
  }

  /** Everything a player earns when the game ends. */
  private prizes(color: Color, result: GameResult, clockMs: number, ratings: Record<Color, RatingChange> | null): Feat[] {
    const { mission, bot, store, grudge } = this.options;
    const token = this.seats[color];
    const prizes: Feat[] = [];
    if (token && !isMember(token)) return prizes;
    if (mission && token && result.winner === color) prizes.push(STORY_BADGES.find(({ id }) => id === `story:${mission.id}`)!);
    if (this.earnsBadges()) {
      prizes.push(...this.feats.finish(color, {
        result,
        clockMs,
        opponent: mission ? "boss" : (bot?.level ?? "human"),
        chess960: this.start.chess960,
        grudge: grudge === color,
        watched: this.everWatched,
      }));
    }
    if (!token || !store || mission) return prizes;

    const streak = ratings && STREAK_BADGES[ratings[color].streak];
    if (streak) prizes.push(streak);
    if (ratings && this.ladder()) prizes.push(...RANK_BADGES.filter(({ id, rating }) => ratings[color].rating >= rating && !store.found(token)[id]));
    const dare = dareFor(today());
    if ((!dare.win || result.winner === color) && this.feats.has(color, dare.feat)) {
      const days = store.completeDare(token);
      if (days) prizes.push(DARE_BADGES.find(({ id }) => id === dare.id)!);
      if (days && DARE_STREAK_BADGES[days]) prizes.push(DARE_STREAK_BADGES[days]);
    }
    return prizes;
  }

  private rate(result: GameResult): Record<Color, RatingChange> | null {
    const { store } = this.options;
    const players = { white: this.player("white"), black: this.player("black") };
    if (result.reason === "aborted" || !this.rated() || !store || !players.white || !players.black) return null;
    const ratings = { white: players.white.rating, black: players.black.rating };
    const ladder = this.ladder();
    const rateOne = (color: Color): RatingChange => {
      const token = this.seats[color];
      if (!token) return { rating: ratings[color], change: 0, streak: 0 }; // bots never move
      const score = result.winner === null ? 0.5 : result.winner === color ? 1 : 0;
      const change = eloChange(ratings[color], ratings[other(color)], score, ladder ? store.standing(token, ladder).games : store.games(token));
      return store.recordGame(token, change, score === 1, ladder);
    };
    return { white: rateOne("white"), black: rateOne("black") };
  }

  /** Games between people, matched or by invite, count on their clock's rating; bot games on the general one. */
  private ladder = () => (this.bot === null ? this.options.timeControl : undefined);
  /** Only between members: a guest's game counts for neither side. Bots don't need to sign in. */
  private rated = () => !this.tookBack && !this.options.mission && COLORS.every((color) => this.bot === color || isMember(this.seats[color]));

  private clocks(): Clocks {
    const { white, black } = this.remaining;
    if (!this.clockRunning()) return { white, black, running: null };
    const turn = this.pos.turn;
    const left = Math.max(0, this.remaining[turn] - (Date.now() - this.turnStartedAt));
    return { white, black, [turn]: left, running: turn };
  }

  private stateFor(connection: Connection): GameState {
    const seat = this.playing(connection);
    return {
      id: this.options.id,
      you: seat ?? (this.bot ? other(this.bot) : "white"),
      watching: !seat,
      timeControl: this.options.timeControl,
      start: this.start,
      bot: this.bot,
      mission: this.options.mission?.id ?? null,
      players: { white: this.player("white"), black: this.player("black") },
      score: this.score,
      rated: this.rated(),
      status: this.status,
      moves: this.moves,
      clocks: this.clocks(),
      result: this.result,
      advantage: this.fxState.advantage,
      level: this.fxState.level,
      crowd: this.crowd(),
    };
  }
}
