import type { PlayerInfo } from "@/shared/protocol";

const KEY = "arcade-chess-bot";
const listeners = new Set<() => void>();

/** Keeps this player's own look, so the header can show it without waking the game server. */
export function rememberBot({ bot, goo, hat }: PlayerInfo) {
  const look = JSON.stringify({ bot, goo, hat });
  if (look === localStorage.getItem(KEY)) return;
  localStorage.setItem(KEY, look);
  listeners.forEach((listener) => listener());
}
/** As saved: JSON, or null for a newcomer. */
export const savedBot = () => localStorage.getItem(KEY);
export function onBotChange(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
