import { K_FIRST, K_SETTLED, MIN_RATING, SETTLED_GAMES } from "./tuning";

/** How far one game moves a rating: a lot at first, easing to K_SETTLED once `games` reaches SETTLED_GAMES. */
export const kFactor = (games: number) => Math.max(K_SETTLED, K_FIRST - ((K_FIRST - K_SETTLED) * games) / SETTLED_GAMES);

/** Elo points gained or lost. `score` is 1 for a win, 0.5 for a draw, 0 for a loss. */
export function eloChange(rating: number, opponent: number, score: number, games: number): number {
  const expected = 1 / (1 + 10 ** ((opponent - rating) / 400));
  const change = Math.round(kFactor(games) * (score - expected));
  return Math.max(change, MIN_RATING - rating);
}
