import type { ServerStats } from "./admin";
import type { Start } from "./chess";
import type { EmoteId, ThrowId } from "./emotes";
import type { LookKind, Looks } from "./looks";
import type { Slot } from "./wardrobe";

export type Color = "white" | "black";
export type TimeControlId = "1+1" | "3+0" | "3+2";
export type BotLevel = "easy" | "medium" | "hard";
export type Variant = "standard" | "chess960";

export const TIME_CONTROLS: Record<TimeControlId, { initialMs: number; incrementMs: number }> = {
  "1+1": { initialMs: 60_000, incrementMs: 1_000 },
  "3+0": { initialMs: 180_000, incrementMs: 0 },
  "3+2": { initialMs: 180_000, incrementMs: 2_000 },
};
/** WebSocket close code for "nothing is happening; reconnect when you need me". */
export const IDLE_CLOSE = 4000;
export const BOT_LEVELS: BotLevel[] = ["easy", "medium", "hard"];
export const VARIANTS: Record<Variant, string> = { standard: "Classic", chess960: "Chess960" };

export type EffectName =
  | "crack"
  | "escaped"
  | "pulse"
  | "explosion"
  | "brutality"
  | "sacrifice"
  | "finish_him"
  | "fatality";

/** Everything the client learns from the engine. Never add evals, moves or lines here. */
export interface Fx {
  ply: number;
  effect: EffectName | null;
  side: Color | null;
  /** 1 to 5. A crack is PUZZLE when only one or two replies cash it in. A sacrifice is 5 for the queen. */
  intensity: number;
  /** For a puzzle: how many replies cash the blunder in, one or two. */
  winners?: number;
  advantage: Color | null;
  level: 0 | 1 | 2;
}

export type EndReason =
  | "checkmate"
  | "timeout"
  | "resign"
  | "stalemate"
  | "threefold"
  | "fifty"
  | "material"
  | "mission"
  | "aborted";

/** Who stood better when the clock ran out, and by how much. */
export interface Balance {
  ahead: Color;
  lead: "even" | "slight" | "clear" | "winning" | "crushing" | "mate";
}

export interface GameResult {
  winner: Color | null;
  reason: EndReason;
  /** Only after a loss on time, when the game is over and knowing can't help anyone. */
  balance?: Balance;
}

export interface Clocks {
  white: number;
  black: number;
  running: Color | null;
}

export interface PlayerInfo {
  name: string;
  /** Seed for their colours. */
  bot: number;
  rating: number;
  /** Which goo they are. Null for bots, who are robots. Story bosses have their own. */
  goo: string | null;
  /** What floats inside their goo. */
  piece?: string;
  /** Chosen from the wardrobe. Without one, a robot keeps the hat it was born with. */
  hat: string | null;
  /** Held up for everyone to see. Earned with the rarest badges. */
  weapon?: string | null;
  dance: string | null;
  /** Wins in a row. */
  streak: number;
  /** Not signed in. */
  guest?: boolean;
  /** Their place in the world at this game's time control, only when it's on the leaderboard. */
  place?: number;
}

/** How a player is doing in games against people at one time control. */
export interface Standing {
  rating: number;
  games: number;
  wins: number;
  /** Their place in the world at this time control, only when it's on the leaderboard. */
  place?: number;
}

export interface Leader extends PlayerInfo, Standing {
  rank: number;
  /** The player receiving this message. */
  you: boolean;
  /** Has a page at /player/<name>: a member with a username. */
  page: boolean;
}

export interface Profile extends PlayerInfo {
  /** Only the time controls they've been matched at. */
  ranked: Partial<Record<TimeControlId, Standing>>;
  games: number;
  wins: number;
  bestStreak: number;
  /** Badge ids, and how many games each was earned in. */
  found: Record<string, number>;
  dare: { done: boolean; streak: number };
  /** Signed in. Guests play unrated, and earn no badges or goos. */
  member: boolean;
  /** How they see the board and pieces. */
  looks: Looks;
}

/** What any signed-in player sees on a member's page: their goo, ranks, numbers and badges. */
export interface PublicProfile extends PlayerInfo {
  ranked: Partial<Record<TimeControlId, Standing>>;
  games: number;
  wins: number;
  bestStreak: number;
  found: Record<string, number>;
}

/** One finished game in a player's history, from their side. */
export interface HistoryGame {
  id: string;
  endedAt: number;
  timeControl: TimeControlId;
  chess960: boolean;
  color: Color;
  opponent: PlayerInfo;
  /** The opponent was a member, with a page at /player/<name>. Not bots, bosses or guests. */
  opponentPage: boolean;
  result: "won" | "lost" | "draw";
  reason: EndReason;
  moves: number;
}

/** A player's numbers after the game, and how far the rating moved. */
export interface RatingChange {
  rating: number;
  change: number;
  streak: number;
}

export interface Spectator {
  id: number;
  bot: number;
  goo: string | null;
  hat: string | null;
}

