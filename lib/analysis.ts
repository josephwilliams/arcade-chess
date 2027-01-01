import type { Chess } from "chessops/chess";
import type { Line } from "@/shared/chess";
import type { Color } from "@/shared/protocol";
import { searchCommands, turnOf, type Search } from "@/shared/uci";

/** From White's point of view. */
export interface Score {
  pawns: number;
  /** Moves until a forced checkmate, if there is one. */
  mate: number | null;
}

export interface Variation {
  score: Score;
  moves: string[];
}

/** What Stockfish thinks so far, best move first. */
export interface Report {
  depth: number;
  lines: Variation[];
}

export const LINES_SHOWN = 3;
const HASH_MB = 32;
/** Counts as certain to win. */
const WON = 100;

/** One line of Stockfish's output, or null if it isn't a finished verdict on a move. */
export function parseInfo(text: string, turn: Color): (Variation & { depth: number; rank: number }) | null {
  const match = /^info depth (\d+) .*?\bmultipv (\d+) score (cp|mate) (-?\d+) nodes .*? pv (.+)$/.exec(text);
  if (!match) return null;
  const value = Number(match[4]) * (turn === "white" ? 1 : -1);
  const score = match[3] === "mate" ? { pawns: Math.sign(value) * WON, mate: Math.abs(value) } : { pawns: value / 100, mate: null };
  return { depth: Number(match[1]), rank: Number(match[2]), score, moves: match[5].split(" ") };
}

/** For a position with no moves left, which Stockfish has nothing to say about. */
export const finalScore = (pos: Chess): Score => ({ pawns: !pos.isCheckmate() ? 0 : pos.turn === "white" ? -WON : WON, mate: null });

export function scoreText({ pawns, mate }: Score): string {
  const size = mate === null ? Math.abs(pawns).toFixed(1) : `M${mate}`;
  return size === "0.0" ? size : (pawns > 0 ? "+" : "-") + size;
}

/** From -1, Black is winning, to 1, White is. Lichess's formula, from real games. */
export const winningChance = ({ pawns }: Score) => 2 / (1 + Math.exp(-0.368208 * pawns)) - 1;

/** What a move gets marked, worst first, by how much of its side's winning chance it gave away: Lichess's bars. */
export const MARKS = [
  { mark: "??", lost: 0.3, name: "Blunder" },
  { mark: "?", lost: 0.2, name: "Mistake" },
  { mark: "?!", lost: 0.1, name: "Not the best" },
] as const;
export type Mark = (typeof MARKS)[number];

/** A slip when the game is long won or lost isn't one, because the winning chance barely moves. */
export function markOf(before: Score, after: Score, mover: Color): Mark | null {
  const gained = winningChance(after) - winningChance(before);
  const lost = mover === "white" ? -gained : gained;
  return MARKS.find((mark) => lost >= mark.lost) ?? null;
}

/** Evaluations count up to this many pawns either way, as lichess does, so a lost position can't lose much more. */
const EVAL_CAP = 10;
/** Too few moves say nothing about how someone plays. */
export const PLAYED_LIKE_MOVES = 10;

/**
 * Roughly the rating of someone who plays like this side did: its average loss per move in centipawns, mapped the way
 * club ratings tend to fall (about 2400 at 25, 1600 at 65, 1100 at 100). Null until every position has a score.
 */
export function playedLike(scores: readonly (Score | undefined)[], plies: number, mover: Color): number | null {
  const capped = (score: Score) => Math.max(-EVAL_CAP, Math.min(EVAL_CAP, score.pawns)) * (mover === "white" ? 1 : -1);
  let lost = 0;
  let moves = 0;
  for (let ply = mover === "white" ? 1 : 2; ply <= plies; ply += 2) {
    const [before, after] = [scores[ply - 1], scores[ply]];
    if (!before || !after) return null;
    lost += Math.max(0, capped(before) - capped(after)) * 100;
    moves++;
  }
  if (moves < PLAYED_LIKE_MOVES) return null;
  return Math.round((3100 * Math.exp(-0.01 * (lost / moves))) / 10) * 10;
}

export const isBlunder = (before: Score, after: Score, mover: Color) => markOf(before, after, mover)?.mark === "??";

interface Job {
  line: Line;
  search: Search;
  /** How many lines to wait for before reporting. */
  lines: number;
  onReport(report: Report): void;
  onDone?(): void;
}

/**
 * Stockfish in its own worker, for games that are over. A new search cuts the last one short.
 * Never use it while people are still playing.
 */
export class AnalysisEngine {
  private worker = new Worker("/engine/stockfish-19-lite-single.js");
  private current: Job | null = null;
  private next: Job | null = null;
  /** It's been told to stop, but hasn't said it has yet. */
  private stopping = false;

  constructor() {
    this.worker.postMessage(`setoption name Hash value ${HASH_MB}`);
    let lines: Variation[] = [];
    this.worker.onmessage = ({ data }: MessageEvent<string>) => {
      const job = this.current;
      if (!job) return;
      if (data.startsWith("bestmove ")) {
        lines = [];
        this.current = null;
        if (!this.stopping) job.onDone?.();
        this.stopping = false;
        this.begin();
      } else if (!this.stopping) {
        const info = parseInfo(data, turnOf(job.line));
        if (!info) return;
        lines[info.rank - 1] = { score: info.score, moves: info.moves };
        if (info.rank === job.lines) job.onReport({ depth: info.depth, lines: [...lines] });
      }
    };
  }

  search(job: Job) {
    this.next = job;
    if (this.current) this.halt();
    else this.begin();
  }

  stop() {
    this.next = null;
    if (this.current) this.halt();
  }

  close = () => this.worker.terminate();

  private halt() {
    if (!this.stopping) this.worker.postMessage("stop");
    this.stopping = true;
  }

  private begin() {
    if (this.current || !this.next) return;
    this.current = this.next;
    this.next = null;
    for (const command of searchCommands(this.current.line, this.current.search)) this.worker.postMessage(command);
  }
}
