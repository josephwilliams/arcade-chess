import assert from "node:assert/strict";
import { test } from "node:test";
import { eloChange, kFactor } from "./elo";
import { K_FIRST, K_SETTLED, SETTLED_GAMES } from "./tuning";
import { START_RATING } from "../shared/tuning";
import { rankOf } from "../shared/ranks";

test("new players swing a lot, easing down until their rating settles", () => {
  assert.equal(kFactor(0), K_FIRST);
  assert.equal(kFactor(SETTLED_GAMES), K_SETTLED);
  assert.equal(kFactor(500), K_SETTLED);
  for (let games = 1; games <= SETTLED_GAMES; games++) assert.ok(kFactor(games) < kFactor(games - 1));
  assert.equal(eloChange(1200, 1200, 1, 0), 100);
  assert.equal(eloChange(1200, 1200, 0, 0), -100);
  assert.equal(eloChange(1200, 1200, 0.5, 0), 0);
  assert.equal(eloChange(1200, 1200, 1, 10), 70);
  assert.equal(eloChange(1200, 1200, 1, SETTLED_GAMES), 10);
});

test("Elo rewards upsets, and never goes below the floor", () => {
  assert.ok(eloChange(1200, 2200, 1, 30) > 18);
  assert.ok(eloChange(2200, 1200, 1, 30) <= 1);
  assert.equal(eloChange(100, 100, 0, 0), 0);
  assert.equal(eloChange(150, 150, 0, 0), -50);
});

test("everyone starts in Bronze I, and one loss can't drop them lower", () => {
  assert.equal(rankOf(START_RATING).name, "Bronze I");
  assert.equal(rankOf(START_RATING + eloChange(START_RATING, START_RATING, 0, 0)).name, "Bronze I");
});

test("a strong newcomer reaches their level in twenty-odd wins", () => {
  // Matched with players at their own rating, winning as a 2000 player would against them.
  let rating = START_RATING;
  let games = 0;
  while (rating < 1900 && games < 60) rating += eloChange(rating, rating, 1, games++);
  assert.ok(games <= 25, `took ${games} games`);
});
