"use client";

import { useEffect, useRef } from "react";
import { drawSplatter, SPLATTER_SIZE, splatterAlpha } from "@/lib/splatter";

/** Goo splashed over a piece, cut to the piece's own outline. `piece` names its picture, such as "wN". */
export function Splatter({ color, mess, seed, piece }: { color: string; mess: number; seed: number; piece: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => drawSplatter(canvas.current!.getContext("2d")!, color, mess, seed), [color, mess, seed]);
  const outline = `url("/piece/${piece}.svg")`;
  return (
    <canvas
      ref={canvas}
      className="splatter"
      width={SPLATTER_SIZE}
      height={SPLATTER_SIZE}
      // Old goo fades as it wears off.
      style={{ maskImage: outline, WebkitMaskImage: outline, opacity: splatterAlpha(mess) }}
    />
  );
}
