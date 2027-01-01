import type { Mood } from "../lib/pixelbot";

export interface Emote {
  emoji: string;
  /** What the bot says with it. */
  text: string;
  mood: Mood;
}

export const EMOTES = {
  laugh: { emoji: "😂", text: "LMAOOO", mood: "laugh" },
  cry: { emoji: "😭", text: "NOOOOO", mood: "cry" },
  clown: { emoji: "🤡", text: "Clown move", mood: "laugh" },
  skull: { emoji: "💀", text: "I'm dead", mood: "sleep" },
  yawn: { emoji: "🥱", text: "Any day now", mood: "sleep" },
  violin: { emoji: "🎻", text: "So sad. Anyway", mood: "float" },
  chicken: { emoji: "🐔", text: "Bok bok bok", mood: "dance" },
  salt: { emoji: "🧂", text: "You dropped this", mood: "laugh" },
  eyes: { emoji: "👀", text: "You sure?", mood: "float" },
  grave: { emoji: "🪦", text: "Here lies your queen", mood: "cry" },
  sweat: { emoji: "😰", text: "This is fine", mood: "panic" },
  flex: { emoji: "💪", text: "Too easy", mood: "dance" },
  snack: { emoji: "🍿", text: "Oh this is good", mood: "float" },
  gg: { emoji: "🤝", text: "GG", mood: "dance" },
} satisfies Record<string, Emote>;
export type EmoteId = keyof typeof EMOTES;

/** Thrown at a player's bot. */
export const THROWABLES = { tomato: "🍅", pie: "🥧", fish: "🐟", poop: "💩" };
export type ThrowId = keyof typeof THROWABLES;

/** Taunts come in bursts: a short gap between each, and at most a few in a while, so nobody can be spammed. */
export const TAUNT_GAP_MS = 500;
export const TAUNT_BURST = 4;
export const TAUNT_WINDOW_MS = 15_000;

/** How long until the next taunt may go, given when the recent ones went, oldest first. 0 is now. */
export function tauntWait(sent: readonly number[], now: number): number {
  const last = sent.at(-1);
  const gap = last === undefined ? 0 : last + TAUNT_GAP_MS - now;
  const recent = sent.filter((at) => now - at < TAUNT_WINDOW_MS);
  const full = recent.length >= TAUNT_BURST ? recent[recent.length - TAUNT_BURST]! + TAUNT_WINDOW_MS - now : 0;
  return Math.max(0, gap, full);
}

/** The taunts that still count, with one more sent now. */
export const tauntSent = (sent: readonly number[], now: number): number[] => [...sent.filter((at) => now - at < TAUNT_WINDOW_MS), now].slice(-TAUNT_BURST);
