import assert from "node:assert/strict";
import { test } from "node:test";
import { DARES, dareFor } from "../shared/dares";
import { CAST, followUp, MISSIONS, partOf } from "../shared/story";
import { solves } from "../shared/stasis";
import { isUnlocked, WARDROBE } from "../shared/wardrobe";
import { FEATS } from "./feats";

const ids = new Set(FEATS.map(({ id }) => id));

test("every badge has its own id", () => {
  assert.equal(ids.size, FEATS.length);
});

test("every puzzle's solution works, and needs all its moves", () => {
  for (const { id, puzzle } of MISSIONS) {
    if (!puzzle) continue;
    const moves = puzzle.solution.split(" ");
    assert.equal(moves.length, puzzle.moves, id);
    assert.ok(solves(puzzle, moves), `${id} can be solved`);
    assert.ok(!solves(puzzle, moves.slice(0, -1)), `${id} isn't solved early`);
  }
});

test("part two is harder, ends at 2200, and follows on only within a part", () => {
  const ratings = MISSIONS.filter((mission) => partOf(mission) === 1).flatMap(({ battle }) => battle?.rating ?? []);
  assert.deepEqual(ratings, ratings.toSorted((a, b) => a - b));
  assert.equal(ratings.at(-1), 2200);
  assert.ok(ratings[0] >= 1500);
  assert.equal(followUp(MISSIONS[0], {}), MISSIONS[1]);
  assert.equal(followUp(MISSIONS[0], { [`story:${MISSIONS[1].id}`]: 1 }), undefined);
  for (const mission of MISSIONS) if (mission.finale) assert.equal(followUp(mission, {}), undefined);
});

test("missions are either a battle or a puzzle, with badges and speakers that exist", () => {
  for (const { id, goal, battle, puzzle, brief, after } of MISSIONS) {
    assert.notEqual(Boolean(battle), Boolean(puzzle), id);
    if (goal.kind === "feat") assert.ok(ids.has(goal.feat), goal.feat);
    for (const { who, text } of [...brief, ...after]) assert.ok(who in CAST && text.length < 140, `${id}: ${text}`);
  }
});

test("dares and outfits point at real badges, and every dare comes up", () => {
  for (const { feat } of DARES) assert.ok(ids.has(feat), feat);
  const round = DARES.length * 700;
  assert.equal(new Set(DARES.map((_, i) => dareFor(round + i).id)).size, DARES.length);
  for (const item of Object.values(WARDROBE).flat()) {
    for (const badge of [item.badge ?? []].flat()) assert.ok(ids.has(badge) && item.how, badge);
    assert.ok(!item.badge || !isUnlocked(item, {}), item.id);
  }
});
