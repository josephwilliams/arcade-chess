import assert from "node:assert/strict";
import { test } from "node:test";
import { passed, readSeen, writeSeen } from "./milestones";

test("a milestone is passed once, and a jump past several names only the biggest", () => {
  assert.equal(passed(0, 9), null);
  assert.equal(passed(0, 10), 10);
  assert.equal(passed(10, 24), null);
  assert.equal(passed(10, 600), 500);
  assert.equal(passed(500, 499), null, "dipping and coming back isn't news");
});

test("what's been announced round-trips through one tag, and junk reads as nothing yet", () => {
  const seen = { playing: 50, games: 250, accounts: 10 };
  assert.deepEqual(readSeen(writeSeen(seen)), seen);
  assert.deepEqual(readSeen(undefined), { playing: 0, games: 0, accounts: 0 });
  assert.deepEqual(readSeen("playing:lots,who:5,games:25"), { playing: 0, games: 25, accounts: 0 });
});
