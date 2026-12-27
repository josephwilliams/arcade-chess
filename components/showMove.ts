import { pawnAttacks } from "chessops/attacks";
import { castlingSide } from "chessops/chess";
import { makeSquare, parseUci, squareFile, squareRank } from "chessops/util";
import type { Critter, Nod, Quiet } from "@/lib/phrases";
import { playCombo, playSound } from "@/lib/sound";
import { captureChain, positionAfter, type Line } from "@/shared/chess";
import type { EffectsHandle } from "./Effects";

/** Sound and sparks for the last move. As on Lichess, check beats capture beats move. */
export function showMove({ start, moves }: Line, effects: EffectsHandle | null) {
  const last = moves.at(-1)!;
  const before = positionAfter(moves.slice(0, -1), start);
  const after = positionAfter(moves, start);
  const chain = captureChain(moves, start);
  const king = after.isCheck() ? makeSquare(after.board.kingOf(after.turn)!) : null;
  if (chain >= 2) playCombo(chain);
  else playSound(king ? "check" : chain ? "capture" : "move");
  effects?.move(last.slice(0, 2), last.slice(2, 4), before.turn, chain > 0, king, chain);
}

/** What kind of move the last one was, from the rules alone. */
export function quietKind({ start, moves }: Line): Quiet {
  const before = positionAfter(moves.slice(0, -1), start);
  const after = positionAfter(moves, start);
  const move = parseUci(moves.at(-1)!)!;
  if (after.isCheck()) return "check";
  if (castlingSide(before, move)) return "castle";
  if ("promotion" in move && move.promotion) return "promotion";
  if (after.board.occupied.size() < before.board.occupied.size()) return "capture";
  return "quiet";
}

/**
 * The rook or knight that just moved, if it turns into an animal for a moment, from the rules alone.
 * A rook arriving on their second rank is a hog, and pigs if the other rook is already there.
 * A knight landing on their third rank in the middle, guarded by a pawn, is an octopus.
 */
export function critterOn({ start, moves }: Line): { critter: Critter; squares: string[] } | null {
  const after = positionAfter(moves, start);
  const move = parseUci(moves.at(-1)!)!;
  if (!("from" in move)) return null;
  const piece = after.board.get(move.to);
  if (!piece || "promotion" in move && move.promotion) return null;
  const mine = piece.color === "white";
  const rank = (square: number) => (mine ? squareRank(square) : 7 - squareRank(square));
  if (piece.role === "rook" && rank(move.to) === 6 && rank(move.from) !== 6) {
    const rooks = [...after.board.pieces(piece.color, "rook")].filter((square) => rank(square) === 6);
    return rooks.length >= 2 ? { critter: "pigs", squares: rooks.map(makeSquare) } : { critter: "hog", squares: [makeSquare(move.to)] };
  }
  const guarded = pawnAttacks(mine ? "black" : "white", move.to).intersects(after.board.pieces(piece.color, "pawn"));
  if (piece.role === "knight" && rank(move.to) === 5 && squareFile(move.to) >= 2 && squareFile(move.to) <= 5 && guarded) {
    return { critter: "octopus", squares: [makeSquare(move.to)] };
  }
  return null;
}

/** A pawn move with a nod of its own, from the rules alone: landing on c4, or Black's f-pawn one step. */
export function moveNod({ start, moves }: Line): Nod | null {
  const move = parseUci(moves.at(-1)!);
  const before = positionAfter(moves.slice(0, -1), start);
  if (!move || !("from" in move) || before.board.getRole(move.from) !== "pawn") return null;
  if (makeSquare(move.to) === "c4") return "c4";
  return moves.at(-1) === "f7f6" ? "f6" : null;
}

/** A small word for a move the engine had nothing to say about. It says nothing about how good the move was. */
export function showQuiet(line: Line, effects: EffectsHandle | null) {
  // Captures in a row already have the combo counter, and a critter or a nod has its own shout.
  if (captureChain(line.moves, line.start) >= 2 || critterOn(line) || moveNod(line)) return;
  effects?.quiet(quietKind(line), line.moves.at(-1)!.slice(2, 4), line.moves.length % 2 ? "white" : "black");
}
