import assert from "node:assert/strict";
import { test } from "node:test";
import { gooColor, skinCount, WEAPON_DRAWINGS } from "../lib/goos";
import { FEATS } from "../server/feats";
import { isUnlocked, startingBot, WARDROBE, WEAPONS } from "./wardrobe";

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

test("no one starts as the near-white goo, which looks like a ghost", () => {
  assert.equal(skinCount("goo"), 10);
  assert.equal(gooColor({ bot: 8, goo: "goo" }), "#f3ecff");
  for (let seed = 0; seed < 100; seed++) assert.notEqual(startingBot(seed) % 10, 8);
  assert.equal(startingBot(41), 41);
});
