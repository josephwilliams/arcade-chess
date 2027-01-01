import { useEffect, useMemo, useRef, useState } from "react";
import { iconImage } from "@/lib/badge";
import { gooColor } from "@/lib/goos";
import { hash } from "@/lib/random";
import { splatterPicture } from "@/lib/splatter";
import type { Line } from "@/shared/chess";
import { pieceDeeds, story, type Deeds } from "@/shared/pieces";
import type { Color, PlayerInfo } from "@/shared/protocol";

/** Up to three medals for the corner of a piece. What it has eaten shows as goo instead. */
function medals({ kills, checks, promoted }: Deeds): { image: string }[] {
  const all = [];
  if (kills.some(({ role }) => role === "queen")) all.push({ image: iconImage("Kings", "#ffd400") });
  if (checks) all.push({ image: iconImage("Checks", "#7df9ff") });
  if (promoted) all.push({ image: iconImage("Promotions", "#6dff8f") });
  return all.slice(0, 3);
}

/** How long a piece is pointed at before it shows off, and how often after that. */
const SHOW_OFF_AFTER_MS = 1000;
const SHOW_OFF_EVERY_MS = 3200;
/** The dance moves, each in the stylesheet, by where in its square you point: high hops, low bows, the sides step and
 *  the middle spins. A sharp eye can pick one. */
const DANCE_ZONES = [
  ["flip", "bounce", "flip"],
  ["twostep", "spin", "twostep"],
  ["shimmy", "bow", "shimmy"],
];

/** Goo from a piece it has eaten wears off over this many moves, counting both sides'. */
const GOO_WEARS_OFF = 12;
const LETTER = { pawn: "P", knight: "N", bishop: "B", rook: "R", queen: "Q", king: "K" };

/** How much goo is on a piece: each fresh meal adds half a splash, and wears off. Eat a lot at once and it piles up. */
function mess({ kills }: Deeds, ply: number) {
  const total = kills.reduce((sum, kill) => sum + 0.5 * Math.max(0, 1 - (ply - kill.ply) / GOO_WEARS_OFF), 0);
  // In steps, so a splash is only redrawn when it visibly changes.
  return Math.round(total * 20) / 20;
}

/** How much of a square one medal takes up, matching the stylesheet. */
const MEDAL = 0.32;

const isSquare = (x: number, y: number) => x >= 0 && x < 8 && y >= 0 && y < 8;

/** Little medals on the pieces that have earned them, and goo on the ones that have eaten, in the colour of whoever
 *  they ate. Point at the medals to read that piece's story so far. Without `history`, there are no medals. */
export function PieceBadges({ line, orientation, history, players }: { line: Line; orientation: Color; history: boolean; players: Record<Color, PlayerInfo | null> | null }) {
  const layer = useRef<HTMLDivElement>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  const [dance, setDance] = useState(DANCE_ZONES[1][1]);
  const [reading, setReading] = useState(false);
  const { alive } = useMemo(() => pieceDeeds(line), [line]);
  const ply = line.moves.length;
  const whiteGoo = gooColor(players?.white ?? { bot: 0, goo: "goo" });
  const blackGoo = gooColor(players?.black ?? { bot: 0, goo: "goo" });
  const splats = useMemo(() => {
    const all = new Map<string, Promise<string>>();
    for (const [square, deeds] of alive) {
      const amount = mess(deeds, ply);
      if (!amount) continue;
      // Covered in the goo of the side it ate.
      const goo = deeds.color === "white" ? blackGoo : whiteGoo;
      const piece = `${deeds.color[0]}${LETTER[deeds.role]}`;
      all.set(`${square} ${deeds.color} ${deeds.role}`, splatterPicture(piece, goo, amount, hash(deeds.color + deeds.home)));
    }
    return all;
  }, [alive, ply, whiteGoo, blackGoo]);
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
      const third = (at: number) => Math.min(2, Math.floor((at % 1) * 3));
      if (square) setDance(DANCE_ZONES[third(down)][third(across)]);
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

  // Goo goes on the piece itself, so it moves and dances with it. chessground reuses piece elements, so check them all
  // whenever it changes any.
  useEffect(() => {
    const board = layer.current!.parentElement!.querySelector("cg-board");
    if (!board) return;
    let current = true;
    const pictures = new Map<string, string>();
    const paint = () => {
      for (const piece of board.querySelectorAll<HTMLElement & { cgKey?: string }>("piece")) {
        const [color, role] = ["white", "black"].includes(piece.classList[0]) ? piece.classList : [piece.classList[1], piece.classList[0]];
        const picture = pictures.get(`${piece.cgKey} ${color} ${role}`);
        const value = picture ? `url("${picture}")` : "";
        if (piece.style.getPropertyValue("--splat") !== value) piece.style.setProperty("--splat", value);
      }
    };
    const watch = new MutationObserver(paint);
    // The old goo stays until the new pictures are ready, so nothing flickers.
    Promise.all([...splats].map(async ([key, picture]) => pictures.set(key, await picture))).then(() => {
      if (!current) return;
      paint();
      watch.observe(board, { childList: true, subtree: true, attributeFilter: ["class", "style"] });
    });
    return () => {
      current = false;
      watch.disconnect();
    };
  }, [splats]);

  // Whatever you point at dances.
  useEffect(() => {
    if (!pointed) return;
    const pieces = layer.current!.parentElement!.querySelectorAll<HTMLElement & { cgKey?: string }>("cg-board piece");
    const piece = [...pieces].find(({ cgKey }) => cgKey === pointed);
    if (!piece) return;
    // Every piece it has taken makes its wiggle a little bigger.
    piece.style.setProperty("--swagger", String(1 + 0.1 * Math.min(alive.get(pointed)?.kills.length ?? 0, 3)));
    piece.classList.add("pointed");
    // Point at it for a while and it dances the move for that part of the square.
    const showOff = () => {
      piece.dataset.dance = dance;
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
      piece.style.removeProperty("--swagger");
    };
  }, [pointed, dance, line, alive]);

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
            {list.map(({ image }, i) => <i key={i} style={{ backgroundImage: `url("${image}")` }} />)}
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
