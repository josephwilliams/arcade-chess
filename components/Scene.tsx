"use client";

import { useEffect, useRef } from "react";
import { drawScene, SCENE } from "@/lib/scene";
import type { Place } from "@/shared/story";

export function Scene({ place }: { place: Place }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current!.getContext("2d")!;
    let tick = 0;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = () => drawScene(ctx, place, tick++, !calm);
    draw();
    if (calm) return;
    const timer = setInterval(draw, 90);
    return () => clearInterval(timer);
  }, [place]);
  return <canvas ref={canvas} className="scene" width={SCENE.width} height={SCENE.height} aria-hidden />;
}
