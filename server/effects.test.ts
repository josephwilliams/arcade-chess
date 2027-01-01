import assert from "node:assert/strict";
import { test } from "node:test";
import type { Color, Fx } from "../shared/protocol";
import { balanceOf, initialFxState, nextFx, type FxState } from "../shared/effects";
import type { Offer } from "../shared/sacrifice";
import type { Eval } from "../shared/uci";
import { FINISH_FROM_PLY, PUZZLE } from "../shared/tuning";

const mateFor = (side: Color): Eval => ({ score: side === "white" ? 20 : -20, mate: side });

/** Feeds White-POV evals for plies 1, 2, 3… and returns the effects. `null` is a missed search. */
function run(...scores: (number | Color | Eval | null)[]): Fx[] {
  return runFrom(0, ...scores);
}

/** The same, starting after `skip` quiet plies. */
function runFrom(skip: number, ...scores: (number | Color | Eval | null)[]): Fx[] {
  return runWith({}, skip, scores);
}

/** What the rules saw at some plies, counted after the skipped ones: material put up for the taking, and captures. */
type Board = Record<number, { offer?: Offer; took?: string }>;

/** The same, with what the rules saw at some plies. */
function runWith(board: Board, skip: number, scores: (number | Color | Eval | null)[]): Fx[] {
  const evals = [...Array(skip + 1).fill(0), ...scores].map((s) =>
    s === null ? null : typeof s === "number" ? { score: s, mate: null } : typeof s === "string" ? mateFor(s as Color) : s,
  );
  let state: FxState = initialFxState;
  return evals.slice(1).map((_, i) => {
    const ply = i + 1;
    const step = nextFx(state, {
      ply,
      mover: ply % 2 ? "white" : "black",
      checkmate: false,
      now: evals[ply],
      previous: evals[ply - 1],
      beforePrevious: evals[ply - 2] ?? null,
      offer: board[ply - skip]?.offer ?? null,
      took: board[ply - skip]?.took ?? null,
    });
    state = step.state;
    return step.fx;
  }).slice(skip);
}
const names = (fx: Fx[]) => fx.map(({ effect, side }) => (effect ? `${effect}:${side}` : null));

test("quiet moves have no effect", () => {
  assert.deepEqual(names(run(0.2, 0.1, 0.4, -0.3)), [null, null, null, null]);
});

test("a blunder cracks, the punishment pays out by size", () => {
  assert.deepEqual(names(run(0, 4, 4)), [null, "crack:white", "pulse:white"]);
  assert.deepEqual(names(run(0, 7, 7)), [null, "crack:white", "explosion:white"]);
  assert.deepEqual(names(run(-8, -8)), ["crack:black", "explosion:black"]);
});

test("it only pays out once", () => {
  assert.deepEqual(names(run(0, 7, 7, 7, 7)).slice(3), [null, null]);
});

test("a missed punishment gives the attacker nothing, and the blunderer escapes", () => {
  assert.deepEqual(names(run(0, 7, 0)), [null, "crack:white", "escaped:black"]);
  assert.deepEqual(names(run(0, 4, 1.5)), [null, "crack:white", "escaped:black"]);
});

test("giving back more than the blunder is a fresh blunder, not an escape", () => {
  assert.deepEqual(names(run(0, 7, -4)), [null, "crack:white", "crack:black"]);
});

test("a side that is still lost doesn't escape", () => {
  // Black was already lost when it blundered, and still is after White's slip.
  assert.deepEqual(names(run(8, 14, 9)), [null, "crack:white", null]);
});

test("a blunder only one or two replies cash in is a puzzle", () => {
  const blunder = (runnersUp?: number[]) => run(0, { score: 7, mate: null, runnersUp })[1];
  assert.deepEqual([blunder([1, 0.5]).effect, blunder([1, 0.5]).intensity], ["crack", PUZZLE]);
  assert.equal(blunder([6, 0.5]).intensity, PUZZLE);
  assert.equal(blunder([6, 5]).intensity, 1);
  assert.equal(blunder().intensity, 1);
  // The player is told how many moves win.
  assert.deepEqual([blunder([1, 0.5]).winners, blunder([6, 0.5]).winners, blunder([6, 5]).winners], [1, 2, undefined]);
});

test("before move 20, a forced mate is a puzzle, not FINISH THEM", () => {
  const [, early] = run(0, { score: 20, mate: "white", runnersUp: [1, 0.5] });
  assert.deepEqual([early.effect, early.side, early.intensity], ["crack", "white", PUZZLE]);
});

test("a strong move the search had missed pays out without a crack", () => {
  assert.deepEqual(names(run(0, 0, 6)), [null, null, "explosion:white"]);
});

