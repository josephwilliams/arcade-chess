import { useEffect, useMemo, useRef, useState } from "react";
import { iconImage } from "@/lib/badge";
import type { Line } from "@/shared/chess";
import { pieceDeeds, story, type Deeds } from "@/shared/pieces";
import type { Color } from "@/shared/protocol";

const KILL_COLORS = ["#e8925a", "#dfe6f5", "#ffd400", "#ff5aa8"];

/** Up to three medals for the corner of a piece. */
function medals({ kills, checks, promoted }: Deeds): { image: string; count?: number; color?: string }[] {
  const all = [];
  if (kills.length) all.push({ image: "", count: kills.length, color: KILL_COLORS[Math.min(kills.length, 4) - 1] });
  if (kills.some(({ role }) => role === "queen")) all.push({ image: iconImage("Kings", "#ffd400") });
  if (checks) all.push({ image: iconImage("Checks", "#7df9ff") });
  if (promoted) all.push({ image: iconImage("Promotions", "#6dff8f") });
  return all.slice(0, 3);
}

/** How long a piece is pointed at before it shows off, and how often after that. */
const SHOW_OFF_AFTER_MS = 1200;
const SHOW_OFF_EVERY_MS = 3200;
/** The dance moves, each in the stylesheet, and the one each kind of piece starts with. */
const DANCES = ["flip", "twostep", "bounce", "spin", "shimmy", "bow"];
const FIRST_DANCE: Record<string, string> = { pawn: "bounce", knight: "flip", bishop: "shimmy", rook: "twostep", queen: "spin", king: "bow" };

/** How much of a square one medal takes up, matching the stylesheet. */
const MEDAL = 0.32;

const isSquare = (x: number, y: number) => x >= 0 && x < 8 && y >= 0 && y < 8;

/** Little medals on the pieces that have earned them. Point at the medals to read that piece's story so far.
 *  Without `history`, pieces only wiggle. */
export function PieceBadges({ line, orientation, history }: { line: Line; orientation: Color; history: boolean }) {
  const layer = useRef<HTMLDivElement>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const { alive } = useMemo(() => pieceDeeds(line), [line]);
  const earned = useMemo(() => new Map(history ? [...alive].map(([square, deeds]) => [square, medals(deeds)]) : []), [alive, history]);

  // The layer lets every click through to the board, so it listens from the outside.
  useEffect(() => {
    const board = layer.current!.parentElement!;
    const point = ({ clientX, clientY }: PointerEvent) => {
      const { left, top, width } = layer.current!.getBoundingClientRect();
      const [across, down] = [((clientX - left) / width) * 8, ((clientY - top) / width) * 8];
      const [x, y] = [Math.floor(across), Math.floor(down)];
      const [file, rank] = orientation === "white" ? [x, 7 - y] : [7 - x, y];
      const square = isSquare(x, y) ? "abcdefgh"[file] + (rank + 1) : null;
      setPointed(square);
      // Only the medals themselves, so the story never covers the board uninvited.
      setReading(down - y < MEDAL && across - x > 1 - MEDAL * (earned.get(square ?? "")?.length ?? 0));
    };
    const leave = () => setPointed(null);
    board.addEventListener("pointermove", point);
    board.addEventListener("pointerdown", point);
    board.addEventListener("pointerleave", leave);
    return () => {
      board.removeEventListener("pointermove", point);
      board.removeEventListener("pointerdown", point);
      board.removeEventListener("pointerleave", leave);
    };
  }, [orientation, earned]);

  // Whatever you point at dances. chessground places pieces with a transform, so turn each about its own middle.
  useEffect(() => {
    if (!pointed) return;
    const pieces = layer.current!.parentElement!.querySelectorAll<HTMLElement & { cgKey?: string }>("cg-board piece");
    const piece = [...pieces].find(({ cgKey }) => cgKey === pointed);
    if (!piece) return;
    const { m41, m42 } = new DOMMatrix(getComputedStyle(piece).transform);
    piece.style.transformOrigin = `${m41 + piece.offsetWidth / 2}px ${m42 + piece.offsetHeight / 2}px`;
    // Every piece it has taken makes its wiggle a little bigger.
    piece.style.setProperty("--swagger", String(1 + 0.1 * Math.min(alive.get(pointed)?.kills.length ?? 0, 3)));
    piece.classList.add("pointed");
    // Point at it for a while and it dances, a different move each time. Knights lead with the flip.
    const role = alive.get(pointed)?.role;
    let next = role === "knight" ? 0 : DANCES.indexOf(FIRST_DANCE[role ?? "pawn"]);
    const showOff = () => {
      piece.dataset.dance = DANCES[next++ % DANCES.length];
      piece.classList.add("showoff");
    };
    const done = () => piece.classList.remove("showoff");
    piece.addEventListener("animationend", done);
    let again: ReturnType<typeof setInterval> | undefined;
    const first = setTimeout(() => {
      showOff();
      again = setInterval(showOff, SHOW_OFF_EVERY_MS);
    }, SHOW_OFF_AFTER_MS);
    return () => {
      clearTimeout(first);
      clearInterval(again);
      piece.removeEventListener("animationend", done);
      piece.classList.remove("pointed", "showoff");
      delete piece.dataset.dance;
      piece.style.transformOrigin = "";
      piece.style.removeProperty("--swagger");
    };
  }, [pointed, line, alive]);

  const place = (square: string) => {
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]) - 1;
    return orientation === "white" ? [file, 7 - rank] : [7 - file, rank];
  };
  const piece = pointed && alive.get(pointed);
  const [px, py] = pointed ? place(pointed) : [0, 0];

  return (
    <div ref={layer} className="piece-badges">
      {[...earned].map(([square, list]) => {
        if (!list.length) return null;
        const [x, y] = place(square);
        return (
          <div key={square} className="medals" style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%` }}>
            {list.map(({ image, count, color }, i) =>
              count ? <b key={i} style={{ background: color }}>{count}</b> : <i key={i} style={{ backgroundImage: `url("${image}")` }} />,
            )}
          </div>
        );
      })}
      {pointed && piece && reading && (
        <div
          className={`piece-story ${piece.color}`}
          style={{
            [py < 4 ? "top" : "bottom"]: `${(py < 4 ? py + 1 : 8 - py) * 12.5}%`,
            [px < 4 ? "left" : "right"]: `${(px < 4 ? px : 7 - px) * 12.5}%`,
          }}
        >
          <strong>{piece.name} the {piece.role}</strong>
          {story(piece).map((text) => <span key={text}>{text}</span>)}
        </div>
      )}
    </div>
  );
}
