import assert from "node:assert/strict";
import { test } from "node:test";
import { Chess } from "chessops/chess";
import { parseSan } from "chessops/san";
import { standardUci, startPosition } from "../shared/chess";
import { END_FEATS, FeatTracker, FEATS, MOVE_FEATS } from "./feats";
import { openingNames } from "./openings";

/** Feats earned by the last move of a line. */
function lastMove(line: string): string[] {
  const pos = Chess.default();
  const tracker = new FeatTracker();
  let names: string[] = [];
  for (const san of line.split(" ")) {
    const move = parseSan(pos, san);
    assert.ok(move, `${san} is illegal in ${line}`);
    names = tracker.move(standardUci(pos, move)).map(({ name }) => name);
    pos.play(move);
  }
  return names;
}

const CASES: [string, string][] = [
  ["Bongcloud", "e4 e5 Ke2"],
  ["Copycat", "e4 e5 Nf3 Nf6 Nc3 Nc6 d3 d6"],
  ["Never mind", "Nf3 e5 Ng1"],
  ["Center stage", "e4 a6 d4"],
  ["Pawn cube", "e4 e5 f4 a6 fxe5 d5 c4 h6 cxd5 c6 d4"],
  ["Pawn wall", "c4 a6 d4 h6 e4 b6 f4"],
  ["Fool's mate", "f3 e5 g4 Qh4#"],
  ["Scholar's mate", "e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#"],
  ["Smothered mate", "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Qe2 Ngf6 Nd6#"],
  ["Légal's mate", "e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#"],
  ["Holy hell", "e4 a6 e5 d5 exd6"],
  ["Castle check", "f4 e5 fxe5 f6 exf6 Kf7 Nh3 Kxf6 e4 a6 Be2 h6 O-O+"],
  ["Short castle", "e4 e5 Nf3 Nc6 Bc4 Bc5 O-O"],
  ["Speed castle", "e4 e5 Nf3 Nc6 Bc4 Bc5 O-O"],
  ["Fianchetto", "g3 a6 Bg2"],
  ["Queen trade", "e4 e5 d4 exd4 Qxd4 Qf6 Qxf6 Nxf6"],
  ["First blood", "e4 d5 exd5"],
  ["Royal fork", "Nc3 e5 Nb5 Qf6 a3 Qe6 Nxc7+"],
  ["Opera mate", "e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#"],
  ["Family fork", "Nc3 e5 Nb5 Qf6 a3 Qe6 Nxc7+"],
  ["Discovered check", "e4 e5 Nf3 Nf6 Nxe5 Nxe4 Qe2 Nf6 Nc6+"],
  ["Double check", "d4 e5 dxe5 d6 exd6 a6 Nc3 h6 Ne4 g6 Qd3 b6 Qe3 a5 Nf6+"],
];

test("feats fire on the moves that earn them", () => {
  for (const [name, line] of CASES) assert.ok(lastMove(line).includes(name), `${name}: got ${lastMove(line).join(", ") || "nothing"}`);
});

test("each feat counts once per game, and rewinding keeps it that way", () => {
  const tracker = new FeatTracker();
  const names = (uci: string) => tracker.move(uci).map(({ name }) => name);
  ["e2e4", "d7d5"].forEach(names);
  assert.ok(names("e4d5").includes("First blood"));
  tracker.rewind(2);
  assert.ok(!names("e4d5").includes("First blood"));
});

test("there are over 200 collectibles, with unique ids", () => {
  assert.equal(new Set(FEATS.map(({ id }) => id)).size, FEATS.length);
  const families = new Set(openingNames().map((name) => name.split(":")[0]));
  console.log(`# ${MOVE_FEATS.length} move feats, ${END_FEATS.length} end feats, ${families.size} openings, ${openingNames().length} variations`);
  assert.ok(FEATS.length + families.size > 200);
});

test("castling on move two in Chess960 isn't the Bongcloud", () => {
  // King on b1 beside the a1 rook: once the d1 knight is out, White can castle long on move two.
  const start = { fen: "rk1nbbqr/pppppppp/8/8/8/8/PPPPPPPP/RK1NBBQR w HAha - 0 1", chess960: true };
  const pos = startPosition(start);
  const tracker = new FeatTracker(start);
  let names: string[] = [];
  for (const san of ["Ne3", "Ne6", "O-O-O"]) {
    const move = parseSan(pos, san);
    assert.ok(move, `${san} is illegal`);
    names = tracker.move(standardUci(pos, move, true)).map(({ name }) => name);
    pos.play(move);
  }
  assert.ok(names.includes("Long castle"), names.join(", "));
  assert.ok(!names.includes("Bongcloud"), names.join(", "));
  // A plain king step on move two still is.
  const walk = startPosition(start);
  const walker = new FeatTracker(start);
  for (const san of ["d4", "d5"]) walker.move(standardUci(walk, parseSan(walk, san)!, true)), walk.play(parseSan(walk, san)!);
  const kc1 = parseSan(walk, "Kc1")!;
  assert.ok(walker.move(standardUci(walk, kc1, true)).some(({ name }) => name === "Bongcloud"));
});

