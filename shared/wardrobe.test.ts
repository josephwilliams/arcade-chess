import assert from "node:assert/strict";
import { test } from "node:test";
import { WEAPON_DRAWINGS } from "../lib/goos";
import { FEATS } from "../server/feats";
import { isUnlocked, WARDROBE, WEAPONS } from "./wardrobe";

test("every weapon is earned by a real feat, one feat each, and is drawn", () => {
  const feats = new Set(FEATS.map(({ id }) => id));
  for (const weapon of WEAPONS) {
    assert.ok(typeof weapon.badge === "string" && feats.has(weapon.badge), `${weapon.id} needs ${weapon.badge}`);
    assert.ok(WEAPON_DRAWINGS[weapon.id], `${weapon.id} has no drawing`);
  }
  assert.equal(new Set(WEAPONS.map(({ badge }) => badge)).size, WEAPONS.length);
  assert.deepEqual(Object.keys(WEAPON_DRAWINGS).sort(), WEAPONS.map(({ id }) => id).sort());
});

test("a weapon stays locked until its feat is found", () => {
  const sword = WEAPONS.find(({ id }) => id === "sword")!;
  assert.equal(isUnlocked(sword, {}), false);
  assert.equal(isUnlocked(sword, { "flawless-victory": 3 }), false);
  assert.ok(isUnlocked(sword, { "family-fork": 1 }));
});

test("every slot's items have unique ids", () => {
  for (const [slot, items] of Object.entries(WARDROBE)) assert.equal(new Set(items.map(({ id }) => id)).size, items.length, slot);
});
