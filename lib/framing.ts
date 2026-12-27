import type { Color } from "@/shared/protocol";

/** A square window onto the board, as shares of its width. */
export interface View {
  x: number;
  y: number;
  size: number;
}

export const WHOLE_BOARD: View = { x: 0, y: 0, size: 1 };
const CLOSEST = 0.5;
/** Breathing room round the action, where the board has any left. */
const PADDING = 0.03;

/** The closest view with all of these squares whole, as near the middle as it can be without leaving the board. */
export function frame(squares: string[], orientation: Color): View {
  const spots = squares.map((square) => {
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]) - 1;
    return orientation === "white" ? [file, 7 - rank] : [7 - file, rank];
  });
  const range = (axis: 0 | 1) => {
    const at = spots.map((spot) => spot[axis]);
    return [Math.min(...at) / 8, (Math.max(...at) + 1) / 8];
  };
  const [[left, right], [top, bottom]] = [range(0), range(1)];
  const size = Math.min(1, Math.max(CLOSEST, Math.max(right - left, bottom - top) + 2 * PADDING));
  const place = (from: number, to: number) => Math.min(1 - size, Math.max(0, (from + to - size) / 2));
  return { x: place(left, right), y: place(top, bottom), size };
}
