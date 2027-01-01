import assert from "node:assert/strict";
import { test } from "node:test";
import { RANKS, rankOf } from "./ranks";

test("ratings map to ranks, new players start in Gold I, and the top has no ceiling", () => {
  assert.equal(rankOf(1200).name, "Gold I");
  assert.equal(rankOf(0).name, "Bronze I");
  assert.equal(rankOf(1200).progress, 0.5);
  assert.equal(rankOf(1160).name, "Gold I");
  assert.equal(rankOf(1159).name, "Silver III");
  assert.equal(rankOf(1240).name, "Gold II");
  assert.equal(rankOf(759).name, "Bronze I");
  assert.equal(rankOf(760).name, "Bronze II");
  assert.equal(rankOf(2360).name, "Astral I");
  assert.equal(rankOf(2899).name, "Ethereal III");
  assert.equal(rankOf(2900).name, "Arcade Legend");
  assert.equal(rankOf(5000).name, "Arcade Legend");
  assert.equal(rankOf(5000).progress, 1);
  assert.equal(RANKS.length, 28);
  assert.ok(RANKS.every((rank, i) => i === 0 || rank.from === RANKS[i - 1].to), "no gaps between ranks");
});
