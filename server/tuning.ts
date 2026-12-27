import { availableParallelism } from "node:os";

export * from "../shared/tuning";

// Effects engine, for games between people
export const EVAL_HASH_MB = 16;
export const EVAL_POOL_SIZE = Number(process.env.EVAL_POOL_SIZE) || Math.max(1, availableParallelism() - 2);
/** Searches still queued after this long are dropped instead of building a backlog. */
export const MAX_QUEUE_MS = 1_000;
export const CACHE_PLIES = 20;
export const CACHE_SIZE = 50_000;

export const LEADERS_SHOWN = 50;

// Ratings (Elo). New players move faster until their rating settles.
export const MIN_RATING = 100;
export const K_NEW = 40;
export const K_SETTLED = 20;
export const SETTLED_GAMES = 30;

// Game housekeeping
export const FIRST_MOVE_MS = 30_000;
export const WAITING_TTL_MS = 30 * 60_000;
export const FINISHED_TTL_MS = 10 * 60_000;
export const EMOTE_GAP_MS = 500;
/** How long the lobby's top game shows its result before the next one comes on. */
export const TOP_HOLD_MS = 5_000;
