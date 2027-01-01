import assert from "node:assert/strict";
import { test } from "node:test";
import { TAUNT_BURST, TAUNT_GAP_MS, TAUNT_WINDOW_MS, tauntSent, tauntWait } from "./emotes";

test("taunts need a short gap, and a burst uses up the window", () => {
  let sent: number[] = [];
  assert.equal(tauntWait(sent, 0), 0);
  sent = tauntSent(sent, 0);
  assert.equal(tauntWait(sent, 100), TAUNT_GAP_MS - 100);
  for (let i = 1; i < TAUNT_BURST; i++) {
    assert.equal(tauntWait(sent, i * TAUNT_GAP_MS), 0);
    sent = tauntSent(sent, i * TAUNT_GAP_MS);
  }
  // A whole burst: the next waits until the first falls out of the window.
  const now = TAUNT_BURST * TAUNT_GAP_MS;
  assert.equal(tauntWait(sent, now), TAUNT_WINDOW_MS - now);
  assert.equal(tauntWait(sent, TAUNT_WINDOW_MS), 0);
  assert.ok(tauntSent(sent, TAUNT_WINDOW_MS).length <= TAUNT_BURST);
});
