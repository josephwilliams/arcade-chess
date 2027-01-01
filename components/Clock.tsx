"use client";

import { useEffect, useRef } from "react";
import { playSound } from "@/lib/sound";

/** Under this, the clock warns you once. */
const HURRY_MS = 30_000;
/** Under this, it alarms, ticks every second and shows tenths. */
const LOW_MS = 10_000;
/** Back above a warning by this much (an increment, say), and it can warn again. */
const REARM_MS = 5_000;

function format(ms: number): string {
  const tenths = Math.floor(ms / 100);
  const seconds = Math.floor(tenths / 10);
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return ms < LOW_MS ? `${clock}.${tenths % 10}` : clock;
}

interface Props {
  ms: number;
  running: boolean;
  /** Your own clock: warn with sounds, and around the board, when it runs low. */
  warn: boolean;
}

/** Counts down locally from the last server value. Writes to the DOM directly to avoid re-rendering. */
export function Clock({ ms, running, warn }: Props) {
  const element = useRef<HTMLTimeElement>(null);
  const warned = useRef({ hurry: false, low: false, second: Infinity });

  useEffect(() => {
    const time = element.current!;
    const game = time.closest<HTMLElement>(".game");
    const startedAt = performance.now();
    const said = warned.current;
    const draw = () => {
      const left = Math.max(0, running ? ms - (performance.now() - startedAt) : ms);
      time.textContent = format(left);
      time.classList.toggle("hurry", left < HURRY_MS && left >= LOW_MS);
      time.classList.toggle("low", left < LOW_MS);
      if (!warn) return;
      if (left > HURRY_MS + REARM_MS) said.hurry = false;
      if (left > LOW_MS + REARM_MS) said.low = false;
      if (!running) return;
      // The board feels it too, while you're the one on the clock.
      if (game) game.dataset.pressure = left < LOW_MS ? "low" : left < HURRY_MS ? "hurry" : "";
      if (left < LOW_MS) {
        if (!said.low) {
          said.low = true;
          said.second = Math.ceil(left / 1000);
          playSound("lowTime");
        } else if (left > 0 && Math.ceil(left / 1000) < said.second) {
          said.second = Math.ceil(left / 1000);
          playSound("tick");
        }
      } else if (left < HURRY_MS && !said.hurry) {
        said.hurry = true;
        playSound("hurry");
      }
    };
    draw();
    if (!running) return;
    const timer = setInterval(draw, 50);
    return () => {
      clearInterval(timer);
      if (warn && game) game.dataset.pressure = "";
    };
  }, [ms, running, warn]);

  return <time ref={element} role="timer" className={`clock ${running ? "running" : ""}`} />;
}
