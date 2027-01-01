import assert from "node:assert/strict";
import { test } from "node:test";
import { positionAfter } from "@/shared/chess";
import { finalScore, isBlunder, markOf, parseInfo, scoreText } from "./analysis";

const at = (pawns: number) => ({ pawns, mate: null });

test("Stockfish's output is read from White's side, and unfinished verdicts are skipped", () => {
  const info = "info depth 12 seldepth 22 multipv 2 score cp 31 nodes 207008 nps 524070 hashfull 67 time 395 pv e8g8 c3d4";
  assert.deepEqual(parseInfo(info, "black"), { depth: 12, rank: 2, score: at(-0.31), moves: ["e8g8", "c3d4"] });
  assert.deepEqual(parseInfo(info.replace("cp 31", "mate -3"), "black")!.score, { pawns: 100, mate: 3 });
  assert.equal(parseInfo(info.replace("cp 31", "cp 31 lowerbound"), "white"), null);
  assert.equal(parseInfo("info depth 12 currmove e2e4 currmovenumber 1", "white"), null);
  assert.deepEqual([at(1.25), at(-0.04), { pawns: -100, mate: 5 }].map(scoreText), ["+1.3", "0.0", "-M5"]);
});

test("a blunder throws a game away, not a lost one or a won one", () => {
  assert.ok(isBlunder(at(0.3), at(-3), "white"));
  assert.ok(isBlunder(at(-3), at(0.3), "black"));
  assert.ok(!isBlunder(at(0.3), at(-3), "black"));
  assert.ok(!isBlunder(at(15), at(9), "white"));
  const mated = finalScore(positionAfter("f2f3 e7e5 g2g4 d8h4".split(" ")));
  assert.ok(isBlunder(at(0), mated, "white"));
});

test("smaller slips get smaller marks, and a fine move gets none", () => {
  assert.equal(markOf(at(0), at(-3), "white")?.mark, "??");
  assert.equal(markOf(at(0), at(-1.2), "white")?.mark, "?");
  assert.equal(markOf(at(0), at(-0.6), "white")?.mark, "?!");
  assert.equal(markOf(at(0), at(-0.4), "white"), null);
  assert.equal(markOf(at(0), at(1.2), "black")?.mark, "?");
});