test("10+ is brutality only for a side that was already winning", () => {
  const [, , already] = run(4, 16, 16);
  assert.deepEqual([already.effect, already.side], ["brutality", "white"]);
  const [, , even] = run(0, 12, 12);
  assert.deepEqual([even.effect, even.intensity], ["explosion", 5]);
});

test("a side that is still losing badly gets nothing", () => {
  // White slips from +18 to +9, then Black from -18 to -9: neither opponent is back in the game.
  assert.deepEqual(names(run(0, 18, 18, 18, 9, 9)).slice(3), [null, null, null]);
  assert.deepEqual(names(run(0, -18, -18, -18, -18, -9, -9)).slice(4), [null, null, null]);
});

test("glow uses separate enter and exit thresholds", () => {
  assert.deepEqual(run(1.4, 1.5, 1.1, 0.9, 3, 2.6, 2.4).map((fx) => fx.level), [0, 1, 1, 0, 2, 2, 1]);
  assert.equal(run(-1.6)[0].advantage, "black");
});

test("FINISH THEM fires once, and again only after the win was lost", () => {
  const fx = names(runFrom(FINISH_FROM_PLY, "white", 15, "white", 1, "white"));
  assert.equal(fx.filter((name) => name === "finish_him:white").length, 2);
  assert.equal(fx[0], "finish_him:white");
  assert.equal(fx[4], "finish_him:white");
});

test("a missed search sends nothing and keeps the glow", () => {
  const fx = run(2, null, 2);
  assert.deepEqual([fx[1].effect, fx[1].advantage, fx[1].level], [null, "white", 1]);
  assert.equal(fx[2].effect, null);
});

const QUEEN = { size: 5, square: "h7" };

test("a sacrifice shows once it's taken, for whoever made it, and not before", () => {
  const fx = runWith({ 3: { offer: QUEEN }, 4: { took: "h7" } }, 0, [0.3, 0.2, 0.5, 0.4]);
  assert.deepEqual(names(fx), [null, null, null, "sacrifice:white"]);
  assert.equal(fx[3].intensity, 5);
});

test("a sacrifice turned down, or taken a move late, shows nothing", () => {
  assert.deepEqual(names(runWith({ 3: { offer: QUEEN }, 4: { took: "e4" } }, 0, [0.3, 0.2, 0.5, 0.4])), [null, null, null, null]);
  assert.deepEqual(names(runWith({ 3: { offer: QUEEN }, 5: { took: "h7" } }, 0, [0.3, 0.2, 0.5, 0.4, 0.5])), [null, null, null, null, null]);
});

test("a sacrifice the engine hates is just a blunder", () => {
  assert.deepEqual(names(runWith({ 3: { offer: QUEEN }, 4: { took: "h7" } }, 0, [0.3, 0.2, -6, -6])), [null, null, "crack:black", "explosion:black"]);
});

test("a sacrifice taken when it shouldn't have been is still a sacrifice, and can still be let off the hook", () => {
  assert.deepEqual(names(runWith({ 3: { offer: QUEEN }, 4: { took: "h7" } }, 0, [0.3, 0.2, 0.5, 5, 0.4])), [null, null, null, "sacrifice:white", "escaped:black"]);
  assert.deepEqual(names(runWith({ 3: { offer: QUEEN }, 4: { took: "h7" } }, 0, [0.3, 0.2, 0.5, 5, 9])), [null, null, null, "sacrifice:white", "explosion:white"]);
});

test("a sacrifice that forces mate: FINISH THEM when it's played, the sacrifice when it's taken", () => {
  assert.deepEqual(names(runWith({ 1: { offer: QUEEN }, 2: { took: "h7" } }, FINISH_FROM_PLY, ["white", "white", "white"])), ["finish_him:white", "sacrifice:white", null]);
});

test("nothing is a sacrifice for a side already lost", () => {
  assert.equal(names(runWith({ 3: { offer: QUEEN }, 4: { took: "h7" } }, 0, [-8, -8, -8, -8]))[3], null);
});

test("checkmate is FATALITY even without an eval", () => {
  const { fx } = nextFx(initialFxState, {
    ply: 7, mover: "white", checkmate: true, now: null, previous: null, beforePrevious: null, offer: null, took: null,
  });
  assert.deepEqual([fx.effect, fx.side, fx.level], ["fatality", "white", 2]);
});

test("the balance reads from even to crushing, for either side", () => {
  const read = (score: number, mate: Color | null = null) => { const { ahead, lead } = balanceOf({ score, mate }); return `${ahead} ${lead}`; };
  assert.deepEqual([0.2, 0.9, -2, 4, -9].map((score) => read(score)), ["white even", "white slight", "black clear", "white winning", "black crushing"]);
  assert.equal(read(-20, "black"), "black mate");
});
