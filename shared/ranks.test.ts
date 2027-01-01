import assert from "node:assert/strict";
import { test } from "node:test";
import { numberedPlace, progressSteps, RANKS, rankLabel, rankOf, toNext } from "./ranks";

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

test("only a top-100 Arcade Legend carries a number", () => {
  const legend = rankOf(3000);
  assert.equal(rankLabel(legend, 12), "Arcade Legend #12");
  assert.equal(numberedPlace(legend, 100), 100);
  assert.equal(rankLabel(legend, 101), "Arcade Legend");
  assert.equal(rankLabel(legend), "Arcade Legend");
  assert.equal(rankLabel(rankOf(2899), 1), "Ethereal III");
});

test("what's left to climb is said in words", () => {
  assert.equal(toNext(rankOf(1200), 1200), "40 to Gold II");
  assert.equal(toNext(rankOf(3000), 3000), "The top of the ladder");
});

test("the after-game bar slides within a rank, or runs out and carries on across one", () => {
  const names = (before: number, after: number) => progressSteps(before, after).map(({ rank, progress }) => [rank.name, progress]);
  assert.deepEqual(names(1200, 1220), [["Gold I", 0.5], ["Gold I", 0.75]]);
  assert.deepEqual(names(1230, 1250), [["Gold I", 0.875], ["Gold I", 1], ["Gold II", 0], ["Gold II", 0.125]]);
  assert.deepEqual(names(1170, 1150), [["Gold I", 0.125], ["Gold I", 0], ["Silver III", 1], ["Silver III", 0.875]]);
  assert.deepEqual(names(2950, 2990), [["Arcade Legend", 1], ["Arcade Legend", 1]]);
});

test("every division is there once, in order, with Astral and Ethereal above Grandmaster", () => {
  const tiers = [...new Set(RANKS.map(({ tier }) => tier.id))];
  assert.deepEqual(tiers, ["bronze", "silver", "gold", "platinum", "diamond", "master", "grandmaster", "astral", "ethereal", "legend"]);
  assert.ok(RANKS.every((rank, i) => rank.level === i));
  assert.deepEqual(RANKS.filter(({ tier }) => tier.id === "ethereal").map(({ from }) => from), [2600, 2700, 2800]);
  for (let rating = 0; rating <= 3200; rating += 7) {
    const { progress } = rankOf(rating);
    assert.ok(progress >= 0 && progress <= 1, `progress at ${rating}`);
  }
});
