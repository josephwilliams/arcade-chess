import type { CSSProperties } from "react";
import { PixelEmoji } from "./PixelEmoji";

export interface Drop {
  key: number;
  emoji: string;
  /** Thrown food crosses the board towards this edge and splats. Without it, the emoji falls from the top. */
  towards?: "top" | "bottom";
  /** Share of the board's width from the left, in percent. */
  x: number;
  size: number;
  delayMs: number;
  spin: number;
}

const between = (low: number, high: number) => low + Math.random() * (high - low);

export const rain = (emoji: string, count: number, nextKey: () => number): Drop[] =>
  Array.from({ length: count }, (_, i) => ({
    key: nextKey(),
    emoji,
    x: ((i + between(0.2, 0.8)) / count) * 100,
    size: between(8, 13),
    delayMs: between(0, 450),
    spin: between(-70, 70),
  }));

export const lob = (emoji: string, towards: "top" | "bottom", key: number): Drop =>
  ({ key, emoji, towards, x: between(25, 75), size: 20, delayMs: 0, spin: 0 });

/** Emojis passing over the board. They never block a click. */
export function EmojiRain({ drops }: { drops: Drop[] }) {
  return (
    <div className="rain" aria-hidden>
      {drops.map(({ key, emoji, towards, x, size, delayMs, spin }) => (
        <span
          key={key}
          className={towards ? `lob ${towards}` : ""}
          style={{ left: `${x}%`, fontSize: `${size}cqw`, animationDelay: `${delayMs}ms`, "--spin": `${spin}deg` } as CSSProperties}
        >
          {towards ? <PixelEmoji>{emoji}</PixelEmoji> : emoji}
        </span>
      ))}
    </div>
  );
}
