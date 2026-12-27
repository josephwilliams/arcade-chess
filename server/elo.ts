import { K_NEW, K_SETTLED, MIN_RATING, SETTLED_GAMES } from "./tuning";

/** Elo points gained or lost. `score` is 1 for a win, 0.5 for a draw, 0 for a loss. */
export function eloChange(rating: number, opponent: number, score: number, games: number): number {
  const expected = 1 / (1 + 10 ** ((opponent - rating) / 400));
  const change = Math.round((games < SETTLED_GAMES ? K_NEW : K_SETTLED) * (score - expected));
  return Math.max(change, MIN_RATING - rating);
}
