import assert from "node:assert/strict";
import { test } from "node:test";
import { makeFen } from "chessops/fen";
import { parsePgn, startingPosition } from "chessops/pgn";
import { makeSanAndPlay, parseSan } from "chessops/san";
import { chess960Start, STANDARD } from "./chess";
import { material, pieceDeeds, story } from "./pieces";
import { decodeReplay, encodeReplay, lichessUrl } from "./replay";

const line = (moves: string, start = STANDARD) => ({ start, moves: moves.split(" ") });

test("pieces remember what they've done, through castling, en passant and promotion", () => {
  const { alive, fallen } = pieceDeeds(line("e2e4 a7a6 e4e5 d7d5 e5d6 a6a5 d6c7 a5a4 c7d8q"));
  const queen = alive.get("d8")!;
  assert.deepEqual([queen.home, queen.role, queen.promoted, queen.moves, queen.checks], ["e2", "queen", true, 5, 1]);
  assert.deepEqual(queen.kills.map(({ role }) => role), ["pawn", "pawn", "queen"]);
  assert.equal(fallen.length, 3);
  assert.ok(story(queen).some((text) => text.includes("the queen")));

  const castled = pieceDeeds(line("e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1")).alive;
  assert.deepEqual([castled.get("g1")!.role, castled.get("f1")!.home, castled.size], ["king", "h1", 32]);
});

test("taken pieces are listed for whoever took them, with the points lead", () => {
  assert.deepEqual(material(line("e2e4 d7d5 e4d5 d8d5 b1c3 d5e5 g1e2 e5e2 f1e2")), {
    white: { taken: ["queen", "pawn"], lead: 6 },
    black: { taken: ["knight", "pawn"], lead: 0 },
  });
  // Promoting counts towards the lead too: a queen, two pawns, and a pawn turned into a queen.
  assert.equal(material(line("e2e4 a7a6 e4e5 d7d5 e5d6 a6a5 d6c7 a5a4 c7d8q")).white.lead, 19);
});

test("every piece in a normal set has its own name", () => {
  const names = [...pieceDeeds({ start: STANDARD, moves: [] }).alive.values()].map(({ name }) => name);
  assert.equal(new Set(names).size, 32);
});

test("a killcam link carries the whole game, and broken links are refused", () => {
  const replay = {
    line: line("f2f3 e7e5 g2g4 d8h4"),
    bots: { white: { bot: 12345, goo: "om", hat: "duck" }, black: { bot: 2 ** 31 - 1, goo: null, hat: null } },
    winner: "black",
    view: "black",
  } as const;
  assert.deepEqual(decodeReplay(encodeReplay(replay)), replay);
  const promotion = { ...replay, line: line("e2e4 a7a6 e4e5 d7d5 e5d6 a6a5 d6c7 a5a4 c7d8n", STANDARD) };
  assert.deepEqual(decodeReplay(encodeReplay(promotion))!.line, promotion.line);
  const scrambled = { ...replay, line: line("a2a3", chess960Start(0)) };
  assert.deepEqual(decodeReplay(encodeReplay(scrambled))!.line, scrambled.line);
  for (const broken of ["", "m=", "m=AAAA", "m=MU&f=nonsense"]) assert.equal(decodeReplay(broken), null, broken);
});

test("Lichess can read the whole game back out of the link", () => {
  // The same steps as Lichess: UserAnalysis.scala, then pgnImport.ts.
  const read = (url: string) => {
    const path = url.slice(url.indexOf("pgn/") + 4, url.indexOf("?"));
    const game = parsePgn(decodeURIComponent(path).replaceAll("_", " ").replaceAll("+", " ").trim())[0];
    const pos = startingPosition(game.headers).unwrap();
    return { start: makeFen(pos.toSetup()), moves: [...game.moves.mainline()].map(({ san }) => makeSanAndPlay(pos, parseSan(pos, san)!)) };
  };
  const mate = read(lichessUrl(line("f2f3 e7e5 g2g4 d8h4"), "black"));
  assert.deepEqual(mate, { start: STANDARD.fen, moves: ["f3", "e5", "g4", "Qh4#"] });
  assert.deepEqual(read(lichessUrl(line("e2e4 a7a6 e4e5 d7d5 e5d6 a6a5 d6c7 a5a4 c7d8q"), "white")).moves.at(-1), "cxd8=Q+");
  for (const number of [0, 518, 959]) {
    const start = chess960Start(number);
    assert.deepEqual(read(lichessUrl(line("a2a3 h7h6", start), "white")), { start: start.fen, moves: ["a3", "h6"] });
  }
});
