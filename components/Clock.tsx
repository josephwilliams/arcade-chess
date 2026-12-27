"use client";

import { useEffect, useRef } from "react";
import { playSound } from "@/lib/sound";

const LOW_MS = 10_000;

function format(ms: number): string {
  const tenths = Math.floor(ms / 100);
  const seconds = Math.floor(tenths / 10);
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return ms < LOW_MS ? `${clock}.${tenths % 10}` : clock;
}

interface Props {
  ms: number;
  running: boolean;
  /** Warn with a sound when this clock runs low. */
  warn: boolean;
}

/** Counts down locally from the last server value. Writes to the DOM directly to avoid re-rendering. */
export function Clock({ ms, running, warn }: Props) {
  const element = useRef<HTMLTimeElement>(null);
  const warned = useRef(false);

  useEffect(() => {
    const time = element.current!;
    const startedAt = performance.now();
    const draw = () => {
      const left = Math.max(0, running ? ms - (performance.now() - startedAt) : ms);
      time.textContent = format(left);
      time.classList.toggle("low", left < LOW_MS);
      if (warn && running && left < LOW_MS && !warned.current) {
        warned.current = true;
        playSound("lowTime");
      }
    };
    draw();
    if (!running) return;
    const timer = setInterval(draw, 50);
    return () => clearInterval(timer);
  }, [ms, running, warn]);

  return <time ref={element} role="timer" className={`clock ${running ? "running" : ""}`} />;
}
