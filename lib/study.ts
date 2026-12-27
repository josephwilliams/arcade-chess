import type { Line } from "@/shared/chess";
import type { Color, PastGame, PlayerInfo } from "@/shared/protocol";
import { unpackMoves, type Replay } from "@/shared/replay";
import { REASONS } from "./phrases";
import type { Look } from "./pixelbot";

/** A finished game on the analysis board. One from a link has no names. */
export interface Study {
  line: Line;
  players: Record<Color, Look & Partial<Pick<PlayerInfo, "name" | "rating">>>;
  winner: Color | null;
  /** How it ended. */
  ending: string;
  /** When it was played, and how fast. */
  played?: string;
  view: Color;
}

/** Returns null if the moves don't add up. */
export function fromGame({ start, moves: packed, players, result, timeControl, endedAt, view }: PastGame): Study | null {
  const moves = unpackMoves(packed, start);
  if (!moves) return null;
  const { winner, reason } = result;
  const ending = `${winner ? `${players[winner].name} won` : "Draw"} ${REASONS[reason]}`.trim();
  const date = new Date(endedAt).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" });
  return { line: { start, moves }, players, winner, ending, played: `${timeControl}, ${date}`, view };
}

export const fromReplay = ({ line, bots, winner, view }: Replay): Study => ({
  line,
  players: bots,
  winner,
  ending: winner ? `${winner === "white" ? "White" : "Black"} won` : "Draw",
  view,
});
