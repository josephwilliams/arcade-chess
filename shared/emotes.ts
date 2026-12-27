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
