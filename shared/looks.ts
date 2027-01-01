/** How the board and pieces look, for whoever is looking. Members pick a board and piece colours; anyone can pick crisp pieces. */

export interface Choice {
  id: string;
  name: string;
}

/** Squares: light, then dark. The first is the one everyone starts with. */
export const BOARDS = [
  { id: "arcade", name: "Arcade", light: "#cfd9f7", dark: "#5a6fc4" },
  { id: "wood", name: "Wood", light: "#f0d9b5", dark: "#b58863" },
  { id: "mint", name: "Mint", light: "#e3f4e1", dark: "#6fa97a" },
  { id: "grape", name: "Grape", light: "#e6dcff", dark: "#7f63c9" },
  { id: "candy", name: "Candy", light: "#ffe0ef", dark: "#e0679f" },
  { id: "slate", name: "Slate", light: "#d5d9e0", dark: "#6b7386" },
  { id: "night", name: "Night", light: "#3a3f7a", dark: "#1c1f4a" },
] as const satisfies (Choice & { light: string; dark: string })[];

/** Pixel art, or smooth vector pieces for anyone who finds the pixels hard to read. */
export const PIECE_SETS = [
  { id: "pixel", name: "Pixel" },
  { id: "crisp", name: "Crisp" },
] as const satisfies Choice[];

/**
 * Piece colours: each side's pieces are redrawn from dark to light in its own colours, outline, body, shine.
 * Classic leaves them as drawn.
 */
export const TINTS = [
  { id: "classic", name: "Classic" },
  { id: "arcade", name: "Blue and red", white: ["#0a1240", "#4f8bff", "#d8e6ff"], black: ["#1a0208", "#c0182f", "#ff9aa8"] },
  { id: "royal", name: "Gold and violet", white: ["#2a1a00", "#e0a800", "#fff3b8"], black: ["#0e0420", "#5b2a9e", "#c8a8ff"] },
  { id: "neon", name: "Neon", white: ["#00262b", "#2fe6ff", "#e6fdff"], black: ["#2b0024", "#ff3fc8", "#ffd1f3"] },
  { id: "forest", name: "Moss and clay", white: ["#0d2410", "#7fd36b", "#eaffdf"], black: ["#2a0f02", "#b5551d", "#ffc59a"] },
] as const satisfies (Choice & { white?: readonly string[]; black?: readonly string[] })[];

export type BoardId = (typeof BOARDS)[number]["id"];
export type PieceSetId = (typeof PIECE_SETS)[number]["id"];
export type TintId = (typeof TINTS)[number]["id"];

export interface Looks {
  board: BoardId;
  pieces: PieceSetId;
  tint: TintId;
}
export type LookKind = keyof Looks;

export const DEFAULT_LOOKS: Looks = { board: "arcade", pieces: "pixel", tint: "classic" };
export const LOOK_CHOICES: Record<LookKind, readonly Choice[]> = { board: BOARDS, pieces: PIECE_SETS, tint: TINTS };
/** Only crisp pieces are for everyone: they're for reading the board, not for show. */
export const MEMBERS_ONLY: Record<LookKind, boolean> = { board: true, pieces: false, tint: true };

export const isLook = (kind: unknown, id: unknown): kind is LookKind =>
  typeof kind === "string" && Object.hasOwn(LOOK_CHOICES, kind) && LOOK_CHOICES[kind as LookKind].some((choice) => choice.id === id);
