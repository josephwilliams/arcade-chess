"use client";

import { useEffect, useRef } from "react";
import { drawGoo } from "@/lib/goos";
import { drawOctopusAvatar } from "@/lib/octopus";
import { BOT_SIZE, type Look, type Mood } from "@/lib/pixelbot";

/** A goo, for players and the story's cast, or the octopus for bots. */
/** `whole` shows all of the octopus, arms and all, in a wider frame, where there's room for it. */
export function PixelBot({ bot, goo, piece, hat, weapon, dance, streak, mood = "float", still = false, whole = false }: Look & { mood?: Mood; still?: boolean; whole?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current!;
    const ctx = element.getContext("2d")!;
    const look = { bot, goo, piece, hat, weapon, dance, streak };
    let tick = 0;
    const draw = () => {
      const size = element.clientWidth;
      if (!size) return;
      if (!goo) return drawOctopusAvatar(ctx, tick++, mood, size, bot, whole);
      drawGoo(ctx, look, tick++, mood, size);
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
  }, [bot, goo, piece, hat, weapon, dance, streak, mood, still, whole]);
  return <canvas ref={canvas} className={whole && !goo ? "pixelbot whole" : "pixelbot"} width={BOT_SIZE} height={BOT_SIZE} aria-hidden />;
}
