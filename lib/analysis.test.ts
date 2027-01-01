import assert from "node:assert/strict";
import { test } from "node:test";
import { positionAfter } from "@/shared/chess";
import { finalScore, isBlunder, markOf, parseInfo, playedLike, PLAYED_LIKE_MOVES, scoreText } from "./analysis";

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

test("a side that loses nothing played like a master, one that bleeds pawns like a beginner", () => {
  const plies = PLAYED_LIKE_MOVES * 2;
  const even = Array.from({ length: plies + 1 }, () => ({ pawns: 0, mate: null }));
  assert.equal(playedLike(even, plies, "white"), 3100);
  // White drops a pawn every move; Black's moves keep the score where White left it, so Black loses nothing.
  const bleeding = Array.from({ length: plies + 1 }, (_, ply) => ({ pawns: -Math.ceil(ply / 2), mate: null }));
  assert.equal(playedLike(bleeding, plies, "white"), 1140);
  assert.equal(playedLike(bleeding, plies, "black"), 3100);
  // Walking into mate on White's last move costs ten pawns, not a hundred: 1000 over ten moves is 100 a move.
  const thrown = even.map((score, ply) => (ply >= plies - 1 ? { pawns: -100, mate: 1 } : score));
  assert.equal(playedLike(thrown, plies, "white"), 1140);
  // Not yet scored, or too short to say.
  assert.equal(playedLike([...even.slice(0, 5), undefined, ...even.slice(6)], plies, "white"), null);
  assert.equal(playedLike(even.slice(0, 7), 6, "white"), null);
});

