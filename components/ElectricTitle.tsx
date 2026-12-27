"use client";

import { useEffect, useRef } from "react";
import { BLUE, canvasFont, drawLightning, drawWobbled, lettering, RED, random, SHINE_FRAMES } from "./pixel";

const WIDTH = 168;
const HEIGHT = 70;
const MIDDLE = 31;

/** The game's name in live chrome: player 1's blue over player 2's red, with current between them. */
export function ElectricTitle() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    // Sized here too, so an open page that updates can't draw new positions on an old canvas and cut the letters off.
    canvas.current!.height = HEIGHT;
    const ctx = canvas.current!.getContext("2d")!;
    const font = canvasFont("--font-dela");
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let request = 0;
    let last = 0;
    let tick = 0;
    const draw = (now: number) => {
      request = requestAnimationFrame(draw);
      if (now - last < 60) return;
      last = now;
      tick++;
      ctx.clearRect(0, 0, WIDTH, HEIGHT);
      const shine = calm ? 0 : Math.floor(tick / 2) % SHINE_FRAMES;
      const enter = calm ? 0 : Math.max(0, 1 - tick / 12) ** 2 * WIDTH;
      const top = lettering("ARCADE", font, WIDTH - 4, 38, BLUE, shine);
      const bottom = lettering("CHESS", font, WIDTH - 4, 38, RED, shine);
      if (!calm) {
        drawLightning(ctx, [0, MIDDLE + random(-12, 12)], [WIDTH, MIDDLE + random(-12, 12)], BLUE, 2);
        drawLightning(ctx, [WIDTH, MIDDLE + random(-12, 12)], [0, MIDDLE + random(-12, 12)], RED, 2);
      }
      // The sprites have blank rows above and below the letters, so these overlap the edges.
      drawWobbled(ctx, top, 1, -3, (row) => Math.sin(row * 0.4 + tick) * enter);
      drawWobbled(ctx, bottom, WIDTH - bottom.width - 1, HEIGHT - bottom.height + 2, (row) => Math.sin(row * 0.4 + tick) * enter);
      if (!calm && Math.random() < 0.35) {
        drawLightning(ctx, [random(0, WIDTH), 0], [random(0, WIDTH), HEIGHT], tick % 2 ? BLUE : RED, 1);
      }
    };
    request = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(request);
  }, []);

  return (
    <h1 className="title">
      <span className="sr-only">Arcade Chess</span>
      <canvas ref={canvas} width={WIDTH} height={HEIGHT} aria-hidden />
    </h1>
  );
}
