import assert from "node:assert/strict";
import { test } from "node:test";
import { BOARDS, DEFAULT_LOOKS, isLook, LOOK_CHOICES, MEMBERS_ONLY, PIECE_SETS, TINTS } from "./looks";

const HEX = /^#[0-9a-f]{6}$/i;

test("only real choices of real kinds are looks", () => {
  assert.ok(isLook("board", "wood"));
  assert.ok(isLook("pieces", "crisp"));
  assert.ok(isLook("tint", "neon"));
  for (const [kind, id] of [["board", "nope"], ["pieces", "wood"], ["colour", "wood"], ["board", null], [null, "wood"], ["toString", "wood"], ["board", "toString"]]) {
    assert.equal(isLook(kind, id), false, `${kind}: ${id}`);
  }
});

test("the defaults are choices, and every choice has a unique id and a name", () => {
  for (const [kind, choices] of Object.entries(LOOK_CHOICES)) {
    assert.ok(isLook(kind, DEFAULT_LOOKS[kind as keyof typeof DEFAULT_LOOKS]), kind);
    assert.equal(new Set(choices.map(({ id }) => id)).size, choices.length, kind);
    for (const choice of choices) assert.ok(choice.name.length > 0, `${kind} ${choice.id}`);
  }
});

test("boards have two different square colours, and tints three stops a side", () => {
  for (const { id, light, dark } of BOARDS) {
    assert.match(light, HEX, id);
    assert.match(dark, HEX, id);
    assert.notEqual(light, dark, id);
  }
  for (const tint of TINTS) {
    if (tint.id === "classic") continue;
    for (const ramp of [tint.white, tint.black]) {
      assert.equal(ramp?.length, 3, tint.id);
      for (const stop of ramp!) assert.match(stop, HEX, tint.id);
    }
  }
});

test("anyone picks crisp pieces, but board colours and tints are for members", () => {
  assert.deepEqual(MEMBERS_ONLY, { board: true, pieces: false, tint: true });
  assert.deepEqual(PIECE_SETS.map(({ id }) => id), ["pixel", "crisp"]);
});
