import { makeSquare } from "chessops/util";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { playSound } from "@/lib/sound";
import { positionAfter, type Line } from "@/shared/chess";
import type { Color } from "@/shared/protocol";
import type { BoardHandle } from "./Board";
import type { EffectsHandle } from "./Effects";
import { showMove } from "./showMove";

const LEAD_IN = 5;
const other = (color: Color): Color => (color === "white" ? "black" : "white");

/** Replays the last few moves on the board, then the final one in slow motion, up close. */
export function useKillcam(board: RefObject<BoardHandle | null>, effects: RefObject<EffectsHandle | null>) {
  const [rolling, setRolling] = useState(false);
  const run = useRef(0);

  const stop = useCallback(() => {
    run.current++;
    setRolling(false);
    effects.current?.zoom(null);
  }, [effects]);

  const roll = useCallback(async (line: Line, winner: Color | null, from = Math.max(0, line.moves.length - 1 - LEAD_IN)) => {
    const mine = ++run.current;
    const { start, moves } = line;
    /** Waits, then says whether this run is still the current one. */
    const beat = (ms: number) => new Promise<boolean>((resolve) => setTimeout(() => resolve(mine === run.current), ms));

    setRolling(true);
    effects.current?.reset(0);
    board.current?.show(moves.slice(0, from), false, 0);
    playSound("rewind");
    if (!(await beat(900))) return;
    for (let ply = from + 1; ply < moves.length; ply++) {
      const so = { start, moves: moves.slice(0, ply) };
      board.current?.show(so.moves, false);
      showMove(so, effects.current);
      if (!(await beat(from === 0 && moves.length > 20 ? 260 : 600))) return;
    }

    const last = moves.at(-1)!;
    const [origin, target] = [last.slice(0, 2), last.slice(2, 4)];
    const pos = positionAfter(moves, start);
    const mated = winner && pos.isCheckmate() ? makeSquare(pos.board.kingOf(other(winner))!) : null;
    // The whole scene has to fit: the move, and for a mate the king and everything attacking it.
    effects.current?.zoom(mated ? [origin, target, mated, ...[...pos.ctx().checkers].map(makeSquare)] : [origin, target]);
    if (!(await beat(1_000))) return;
    board.current?.show(moves, false, 900);
    if (!(await beat(850))) return;
    showMove(line, effects.current);
    if (winner) effects.current?.play({ effect: mated ? "fatality" : "explosion", side: winner, intensity: 5 }, mated ?? target);
    // Stay close until the banner has been read.
    if (!(await beat(2_400))) return;
    effects.current?.zoom(null);
    if (await beat(600)) setRolling(false);
  }, [board, effects]);

  useEffect(() => () => void run.current++, []);
  return { rolling, roll, stop };
}
