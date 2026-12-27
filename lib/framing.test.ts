import assert from "node:assert/strict";
import { test } from "node:test";
import { frame } from "./framing";

const ALL = [..."abcdefgh"].flatMap((file) => [..."12345678"].map((rank) => file + rank));

test("any two squares are whole, from either side, and only board is on screen, however far apart", () => {
  for (const orientation of ["white", "black"] as const) {
    for (const a of ALL) {
      for (const b of ALL) {
        const { x, y, size } = frame([a, b], orientation);
        for (const from of [x, y]) assert.ok(from >= 0 && from + size <= 1 + 1e-9);
        for (const square of [a, b]) {
          const file = square.charCodeAt(0) - 97;
          const rank = Number(square[1]) - 1;
          const [left, top] = (orientation === "white" ? [file, 7 - rank] : [7 - file, rank]).map((n) => n / 8);
          for (const [at, from] of [[left, x], [top, y]]) {
            assert.ok(at >= from - 1e-9 && at + 1 / 8 <= from + size + 1e-9, `${orientation} ${a} ${b}`);
          }
        }
      }
    }
  }
});

test("it stays a close-up when the action is close together", () => {
  assert.equal(frame(["h8", "h7", "f6"], "white").size, 0.5);
  assert.equal(frame(["a8", "h8"], "white").size, 1);
});
