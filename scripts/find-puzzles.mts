/**
 * Looks for story puzzles: random positions whose shortest solution is exactly as long as asked, with few ways to do it.
 * Usage: tsx scripts/find-puzzles.mts <badge id> <moves> <white pieces> <black pieces> [seconds]
 * Pieces are letters, or fixed ones such as Ke1. Example: castle-mate 7 Ke1,Rh1,N,B k,p,p,r 60
 */
import type { Chess } from "chessops/chess";
import { makeFen } from "chessops/fen";
import { makeUci, parseSquare } from "chessops/util";
import { startPosition } from "../shared/chess";
import { stasisMove } from "../shared/stasis";

const [feat, length, white, black, seconds = "60", rights = "-"] = process.argv.slice(2);
const MAX_STATES = 40_000;

/** Breadth first, so the first solution found is the shortest. Returns how many lines get there in that many moves. */
export function shortest(fen: string, feat: string, limit: number): { moves: number; lines: number; line: string } | null {
  const puzzle = { fen, feat, moves: limit + 1 };
  let layer = new Map<string, { pos: Chess; lines: number; line: string }>([["", { pos: startPosition({ fen, chess960: false }), lines: 1, line: "" }]]);
  const seen = new Set<string>();
  for (let depth = 1; depth <= limit; depth++) {
    const next: typeof layer = new Map();
    let lines = 0;
    let line = "";
    for (const entry of layer.values()) {
      for (const [from, dests] of entry.pos.allDests()) {
        for (const to of dests) {
          if (entry.pos.board.getRole(from) === "pawn" && to >= 56) continue;
          const castles = entry.pos.board.getRole(from) === "king" && entry.pos.board.white.has(to);
          const uci = castles ? (to > from ? "e1g1" : "e1c1") : makeUci({ from, to });
          const pos = entry.pos.clone();
          const step = stasisMove(puzzle, pos, uci, depth);
          if (step === "solved") {
            lines += entry.lines;
            line ||= `${entry.line} ${uci}`.trim();
          } else if (step === "ok" && !lines && depth < limit) {
            // Once the king or rook has moved there is no castling mate left to find.
            if (feat === "castle-mate" && pos.castles.castlingRights.isEmpty()) continue;
            const key = makeFen(pos.toSetup()).split(" ").slice(0, 3).join(" ");
            if (seen.has(key)) continue;
            const known = next.get(key);
            if (known) known.lines += entry.lines;
            else next.set(key, { pos, lines: entry.lines, line: `${entry.line} ${uci}`.trim() });
          }
        }
      }
      if (next.size > MAX_STATES) return null;
    }
    if (lines) return { moves: depth, lines, line };
    for (const key of next.keys()) seen.add(key);
    layer = next;
  }
  return null;
}

function randomFen(): string {
  const board: (string | null)[] = Array(64).fill(null);
  for (const [side, list] of [["w", white], ["b", black]] as const) {
    for (const item of list.split(",")) {
      const letter = side === "w" ? item[0].toUpperCase() : item[0].toLowerCase();
      let square = item.length > 1 ? parseSquare(item.slice(1) as "a1")! : -1;
      while (square < 0 || (item.length === 1 && board[square])) {
        square = Math.floor(Math.random() * 64);
        const rank = square >> 3;
        if (letter === "P" && (rank < 1 || rank > 3)) square = -1;
        if (letter === "p" && (rank < 1 || rank > 6)) square = -1;
      }
      board[square] = letter;
    }
  }
  const rows = [7, 6, 5, 4, 3, 2, 1, 0].map((rank) => board.slice(rank * 8, rank * 8 + 8).map((p) => p ?? "1").join("").replace(/1+/g, (run) => String(run.length)));
  return `${rows.join("/")} w ${rights} - 0 1`;
}

if (feat) {
  const until = Date.now() + Number(seconds) * 1_000;
  let tried = 0;
  while (Date.now() < until) {
    const fen = randomFen();
    try {
      tried++;
      if (startPosition({ fen, chess960: false }).isCheck()) continue;
      const found = shortest(fen, feat, Number(length));
      if (found?.moves === Number(length)) console.log(`${found.lines} ways\t${fen}\t${found.line}`);
    } catch {
      // Not a legal position.
    }
  }
  console.log(`${tried} tried`);
}
