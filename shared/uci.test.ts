import { test } from "node:test";
import assert from "node:assert/strict";
import { STANDARD } from "./chess";
import { mayBeBlunder } from "./uci";

const at = (score: number) => ({ score, mate: null });
const afterWhite = { start: STANDARD, moves: ["e2e4"] };
const afterBlack = { start: STANDARD, moves: ["e2e4", "e7e5"] };

test("the puzzle search is only for the side that just moved dropping", () => {
  assert.equal(mayBeBlunder(afterWhite, at(-2), at(1)), true);
  assert.equal(mayBeBlunder(afterBlack, at(2), at(-1)), true);
  // Gaining isn't a blunder.
  assert.equal(mayBeBlunder(afterWhite, at(4), at(1)), false);
  assert.equal(mayBeBlunder(afterBlack, at(-4), at(-1)), false);
  // Too small, or still winning by plenty after it.
  assert.equal(mayBeBlunder(afterWhite, at(-1), at(1)), false);
  assert.equal(mayBeBlunder(afterWhite, at(6), at(12)), false);
  assert.equal(mayBeBlunder(afterWhite, at(-2), null), false);
});
