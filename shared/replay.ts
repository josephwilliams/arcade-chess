import { makeSanAndPlay } from "chessops/san";
import { parseUci, makeUci } from "chessops/util";
import type { Role } from "chessops/types";
import { STANDARD, startPosition, tryPlay, type Line, type Start } from "./chess";
import type { Color } from "./protocol";

/** Everything a killcam needs, so a link works for ever without a server. It carries no names. */
export interface Replay {
  line: Line;
  bots: Record<Color, { bot: number; goo: string | null; hat: string | null }>;
  winner: Color | null;
  /** The side at the bottom. */
  view: Color;
}

const DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const PROMOTIONS: (Role | undefined)[] = [undefined, "queen", "rook", "bishop", "knight"];
const MAX_MOVES = 600;

const pack = (uci: string) => {
  const move = parseUci(uci);
  if (!move || !("from" in move)) throw new Error(`Bad move ${uci}`);
  return DIGITS[move.from] + DIGITS[move.to] + (move.promotion ? `.${PROMOTIONS.indexOf(move.promotion)}` : "");
};

/** Two letters a move, or four when a pawn promotes. */
export const packMoves = (moves: string[]): string => moves.map(pack).join("");

/** Returns null if any of the moves isn't legal. */
export function unpackMoves(text: string, start: Start): string[] | null {
  const pos = startPosition(start);
  const moves: string[] = [];
  for (const [, from, to, promotion] of text.matchAll(/([\w-])([\w-])(?:\.([1-4]))?/g)) {
    const uci = makeUci({ from: DIGITS.indexOf(from), to: DIGITS.indexOf(to), promotion: promotion ? PROMOTIONS[Number(promotion)] : undefined });
    const played = tryPlay(pos, uci, start.chess960);
    if (!played) return null;
    moves.push(played);
  }
  return moves;
}

export function encodeReplay({ line: { start, moves }, bots, winner, view }: Replay): string {
  const params = new URLSearchParams({ m: packMoves(moves) });
  for (const color of ["white", "black"] as const) params.set(color[0], [bots[color].bot, bots[color].hat ?? "", bots[color].goo ?? ""].join("~"));
  if (start.fen !== STANDARD.fen) params.set("f", start.fen);
  if (start.chess960) params.set("x", "1");
  if (winner) params.set("r", winner[0]);
  if (view === "black") params.set("v", "b");
  return params.toString();
}

/** Returns null for a link that isn't a legal game. */
export function decodeReplay(text: string): Replay | null {
  const params = new URLSearchParams(text);
  const start = { fen: params.get("f") ?? STANDARD.fen, chess960: params.has("x") };
  try {
    const moves = unpackMoves(params.get("m") ?? "", start);
    if (!moves?.length || moves.length > MAX_MOVES) return null;
    const bot = (key: string) => {
      const [seed, hat, goo] = (params.get(key) ?? "").split("~");
      return { bot: Number(seed) || 0, goo: goo || null, hat: hat || null };
    };
    const winner = params.get("r");
    return {
      line: { start, moves },
      bots: { white: bot("w"), black: bot("b") },
      winner: winner === "w" ? "white" : winner === "b" ? "black" : null,
      view: params.get("v") === "b" ? "black" : "white",
    };
  } catch {
    return null;
  }
}

/** Opens this exact game on Lichess's analysis board. The moves travel in the link, so no account or API is needed. */
export function lichessUrl({ start, moves }: Line, view: Color): string {
  const pos = startPosition(start);
  const tags = [
    ...(start.chess960 ? ['[Variant "Chess960"]'] : []),
    ...(start.fen !== STANDARD.fen ? [`[FEN "${start.fen}"]`] : []),
  ];
  const sans = moves.map((uci, i) => (i % 2 ? "" : `${i / 2 + 1}. `) + makeSanAndPlay(pos, parseUci(uci)!));
  const pgn = encodeURIComponent([...tags, ...sans].join(" ")).replaceAll("%2F", "/");
  return `https://lichess.org/analysis/pgn/${pgn}?color=${view}#${moves.length}`;
}
