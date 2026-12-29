import type { Role } from "chessops/types";
import { castlingSide } from "chessops/chess";
import { kingCastlesTo, makeSquare, parseUci, rookCastlesTo } from "chessops/util";
import { startPosition, type Line } from "./chess";
import type { Color } from "./protocol";

/** What one piece has been up to this game. */
export interface Deeds {
  name: string;
  color: Color;
  role: Role;
  home: string;
  moves: number;
  checks: number;
  /** Who it has taken, by name. */
  /** `ply` counts from 1: the move that took it. */
  kills: { name: string; role: Role; ply: number }[];
  promoted: boolean;
  mated: boolean;
}

/** Story missions can field seven knights or two queens, so some lists run longer than a normal set. */
const NAMES: Record<Color, Record<Role, string[]>> = {
  white: {
    king: ["Aldric"],
    queen: ["Seraphina", "Elowen"],
    rook: ["Dawnkeep", "Silverhold"],
    bishop: ["Father Ambrose", "Brother Alder"],
    knight: ["Sir Galavant", "Dame Rowena"],
    pawn: ["Pip", "Wren", "Tansy", "Briar", "Fern", "Robin", "Linnet", "Clover"],
  },
  black: {
    king: ["Mordath"],
    queen: ["Morgana", "Ravenna"],
    rook: ["Grimhold", "Nightspire"],
    bishop: ["Father Malachi", "Sister Nyx"],
    knight: ["Sir Dreadmane", "Dame Vesper", "Sir Gallowhoof", "Dame Thornhild", "Sir Grimble", "Dame Ashara", "Sir Morrow"],
    pawn: ["Ash", "Raven", "Sable", "Thistle", "Ember", "Moth", "Bramble", "Nettle"],
  },
};

/** The pieces still on the board, by square, and the ones that fell, oldest first. */
export function pieceDeeds({ start, moves }: Line): { alive: Map<string, Deeds>; fallen: Deeds[] } {
  const pos = startPosition(start);
  const board = new Map<number, Deeds>();
  const fallen: Deeds[] = [];
  const named: Record<string, number> = {};
  for (const [square, { color, role }] of pos.board) {
    const names = NAMES[color][role];
    const nth = (named[color + role] = (named[color + role] ?? -1) + 1);
    board.set(square, { name: names[nth % names.length], color, role, home: makeSquare(square), moves: 0, checks: 0, kills: [], promoted: false, mated: false });
  }
  for (const [index, uci] of moves.entries()) {
    const move = parseUci(uci);
    if (!move || !("from" in move)) break;
    const piece = board.get(move.from)!;
    const side = castlingSide(pos, move);
    piece.moves++;
    if (side) {
      const rookFrom = pos.castles.rook[pos.turn][side]!;
      const rook = board.get(rookFrom)!;
      board.delete(move.from);
      board.delete(rookFrom);
      board.set(kingCastlesTo(pos.turn, side), piece);
      board.set(rookCastlesTo(pos.turn, side), rook);
    } else {
      const enPassant = piece.role === "pawn" && (move.to - move.from) % 8 !== 0 && !board.has(move.to);
      const victimAt = enPassant ? move.to + (piece.color === "white" ? -8 : 8) : move.to;
      const victim = board.get(victimAt);
      if (victim) {
        piece.kills.push({ name: victim.name, role: victim.role, ply: index + 1 });
        fallen.push(victim);
        board.delete(victimAt);
      }
      board.delete(move.from);
      board.set(move.to, piece);
      if (move.promotion) Object.assign(piece, { role: move.promotion, promoted: true });
    }
    pos.play(move);
    if (pos.isCheck()) piece.checks++;
    if (pos.isCheckmate()) piece.mated = true;
  }
  return { alive: new Map([...board].map(([square, piece]) => [makeSquare(square), piece])), fallen };
}

const count = (number: number, word: string) => `${number} ${word}${number === 1 ? "" : "s"}`;

/** A short life story, one line at a time. */
export function story({ moves, checks, kills, promoted, mated, home, role }: Deeds): string[] {
  const lines: string[] = [];
  if (mated) lines.push("Delivered checkmate. Legend.");
  if (kills.length) lines.push(`Took ${kills.map(({ name, role }) => `${name} the ${role}`).join(", ")}`);
  if (checks) lines.push(`Gave check ${checks === 1 ? "once" : `${checks} times`}`);
  if (promoted) lines.push(`Started out as a humble pawn on ${home}`);
  if (moves) lines.push(`${count(moves, "move")} so far`);
  else lines.push(role === "king" ? "Watching from the back" : "Hasn’t moved. Paid by the hour");
  return lines;
}

const VALUES: Record<Role, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };

export interface Material {
  /** What this side has taken, most valuable first. */
  taken: Role[];
  /** How many points of material it's ahead by, or 0. */
  lead: number;
}

export function material(line: Line): Record<Color, Material> {
  const { alive, fallen } = pieceDeeds(line);
  const worth = (color: Color) => [...alive.values()].reduce((sum, piece) => sum + (piece.color === color ? VALUES[piece.role] : 0), 0);
  const balance = worth("white") - worth("black");
  const taken = (from: Color) =>
    fallen.filter(({ color }) => color === from).map(({ role }) => role).sort((a, b) => VALUES[b] - VALUES[a] || a.localeCompare(b));
  return {
    white: { taken: taken("black"), lead: Math.max(0, balance) },
    black: { taken: taken("white"), lead: Math.max(0, -balance) },
  };
}
