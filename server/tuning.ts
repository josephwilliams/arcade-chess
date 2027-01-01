import { availableParallelism } from "node:os";

export * from "../shared/tuning";

// Effects engine, for games between people
export const EVAL_HASH_MB = 16;
/** Node needs about half a core for 2,000 games at once (load-tested), so Stockfish gets the rest. */
export const EVAL_POOL_SIZE = Number(process.env.EVAL_POOL_SIZE) || Math.max(1, availableParallelism() - 1);
/** A search that waited this long for a free engine is a sign of a crunch, so it runs a quicker one. */
export const BUSY_WAIT_MS = 25;
/** The quicker searches: they pick slightly fewer of the right effects, at half the cost or less. */
export const BUSY_NODES = 1_000;
export const BUSY_PUZZLE_NODES = 5_000;
/** Searches still queued after this long are dropped instead of building a backlog. */
export const MAX_QUEUE_MS = 1_000;
export const CACHE_PLIES = 20;
export const CACHE_SIZE = 50_000;

export { NUMBERED as LEADERS_SHOWN } from "../shared/ranks";

// Ratings (Elo). New players start at the bottom and move fast, as on lichess: K starts at K_FIRST and eases down to
// K_SETTLED over their first SETTLED_GAMES, so a strong player climbs to their level in twenty-odd wins.
export const MIN_RATING = 100;
export const K_FIRST = 200;
export const K_SETTLED = 20;
export const SETTLED_GAMES = 30;

// Game housekeeping
export const FIRST_MOVE_MS = 30_000;
export const WAITING_TTL_MS = 30 * 60_000;
export const FINISHED_TTL_MS = 10 * 60_000;
export const EMOTE_GAP_MS = 500;
/** How long the lobby's top game shows its result before the next one comes on. */
export const TOP_HOLD_MS = 5_000;

/** Games on each page of a player's history. */
export const HISTORY_PAGE = 20;
