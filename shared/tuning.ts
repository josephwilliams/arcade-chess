import type { BotLevel, PlayerInfo } from "./protocol";

// Everything here is also used in the browser, where bot games run. Evals are in pawns.

// Ambient glow: enter/exit thresholds differ so it doesn't flicker.
export const LEVEL_1 = { enter: 1.5, exit: 1.0 };
export const LEVEL_2 = { enter: 3, exit: 2.5 };

// Swings
export const EVAL_CAP = 20;
export const MIN_SWING = 3;
export const EXPLOSION_SWING = 5;
export const BRUTALITY_SWING = 10;
/** A side still losing by this much gets no effect for being let off the hook a little. */
export const STILL_LOST = 5;
/** A side must drop below this before FINISH THEM can fire for it again. */
export const FINISH_REARM = 3;
/** FINISH THEM is for the end of a game: before move 20, a forced mate is just a blunder to punish. */
export const FINISH_FROM_PLY = 40;
/** Giving up at least this much material, in pawns, without the engine minding, is a sacrifice. A rook for a knight just makes it. */
export const SACRIFICE_MIN = 2;
/** A blunder becomes a puzzle for the other side when no more than this many moves cash it in. */
export const PUZZLE_MOVES = 2;
/** A blunder's crack has this intensity when it's a puzzle. */
export const PUZZLE = 2;

/** Every move's effect is shown exactly this long after the move. */
export const FX_DELAY_MS = 200;

// Against a 100k search over 120 games, 2k nodes picks nearly the same effects as 5k (65% vs 69% found) at
// under half the CPU. The puzzle search keeps its depth: it finds FINISH THEM mates the quick search misses.
export const EVAL_NODES = 2_000;
export const EVAL_MAX_MS = 150;
/** After a big swing, the best few replies are searched too, to see whether it's a puzzle. */
export const PUZZLE_NODES = 15_000;

// Bots
export const BOT_DELAY_MS = { min: 500, max: 1_800 };
export const PLAIN = { goo: null, hat: null, dance: null, streak: 0 };
export const BOT_PLAYERS: Record<BotLevel, PlayerInfo> = {
  easy: { name: "Rookie", bot: 11, rating: 800, ...PLAIN },
  medium: { name: "Pro", bot: 2024, rating: 1400, ...PLAIN },
  hard: { name: "Boss", bot: 777, rating: 1950, ...PLAIN },
};
/** How far a bot's rating can wander from game to game, either way, so no two hard games feel the same. */
export const BOT_SPREAD: Record<BotLevel, number> = { easy: 0, medium: 0, hard: 50 };

/** A quarter of the way into Bronze I: everyone starts at the bottom of the ladder. */
export const START_RATING = 700;
