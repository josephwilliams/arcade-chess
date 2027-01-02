import assert from "node:assert/strict";
import { test } from "node:test";
import { autoSize, readScale, sizeFor } from "./scale";

test("auto picks the smallest size that runs the busiest minute at 60% or less", () => {
  assert.deepEqual([0, 0.6, 0.61, 1.2, 1.3, 2.8, 4.8, 5, 50].map(autoSize), [1, 1, 2, 2, 4, 8, 8, 8, 8]);
});

test("a fixed size wins; auto follows the last session's load, or stays put with none measured", () => {
  assert.equal(sizeFor(4, 0, 1), 4);
  assert.equal(sizeFor("auto", 0.1, 4), 1);
  assert.equal(sizeFor("auto", null, 4), 4);
});

test("the setting and the load are read back from the machine's tags, and junk reads as auto, unmeasured", () => {
  assert.deepEqual(readScale({ scale: "2", peak: "0.35" }), { setting: 2, peak: 0.35 });
  assert.deepEqual(readScale({ scale: "auto" }), { setting: "auto", peak: null });
  assert.deepEqual(readScale({ scale: "3", peak: "lots" }), { setting: "auto", peak: null });
  assert.deepEqual(readScale(undefined), { setting: "auto", peak: null });
});
