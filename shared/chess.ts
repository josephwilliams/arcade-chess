import { Chess, castlingSide, normalizeMove } from "chessops/chess";
import { INITIAL_FEN, makeFen, parseFen } from "chessops/fen";
import type { Move } from "chessops/types";
import { kingCastlesTo, makeUci, parseUci } from "chessops/util";

/** Where a game begins. White always moves first. */
export interface Start {
  fen: string;
  /** Castling is written king-takes-rook, because the king may already stand on its castled square. */
  chess960: boolean;
}

/** A game so far. */
export interface Line {
  start: Start;
  moves: string[];
}

export const STANDARD: Start = { fen: INITIAL_FEN, chess960: false };

/** One of the 960 starting positions, by its usual number. 518 is the normal one. */
export function chess960Start(number: number): Start {
  const pieces: string[] = Array(8).fill("");
  const empty = () => pieces.flatMap((piece, file) => (piece ? [] : [file]));
  let rest = number;
  const take = (choices: number) => {
    const choice = rest % choices;
    rest = Math.floor(rest / choices);
    return choice;
  };
  pieces[take(4) * 2 + 1] = "b";
  pieces[take(4) * 2] = "b";
  pieces[empty()[take(6)]] = "q";
  const [first, second] = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]][rest];
  const free = empty();
  pieces[free[first]] = pieces[free[second]] = "n";
  empty().forEach((file, i) => (pieces[file] = "rkr"[i]));
  const rank = pieces.join("");
  return { fen: `${rank}/pppppppp/8/8/8/8/PPPPPPPP/${rank.toUpperCase()} w KQkq - 0 1`, chess960: true };
}

const starts = new Map<string, Chess>();
export function startPosition({ fen }: Start): Chess {
  let pos = starts.get(fen);
  if (!pos) {
    pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
    if (starts.size < 100) starts.set(fen, pos);
  }
  return pos.clone();
}

/** UCI the way Stockfish expects it: castling is e1g1 normally, and e1h1 in Chess960. */
export function standardUci(pos: Chess, move: Move, chess960 = false): string {
  const side = castlingSide(pos, move);
  if (!side || !("from" in move)) return makeUci(move);
  return makeUci(chess960 ? normalizeMove(pos, move) : { from: move.from, to: kingCastlesTo(pos.turn, side) });
}

/** Plays `uci` on `pos` if legal and returns its standard form. */
export function tryPlay(pos: Chess, uci: string, chess960 = false): string | null {
  const move = parseUci(uci);
  if (!move || !("from" in move) || !pos.isLegal(move)) return null;
  const standard = standardUci(pos, move, chess960);
  pos.play(move);
  return standard;
}

export function positionAfter(moves: string[], start = STANDARD): Chess {
  const pos = startPosition(start);
  for (const uci of moves) tryPlay(pos, uci);
  return pos;
}

/** How many of the latest moves in a row were captures. */
export function captureChain(moves: string[], start = STANDARD): number {
  const pos = startPosition(start);
  let chain = 0;
  for (const uci of moves) {
    const pieces = pos.board.occupied.size();
    tryPlay(pos, uci);
    chain = pos.board.occupied.size() < pieces ? chain + 1 : 0;
  }
  return chain;
}

/** Position identity without move counters, for repetition and caching. */
export const positionKey = (pos: Chess): string => makeFen(pos.toSetup(), { epd: true });
