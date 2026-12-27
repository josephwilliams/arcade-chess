import assert from "node:assert/strict";
import { test } from "node:test";
import { eloChange } from "./elo";

test("Elo rewards upsets, and settles after thirty games", () => {
  assert.equal(eloChange(1200, 1200, 1, 0), 20);
  assert.equal(eloChange(1200, 1200, 0, 0), -20);
  assert.equal(eloChange(1200, 1200, 0.5, 0), 0);
  assert.equal(eloChange(1200, 1200, 1, 30), 10);
  assert.ok(eloChange(1200, 2200, 1, 0) > 35);
  assert.ok(eloChange(2200, 1200, 1, 0) <= 1);
  assert.equal(eloChange(100, 100, 0, 0), 0);
});
