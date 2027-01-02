"use client";

import { Chessground } from "@lichess-org/chessground";
import type { Api } from "@lichess-org/chessground/api";
import type { Key } from "@lichess-org/chessground/types";
import { chessgroundDests } from "chessops/compat";
import { makeFen } from "chessops/fen";
import { parseSquare } from "chessops/util";
import { memo, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { positionAfter, STANDARD, tryPlay, type Start } from "@/shared/chess";
import type { Color } from "@/shared/protocol";

export interface BoardHandle {
  /** Shows the position after `moves`. `playable` is false before and after the game. */
  show(moves: string[], playable: boolean, slideMs?: number): void;
  playPremove(): void;
  /** Points out a move, until the next `show`. */
  /** Arrows for the engine's moves, best first. */
  point(ucis: string[]): void;
  /** Hides the pieces on these squares for a moment, while something stands in for them. */
  hide(squares: string[], ms: number): void;
}

interface Props {
  orientation: Color;
  start?: Start;
  /** Lets you move both sides, for analysis. */
  bothSides?: boolean;
  /** Called once the move is already shown on the board. */
  onMove(uci: string): void;
  ref: Ref<BoardHandle>;
}

const SLIDE_MS = 150;
const PROMOTIONS = [
  ["q", "queen"],
  ["n", "knight"],
  ["r", "rook"],
  ["b", "bishop"],
] as const;

/**
 * chessground places pieces by the size it measures, and measures again whenever anything scrolls.
 * The killcam scales the board up, so leave that zoom out of what it sees.
 */
function ignoreZoom(element: HTMLElement) {
  element.getBoundingClientRect = () => {
    const { x, y, width, height } = Element.prototype.getBoundingClientRect.call(element);
    const camera = element.closest(".camera");
    const zoom = camera ? new DOMMatrix(getComputedStyle(camera).transform).a : 1;
    return new DOMRect(x, y, width / zoom, height / zoom);
  };
}

/** chessground is mounted once and driven through the handle, so moves never re-render it. */
export const Board = memo(function Board({ orientation, start = STANDARD, bothSides = false, onMove, ref }: Props) {
  const element = useRef<HTMLDivElement>(null);
  const ground = useRef<Api | null>(null);
  const moves = useRef<string[]>([]);
  /** The move to make when the rules leave only one. Counting legal moves, not judging them, so it gives nothing away. */
  const forced = useRef<[from: Key, to: Key] | null>(null);
  const [promoting, setPromoting] = useState<{ from: Key; to: Key } | null>(null);
  /** Where the only legal move lands, so the board can say why it's the only one on offer. */
  const [forcedTo, setForcedTo] = useState<Key | null>(null);

  function show(next: string[], playable: boolean, slideMs = SLIDE_MS) {
    moves.current = next;
    const pos = positionAfter(next, start);
    const last = next.at(-1);
    const dests = playable && (bothSides || pos.turn === orientation) ? chessgroundDests(pos, { chess960: start.chess960 }) : new Map<Key, Key[]>();
    const choices = [...dests].flatMap(([from, to]) => to.map((key): [Key, Key] => [from as Key, key as Key]));
    forced.current = choices.length === 1 && !bothSides ? choices[0] : null;
    setForcedTo(forced.current?.[1] ?? null);
    setPromoting(null);
    ground.current?.set({
      animation: { duration: slideMs },
      fen: makeFen(pos.toSetup()),
      turnColor: pos.turn,
      check: pos.isCheck(),
      lastMove: last ? [last.slice(0, 2) as Key, last.slice(2, 4) as Key] : [],
      movable: {
        color: !playable ? undefined : bothSides ? "both" : orientation,
        dests: dests as Map<Key, Key[]>,
      },
      highlight: { custom: new Map(forced.current?.map((key) => [key, "forced"])) },
      drawable: { autoShapes: forced.current ? [{ orig: forced.current[0], dest: forced.current[1], brush: "yellow" }] : [] },
      premovable: { enabled: playable && !bothSides },
    });
    if (!playable) ground.current?.cancelPremove();
  }

  function commit(uci: string) {
    const standard = tryPlay(positionAfter(moves.current, start), uci, start.chess960);
    if (!standard) return show(moves.current, true);
    show([...moves.current, standard], true);
    onMove(standard);
  }

  function userMoved(from: Key, to: Key, premove: boolean) {
    const piece = positionAfter(moves.current, start).board.get(parseSquare(from as never));
    const promotes = piece?.role === "pawn" && (to[1] === "8" || to[1] === "1");
    if (promotes && !premove) setPromoting({ from, to });
    else commit(`${from}${to}${promotes ? "q" : ""}`);
  }

  // chessground keeps the first handler it is given, so route it to the latest one.
  const latest = useRef(userMoved);
  useEffect(() => {
    latest.current = userMoved;
  });

  useEffect(() => {
    const api = Chessground(element.current!, {
      animation: { duration: SLIDE_MS },
      events: {
        insert: ({ wrap, board }) => [wrap, board].forEach(ignoreZoom),
      },
      movable: {
        free: false,
        events: { after: (from, to, { premove }) => latest.current(from, to, premove) },
      },
    });
    // The engine's best move stands out on any square; its other ideas are fainter and thinner.
    Object.assign(api.state.drawable.brushes, {
      best: { key: "best", color: "#3dff7a", opacity: 0.95, lineWidth: 14 },
      other: { key: "other", color: "#3dff7a", opacity: 0.5, lineWidth: 8 },
    });
    ground.current = api;
    // With only one move to make, a single tap on either of its squares plays it.
    const wrap = element.current!;
    const tap = (event: MouseEvent | TouchEvent) => {
      const { clientX, clientY } = "touches" in event ? event.touches[0] : event;
      const key = api.getKeyAtDomPos([clientX, clientY]);
      if (!forced.current || !key || !forced.current.includes(key)) return;
      event.preventDefault();
      event.stopPropagation();
      const [from, to] = forced.current;
      latest.current(from, to, false);
    };
    wrap.addEventListener("mousedown", tap, { capture: true });
    wrap.addEventListener("touchstart", tap, { capture: true, passive: false });
    return () => {
      wrap.removeEventListener("mousedown", tap, { capture: true });
      wrap.removeEventListener("touchstart", tap, { capture: true });
      api.destroy();
    };
  }, []);

  useEffect(() => ground.current?.set({ orientation }), [orientation]);

  const point = (ucis: string[]) =>
    ground.current?.setAutoShapes(
      [...new Set(ucis)].map((uci, i) => ({ orig: uci.slice(0, 2) as Key, dest: uci.slice(2, 4) as Key, brush: i ? "other" : "best" })),
    );
  function hide(squares: string[], ms: number) {
    const pieces = [...element.current!.querySelectorAll<HTMLElement & { cgKey?: string }>("cg-board piece")].filter((piece) => squares.includes(piece.cgKey!));
    for (const piece of pieces) piece.style.visibility = "hidden";
    setTimeout(() => pieces.forEach((piece) => (piece.style.visibility = "")), ms);
  }

  useImperativeHandle(ref, () => ({ show, playPremove: () => void ground.current?.playPremove(), point, hide }));

  const promoter = promoting?.to[1] === "1" ? "black" : "white";
  const file = promoting ? promoting.to.charCodeAt(0) - 97 : 0;
  return (
    <div className="board">
      <div ref={element} className="cg-wrap" />
      {forcedTo && <ForcedTag square={forcedTo} orientation={orientation} />}
      {promoting && (
        <div className="promotion" onClick={() => show(moves.current, true)}>
          <div className={`promotion-choices ${promoter === orientation ? "" : "far"}`} style={{ left: `${(orientation === "white" ? file : 7 - file) * 12.5}%` }}>
            {PROMOTIONS.map(([char, role]) => (
              <button
                key={role}
                className="cg-wrap"
                aria-label={`Promote to ${role}`}
                onClick={(event) => {
                  event.stopPropagation();
                  commit(`${promoting.from}${promoting.to}${char}`);
                }}
                // chessground's piece styles need a <piece> element, which React doesn't know.
                dangerouslySetInnerHTML={{ __html: `<piece class="${role} ${promoter}"></piece>` }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
});

/** Sits on the only move's landing square, so the single tap that plays it doesn't look like the game moving by itself. */
function ForcedTag({ square, orientation }: { square: Key; orientation: Color }) {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]);
  const column = orientation === "white" ? file : 7 - file;
  const row = orientation === "white" ? 8 - rank : rank - 1;
  // Centred on its square, except on the edge files, where it lines up with the board's edge instead of hanging off it.
  const across = column === 0 ? { left: "0.25rem", translate: "0 0.25rem" } : column === 7 ? { right: "0.25rem", translate: "0 0.25rem" } : { left: `${(column + 0.5) * 12.5}%` };
  return (
    <span className="forced-tag" style={{ ...across, top: `${row * 12.5}%` }}>
      FORCED
    </span>
  );
}
