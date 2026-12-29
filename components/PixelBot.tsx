"use client";

import { useEffect, useRef } from "react";
import { drawGoo } from "@/lib/goos";
import { BOT_SIZE, drawBot, type Look, type Mood } from "@/lib/pixelbot";

/** A goo, for players and the story's cast, or a robot for bots. */
export function PixelBot({ bot, goo, piece, hat, dance, streak, mood = "float", still = false }: Look & { mood?: Mood; still?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current!;
    const ctx = element.getContext("2d")!;
    const look = { bot, goo, piece, hat, dance, streak };
    let tick = 0;
    const draw = () => {
      if (!goo) {
        // The same canvas can show a goo one moment and a robot the next.
        if (element.width !== BOT_SIZE) element.width = element.height = BOT_SIZE;
        return drawBot(ctx, look, tick++, mood);
      }
      const size = element.clientWidth;
      if (size) drawGoo(ctx, look, tick++, mood, size);
    };
    // Only what's on the screen moves. This also draws it the first time it's seen.
    const calm = still || matchMedia("(prefers-reduced-motion: reduce)").matches;
    let timer: ReturnType<typeof setInterval> | undefined;
    const observer = new IntersectionObserver((entries) => {
      clearInterval(timer);
      if (!entries.at(-1)!.isIntersecting) return;
      draw();
      if (!calm) timer = setInterval(draw, 90);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      clearInterval(timer);
    };
  }, [bot, goo, piece, hat, dance, streak, mood, still]);
  return <canvas ref={canvas} className="pixelbot" width={BOT_SIZE} height={BOT_SIZE} aria-hidden />;
}
