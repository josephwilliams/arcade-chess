import type { Color } from "./protocol";
import type { Line } from "./chess";
import { EVAL_CAP, EVAL_MAX_MS, EVAL_NODES, MIN_SWING, PUZZLE_MOVES, PUZZLE_NODES, STILL_LOST } from "./tuning";

/** From White's point of view, in pawns, clamped to ±EVAL_CAP. */
export interface Eval {
  score: number;
  mate: Color | null;
  /** The scores after the next best moves, when the search looked at more than one. */
  runnersUp?: number[];
  /** The reply the search expected. Stays on the server, like every eval. */
  bestMove?: string;
}

export interface SearchResult {
  eval: Eval | null;
  bestMove: string;
}

/** What to ask Stockfish. */
export interface Search {
  options: string[];
  go: string;
}

const SCORE = / score (cp|mate) (-?\d+)(?! (?:lower|upper)bound)\b/;

export function parseScore(line: string, turn: Color): Eval | null {
  const match = SCORE.exec(line);
  if (!match) return null;
  const value = Number(match[2]) * (turn === "white" ? 1 : -1);
  if (match[1] === "mate") {
    const side = value > 0 ? "white" : "black";
    return { score: side === "white" ? EVAL_CAP : -EVAL_CAP, mate: side };
  }
  return { score: Math.max(-EVAL_CAP, Math.min(EVAL_CAP, value / 100)), mate: null };
}

/** Keeps the latest score of each line Stockfish reports. */
export function scoreReader(turn: Color) {
  const lines: Eval[] = [];
  return {
    read(output: string) {
      const score = parseScore(output, turn);
      if (score) lines[Number(/ multipv (\d+)/.exec(output)?.[1] ?? 1) - 1] = score;
    },
    result(): Eval | null {
      const [best, ...rest] = lines;
      return best && rest.length ? { ...best, runnersUp: rest.filter(Boolean).map(({ score }) => score) } : (best ?? null);
    },
  };
}

/** Every starting position has White to move. */
export const turnOf = ({ moves }: Line): Color => (moves.length % 2 === 0 ? "white" : "black");

export function searchCommands({ start, moves }: Line, { options, go }: Search): string[] {
  return [
    ...[...options, `UCI_Chess960 value ${start.chess960}`].map((option) => `setoption name ${option}`),
    `position fen ${start.fen}${moves.length ? ` moves ${moves.join(" ")}` : ""}`,
    go,
  ];
}

export const EVAL_SEARCH: Search = { options: ["MultiPV value 1"], go: `go nodes ${EVAL_NODES} movetime ${EVAL_MAX_MS}` };
/** Also scores the next best replies, to tell a puzzle from a plain blunder. */
export const PUZZLE_SEARCH: Search = { options: [`MultiPV value ${PUZZLE_MOVES + 1}`], go: `go nodes ${PUZZLE_NODES} movetime ${EVAL_MAX_MS}` };
/** The side that just moved may have blundered, so it's worth a PUZZLE_SEARCH: the same test the effects use. */
export function mayBeBlunder(line: Line, now: Eval, previous: Eval | null | undefined) {
  if (!previous) return false;
  const sign = turnOf(line) === "white" ? -1 : 1;
  const lead = sign * now.score;
  return lead < STILL_LOST && sign * previous.score - lead >= MIN_SWING;
}
/** For an engine that also plays as a bot: undoes the bot's handicap first. */
export const FULL_STRENGTH = ["UCI_LimitStrength value false", "Skill Level value 20"];

export interface Strength extends Search {
  /** Share of moves picked at random, for opponents weaker than Stockfish can be made. */
  random: number;
}

/** Roughly this rating. Stockfish's own scale starts at 1320, so below that it's a best guess. */
export function strengthFor(rating: number): Strength {
  if (rating >= 1_320) return { options: ["MultiPV value 1", "UCI_LimitStrength value true", `UCI_Elo value ${rating}`], go: "go nodes 20000", random: 0 };
  return { options: ["MultiPV value 1", "UCI_LimitStrength value false", "Skill Level value 0"], go: "go nodes 200", random: Math.max(0, (1_000 - rating) / 1_300) };
}