export interface GameState {
  id: string;
  /** The side at the bottom of the board. */
  you: Color;
  watching: boolean;
  timeControl: TimeControlId;
  start: Start;
  /** Which side the browser plays, if this isn't a game between people. */
  bot: Color | null;
  mission: string | null;
  players: Record<Color, PlayerInfo | null>;
  /** Games won by each side's player since they first sat down together. */
  score: Record<Color, number>;
  /** Takebacks make a game unrated, and story missions always are. */
  rated: boolean;
  status: "waiting" | "playing" | "over";
  moves: string[];
  clocks: Clocks;
  result: GameResult | null;
  advantage: Color | null;
  level: 0 | 1 | 2;
  crowd: Spectator[];
}

/** A finished game, kept for good. Nothing from the engine: the analysis board works that out in the visitor's browser. */
export interface PastGame {
  id: string;
  start: Start;
  /** Packed. `unpackMoves` in replay.ts opens it. */
  moves: string;
  timeControl: TimeControlId;
  /** As they were when the game ended, before their ratings moved. */
  players: Record<Color, PlayerInfo>;
  result: Pick<GameResult, "winner" | "reason">;
  /** The side at the bottom: the player's, against a bot. */
  view: Color;
  endedAt: number;
}

/** Something collectible a player just did. Spotted from the moves alone, never from the engine. */
export interface Find {
  id: string;
  group: string;
  name: string;
  /** Called out across the board, not just on the name plate. */
  big: boolean;
  /** First time for the player receiving this message. */
  isNew: boolean;
  /** The goo this just unlocked, for the player receiving this message. */
  goo: string | null;
}

export interface LiveGame {
  id: string;
  players: Record<Color, PlayerInfo>;
  moves: number;
  watching: number;
}

/** The highest-rated matched game, for the little board in the lobby. Moves only, nothing from the engine. */
export interface TopGame {
  id: string;
  fen: string;
  lastMove: string;
  moves: number;
  players: Record<Color, PlayerInfo>;
  clocks: Clocks;
  watching: number;
  /** Set once it's over. It stays up until another game takes its place. */
  winner?: Color | null;
}

/** Who did something: a player, or a spectator by number. */
export type Sender = Color | number;

export type ClientMessage =
  /** `pass` proves who a signed-in player is; without one they play as a guest. Sent again when they sign in or out. */
  | { t: "hello"; token: string; pass?: string }
  /** From the website, not a player: an account was deleted. */
  | { t: "forget"; pass: string }
  /** From the admin dashboard. */
  | { t: "admin"; pass: string }
  /** A member's public page, and their games ending before `before`. Only for signed-in players. */
  | { t: "player"; name: string; before?: number }
  | { t: "create"; timeControl: TimeControlId; variant: Variant }
  | { t: "seek"; timeControl: TimeControlId; variant: Variant }
  | { t: "unseek" }
  | { t: "bot"; timeControl: TimeControlId; variant: Variant; level: BotLevel }
  | { t: "story"; mission: string }
  /** The moves that solved a story puzzle. */
  | { t: "solve"; mission: string; moves: string[] }
  | { t: "live" }
  /** Starts or stops following the top game. */
  | { t: "top"; on: boolean }
  | { t: "leaders"; timeControl: TimeControlId }
  | { t: "join"; id: string }
  /** A finished game, to analyse. Joining one that has left the server's memory gets the same answer. */
  | { t: "past"; id: string }
  /** Against a bot, the player's browser also sends the bot's moves. */
  | { t: "move"; uci: string; ply: number }
  | { t: "resign" }
  | { t: "takeback" }
  | { t: "rematch" }
  | { t: "emote"; id: EmoteId }
  | { t: "throw"; item: ThrowId; at: Color }
  | { t: "profile" }
  | { t: "reroll"; what: "name" | "bot" }
  /** Picks a goo's colour: the number its colourway comes from. */
  | { t: "colour"; bot: number }
  | { t: "wear"; slot: Slot; id: string | null }
  | { t: "look"; kind: LookKind; id: string };

export type ServerMessage =
  | { t: "created"; id: string }
  | { t: "forgotten" }
  | { t: "stats"; stats: ServerStats }
  /** `profile` is null if there's no such member; `signIn` if the asker isn't signed in. */
  | { t: "player"; name: string; before: number | null; profile: PublicProfile | null; games: HistoryGame[]; more: boolean; signIn?: true }
  | { t: "state"; state: GameState }
  | { t: "move"; ply: number; uci: string; clocks: Clocks }
  | ({ t: "fx" } & Fx)
  | { t: "finds"; side: Color; finds: Find[] }
  /** The opening, once no named line goes further or the game has left them all. */
  | { t: "opening"; name: string }
  | { t: "emote"; from: Sender; id: EmoteId }
  | { t: "throw"; from: Sender; item: ThrowId; at: Color }
  | { t: "crowd"; crowd: Spectator[] }
  | { t: "rematch"; by: Color }
  /** A player closed the page after the game, so won't be playing again. */
  | { t: "left"; side: Color }
  | { t: "live"; games: LiveGame[] }
  | { t: "past"; game: PastGame }
  | { t: "top"; game: TopGame | null }
  /** The top players, then the player asking if they're further down. */
  | { t: "leaders"; timeControl: TimeControlId; leaders: Leader[] }
  | { t: "profile"; profile: Profile }
  | { t: "end"; result: GameResult; clocks: Clocks; ratings: Record<Color, RatingChange> | null; score: Record<Color, number> }
  | { t: "error"; code: "not_found" };
