import { bishopAttacks, kingAttacks, knightAttacks, pawnAttacks, rookAttacks } from "chessops/attacks";
import type { Board } from "chessops/board";
import type { Chess } from "chessops/chess";
import { SquareSet } from "chessops/squareSet";
import type { Color, Role, Square } from "chessops/types";
import { makeSquare, opposite, parseUci } from "chessops/util";
import { positionAfter, type Line } from "./chess";
import { SACRIFICE_MIN } from "./tuning";

const VALUE: Record<Role, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 100 };

function attackers(board: Board, square: Square, color: Color, occupied: SquareSet): SquareSet {
  return pawnAttacks(opposite(color), square).intersect(board.pawn)
    .union(knightAttacks(square).intersect(board.knight))
    .union(bishopAttacks(square, occupied).intersect(board.bishopsAndQueens()))
    .union(rookAttacks(square, occupied).intersect(board.rooksAndQueens()))
    .union(kingAttacks(square).intersect(board.king))
    .intersect(board[color])
    .intersect(occupied);
}

function cheapest(board: Board, squares: SquareSet): Square | undefined {
  let best: Square | undefined;
  for (const square of squares) if (best === undefined || VALUE[board.getRole(square)!] < VALUE[board.getRole(best)!]) best = square;
  return best;
}

/**
 * What `taker` wins by taking on `square` with one of `first`, then trading there for as long as it pays.
 * Only the first capture is checked for pins. A king never takes into a defended square.
 */
function exchange(board: Board, square: Square, taker: Color, first: SquareSet): number {
  let from = cheapest(board, first);
  if (from === undefined) return 0;
  const gains = [VALUE[board.getRole(square)!]];
  let standing = VALUE[board.getRole(from)!];
  let occupied = board.occupied.without(from);
  for (let side = opposite(taker); ; side = opposite(side)) {
    from = cheapest(board, attackers(board, square, side, occupied));
    if (from === undefined) break;
    gains.push(standing - gains.at(-1)!);
    standing = VALUE[board.getRole(from)!];
    occupied = occupied.without(from);
  }
  // Either side can stop trading whenever carrying on would lose.
  for (let i = gains.length - 1; i > 0; i--) gains[i - 1] = -Math.max(-gains[i - 1], gains[i]);
  return Math.max(0, gains[0]);
}

/** What the other side could win by taking the piece on `square` and trading there, if it were their move. */
function lossAt(pos: Chess, square: Square): number {
  const owner = pos.board.get(square)!.color;
  const theirs = pos.clone();
  theirs.turn = opposite(owner);
  theirs.epSquare = undefined;
  let first = SquareSet.empty();
  for (const [from, to] of theirs.allDests()) if (to.has(square)) first = first.with(from);
  return exchange(pos.board, square, opposite(owner), first);
}

/** The least the piece on `from` can lose, staying put or going anywhere it can: more than 0 when it's trapped. */
function doomed(pos: Chess, from: Square): number {
  let least = lossAt(pos, from);
  if (pos.board.getRole(from) === "pawn") return least;
  for (const to of pos.dests(from)) {
    if (least === 0) break;
    const victim = pos.board.get(to);
    const next = pos.clone();
    next.play({ from, to });
    least = Math.min(least, lossAt(next, to) - (victim ? VALUE[victim.role] : 0));
  }
  return Math.max(0, least);
}

/** Material put up for the taking: how big, 2 to 5 with 5 for the queen, and where it stands. */
export interface Offer {
  size: number;
  square: string;
}

/**
 * What the last move put up for the taking, from the rules alone. Whether it was sound is the engine's call.
 * It counts what the other side can now win by trading off the piece that moved, less anything it just captured,
 * or a queen left behind for the taking. Neither counts what was already lost before the move.
 */
export function sacrificeOf({ start, moves }: Line): Offer | null {
  return sacrificeBetween(positionAfter(moves.slice(0, -1), start), positionAfter(moves, start), moves.at(-1)!);
}

/** `sacrificeOf` for a move `uci` from `before` to `after`, for whoever already has both positions. */
export function sacrificeBetween(before: Chess, after: Chess, uci: string): Offer | null {
  const move = parseUci(uci);
  if (!move || !("from" in move)) return null;
  const mover = before.turn;
  const victim = before.board.get(move.to);
  const taken = victim && victim.color !== mover ? VALUE[victim.role] : 0;
  // The piece that moved, or a queen left behind for the taking. Anything else left loose is usually noise.
  const queens = [...after.board.pieces(mover, "queen")].filter((square) => square !== move.to);
  let given = 0;
  let best = { queen: false, square: move.to };
  for (const square of [move.to, ...queens]) {
    const moved = square === move.to;
    // A pawn promoted onto a square where it's taken only gave up the pawn.
    const promoted = moved && move.promotion ? VALUE[move.promotion] - 1 : 0;
    // Grabbing something on the way out isn't a sacrifice if the piece was lost anyway.
    const lostAnyway = moved ? doomed(before, move.from) : lossAt(before, square);
    const net = lossAt(after, square) - promoted - (moved ? taken : 0) - lostAnyway;
    if (net > given) {
      given = net;
      best = { queen: after.board.getRole(square) === "queen" && !promoted, square };
    }
  }
  if (given < SACRIFICE_MIN) return null;
  return { size: best.queen && given >= 3 ? 5 : given >= 5 ? 4 : given >= 3 ? 3 : 2, square: makeSquare(best.square) };
}

/** Where the last move captured, if it did. */
export function tookOn({ start, moves }: Line): string | null {
  return tookBetween(positionAfter(moves.slice(0, -1), start), positionAfter(moves, start), moves.at(-1)!);
}

/** `tookOn` for a move `uci` from `before` to `after`. */
export const tookBetween = (before: Chess, after: Chess, uci: string): string | null =>
  after.board.occupied.size() < before.board.occupied.size() ? uci.slice(2, 4) : null;
