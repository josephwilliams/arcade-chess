import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chess960Start, positionAfter, positionKey, STANDARD, startPosition, tryPlay, type Start } from "../shared/chess";
import { MISSIONS } from "../shared/story";
import { START } from "../shared/effects";
import { FULL_STRENGTH, parseScore, strengthFor } from "../shared/uci";
import { EnginePool, Engines } from "./engine";

const engines = new Engines(1);
before(() => engines.ready);
after(() => engines.close());

const analyse = (line: string, start: Start = STANDARD) => {
  const moves = line.split(" ");
  return engines.analyse({ start, moves }, positionKey(positionAfter(moves, start)));
};

test("scores are flipped to White's point of view", () => {
  assert.deepEqual(parseScore("info depth 9 score cp 150 nodes 1", "white"), { score: 1.5, mate: null });
  assert.deepEqual(parseScore("info depth 9 score cp 150 nodes 1", "black"), { score: -1.5, mate: null });
  assert.deepEqual(parseScore("info depth 9 score mate -2 nodes 1", "white"), { score: -20, mate: "black" });
  assert.equal(parseScore("info depth 9 score cp 32 lowerbound nodes 1", "white"), null);
});

test("finds that White is winning after Black hangs the queen", async () => {
  const result = await analyse("e2e4 e7e5 g1f3 d8g5");
  assert.ok(result!.score > 5, `score was ${result!.score}`);
});

test("finds mate for Black after 1. f3 e5 2. g4", async () => {
  assert.equal((await analyse("f2f3 e7e5 g2g4"))!.mate, "black");
});

test("castling reaches Stockfish in a form it accepts", async () => {
  const pos = positionAfter("e2e4 e7e5 g1f3 b8c6 f1c4 f8c5".split(" "));
  assert.equal(tryPlay(pos, "e1h1"), "e1g1");
  // Black then hangs the queen. If castling were dropped, this would not be evaluated as such.
  const result = await analyse("e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1 d8g5");
  assert.ok(result!.score > 5, `score was ${result!.score}`);
});

test("Chess960: the usual position is number 518, and castling reaches Stockfish", async () => {
  assert.equal(chess960Start(518).fen, STANDARD.fen);
  const starts = Array.from({ length: 960 }, (_, i) => chess960Start(i).fen);
  assert.equal(new Set(starts).size, 960);
  starts.forEach((fen) => startPosition({ fen, chess960: true }));

  // King on f1, rook on g1: castling leaves the king on g1 and the rook on f1.
  const start = { fen: "bnrbqkrn/pppppppp/8/8/8/8/PPPPPPPP/BNRBQKRN w KQkq - 0 1", chess960: true };
  const pos = startPosition(start);
  assert.equal(tryPlay(pos, "f1g1", true), "f1g1");
  assert.equal(pos.board.getRole(6), "king");
  assert.equal(pos.board.getRole(5), "rook");
  assert.ok(await analyse("f1g1 a7a6", start));
});

test("every bot and boss plays legal moves from its starting position", async () => {
  const pool = new EnginePool(1);
  await pool.ready;
  const battles = MISSIONS.flatMap(({ battle }) => battle ?? []);
  const games = [
    ...[1000, 1600, 2200].map((rating) => ({ rating, start: STANDARD })),
    ...battles.map(({ rating, fen = STANDARD.fen, chess960 = false }) => ({ rating, start: { fen, chess960 } })),
  ];
  for (const { rating, start } of games) {
    const pos = startPosition(start);
    assert.equal(pos.turn, "white", "White always starts");
    const result = await pool.search({ start, moves: [] }, strengthFor(rating));
    assert.ok(tryPlay(pos, result!.bestMove, start.chess960), `${rating} played ${result!.bestMove} in ${start.fen}`);
  }
  // Back to full strength afterwards, as the browser's single engine needs.
  const line = { start: STANDARD, moves: "e2e4 e7e5 g1f3 d8g5".split(" ") };
  const full = await pool.search(line, { options: FULL_STRENGTH, go: "go nodes 5000" });
  assert.ok(full!.eval!.score > 5);
  pool.close();
});

test("a quick look settles quiet moves, and swings get the full search", async () => {
  const quiet = await engines.analyse({ start: STANDARD, moves: ["e2e4"] }, "quiet", [START]);
  assert.ok(Math.abs(quiet!.score) < 1.5);
  const blunder = await engines.analyse({ start: STANDARD, moves: "e2e4 e7e5 g1f3 d8g5".split(" ") }, "blunder", [START, START]);
  assert.ok(blunder!.score > 5);
});

test("the move the last search expected keeps its score without a search", async () => {
  const first = await engines.analyse({ start: STANDARD, moves: ["e2e4"] }, "expecting", [START]);
  assert.ok(first?.bestMove);
  const reply = await engines.analyse({ start: STANDARD, moves: ["e2e4", first.bestMove] }, "expected", [START, first]);
  assert.deepEqual(reply, { score: first.score, mate: first.mate });
  const other = first.bestMove === "e7e5" ? "c7c5" : "e7e5";
  const searched = await engines.analyse({ start: STANDARD, moves: ["e2e4", other] }, "unexpected", [START, first]);
  assert.ok(searched?.bestMove);
});

test("a search that waits for a busy engine runs its quicker version", async () => {
  const pool = new EnginePool(1);
  await pool.ready;
  const line = { start: STANDARD, moves: ["e2e4"] };
  const slow = pool.search(line, { options: ["MultiPV value 1"], go: "go movetime 100" });
  const waiting = pool.search(line, { options: ["MultiPV value 1"], go: "go nodes 2000" }, { options: ["MultiPV value 1"], go: "go nodes 500" });
  assert.equal((await slow)!.quick, false);
  assert.equal((await waiting)!.quick, true);
  // Nothing waiting, so the full search.
  assert.equal((await pool.search(line, { options: ["MultiPV value 1"], go: "go nodes 2000" }, { options: ["MultiPV value 1"], go: "go nodes 500" }))!.quick, false);
  pool.close();
});
