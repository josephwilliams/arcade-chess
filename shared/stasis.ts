import type { Chess } from "chessops/chess";
import { completes } from "../server/feats";
import { startPosition, tryPlay } from "./chess";

/** A story puzzle: the enemy is frozen, and White plays several moves in a row. */
export interface Puzzle {
  fen: string;
  moves: number;
  /** The pattern to complete, by badge id. */
  feat: string;
}

export type Step = "ok" | "solved" | "illegal" | "check" | "out";

/** Plays one move on `pos`. Checking the king wakes everyone up, so that's only allowed if it finishes the job. */
export function stasisMove(puzzle: Puzzle, pos: Chess, uci: string, number: number): Step {
  const before = pos.clone();
  if (!tryPlay(pos, uci)) return "illegal";
  if (completes(puzzle.feat, before, uci)) return "solved";
  if (pos.isCheck()) return "check";
  pos.turn = "white";
  pos.epSquare = undefined;
  return number >= puzzle.moves ? "out" : "ok";
}

export function solves(puzzle: Puzzle, moves: string[]): boolean {
  const pos = startPosition({ fen: puzzle.fen, chess960: false });
  return moves.some((uci, i) => {
    const step = stasisMove(puzzle, pos, uci, i + 1);
    return step === "solved" && i === moves.length - 1;
  }) && moves.length <= puzzle.moves;
}
