import assert from "node:assert/strict";
import { test } from "node:test";
import { STANDARD } from "./chess";
import { sacrificeOf, tookOn } from "./sacrifice";

const size = (line: string, fen?: string) => sacrificeOf({ start: fen ? { fen, chess960: false } : STANDARD, moves: line.split(" ") })?.size ?? 0;

test("ordinary moves and fair trades give nothing up", () => {
  assert.equal(size("e2e4"), 0);
  assert.equal(size("e2e4 d7d5 e4d5 d8d5"), 0);
  // Knight for knight.
  assert.equal(size("e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 b5c6"), 0);
  // A pawn gambit is too small to count.
  assert.equal(size("e2e4 e7e5 f2f4"), 0);
});

test("a queen thrown where it can be taken is a queen sacrifice", () => {
  // Qxf7+?? with no support: the king takes.
  assert.equal(size("e2e4 e7e5 d1h5 b8c6 h5f7"), 5);
  // Legal's mate: the knight leaves and the pinned-behind queen is left hanging.
  assert.deepEqual(sacrificeOf({ start: STANDARD, moves: "e2e4 e7e5 g1f3 d7d6 f1c4 c8g4 b1c3 g7g6 f3e5".split(" ") }), { size: 5, square: "d1" });
});

test("a rook for a knight is an exchange sacrifice, a bishop for a pawn is a small one", () => {
  // Rxf6 gxf6.
  assert.equal(size("f1f6", "6k1/6pp/5n2/8/8/8/6PP/5RK1 w - - 0 1"), 2);
  // Greek gift: Bxh7+ Kxh7.
  assert.equal(size("d3h7", "r1bq1rk1/pppn1ppp/4pn2/3p4/3P4/3BPN2/PPP2PPP/RNBQ1RK1 w - - 0 1"), 2);
});

test("a piece that could have retreated is sacrificed, even if it was attacked", () => {
  // Fried Liver: Ng5 is attacked by the queen but could go home. Nxf7 Kxf7 gives a knight for a pawn.
  assert.equal(size("e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 f6d5 g5f7"), 2);
});

test("a piece that was already lost isn't sacrificed again", () => {
  // The knight on a8 is attacked with nowhere safe to go, so it grabs a defended pawn on its way out.
  assert.equal(size("a8c7", "N2k4/2p5/1p6/8/8/5b2/8/7K w - - 0 1"), 0);
});

test("promoting where the new queen is taken only gives up a pawn", () => {
  assert.equal(size("d7d8q", "2r4k/3P4/8/8/8/8/8/4K3 w - - 0 1"), 0);
});

test("a quiet move that leaves some other piece loose isn't a sacrifice", () => {
  // The king stops guarding the knight.
  assert.equal(size("e2f1", "3rk3/8/8/8/8/8/3NK3/8 w - - 0 1"), 0);
});

test("a capturer pinned to its king doesn't count", () => {
  // The rook on e7 can't leave the e-file, so the knight on d6 is safe.
  assert.equal(size("b5d6", "4k3/4r3/8/1N6/8/8/8/4R1K1 w - - 0 1"), 0);
});

test("a capture says where it took", () => {
  assert.equal(tookOn({ start: STANDARD, moves: ["e2e4", "d7d5", "e4d5"] }), "d5");
  assert.equal(tookOn({ start: STANDARD, moves: ["e2e4"] }), null);
});
