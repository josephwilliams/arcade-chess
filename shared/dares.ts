import { hash } from "../lib/random";

export interface Dare {
  id: string;
  text: string;
  /** A badge to earn during the game. */
  feat: string;
  /** Whether the game must also be won. */
  win: boolean;
}

const win = (feat: string, text: string): Dare => ({ id: `dare:${feat}`, text, feat, win: true });
const pull = (feat: string, text: string): Dare => ({ id: `dare:${feat}`, text, feat, win: false });

export const DARES: Dare[] = [
  win("bongcloud", "Win after playing the Bongcloud"),
  win("queen-s-day-out", "Win after bringing your queen out in your first two moves"),
  win("cavalry-first", "Win after opening with both knights"),
  win("pawn-parade", "Win after making your first five moves with pawns"),
  win("knight-on-the-rim", "Win with a knight on the rim, whatever your teacher said"),
  win("horse-in-the-corner", "Win after sending a knight to the corner to think about what it's done"),
  win("never-mind", "Win after putting a piece straight back where it came from"),
  win("rights-revoked", "Win after moving your king instead of castling"),
  win("exchange-sacrifice", "Win after giving up a rook for a knight or bishop"),
  win("going-for-a-walk", "Win after walking your king to the fourth rank"),
  win("one-man-army", "Win after moving the same piece five times in a row"),
  win("triple-stack", "Win with tripled pawns. Ugly counts"),
  win("long-castle", "Win after castling queenside"),
  win("double-fianchetto", "Win with both bishops tucked in the corners"),
  win("center-stage", "Win after taking the center with two pawns"),
  win("early-divorce", "Win after trading queens by move ten"),
  win("comeback-kid", "Win from five points down"),
  win("quick-work", "Mate by move twenty"),
  pull("holy-hell", "Capture en passant"),
  pull("knight-fork", "Fork two pieces with a knight"),
  pull("giant-killer", "Take a queen with a pawn"),
  pull("pawn-check", "Give check with a pawn"),
  pull("double-check", "Give a double check"),
  pull("stalker", "Give check three moves in a row"),
  pull("quad-combo", "Land the fourth capture in a row"),
  pull("hands-on-king", "Capture something with your king. Personally"),
  pull("pawn-diamond", "Arrange four pawns in a diamond"),
  pull("level-up", "Promote a pawn"),
  pull("rook-lift", "Swing a rook up to your third rank"),
  pull("horse-thief", "Take both enemy knights"),
  pull("ghost-town", "Empty your back rank while you still have ten pieces"),
];

/** Days run on UTC, so everyone gets the same dare. */
export const today = (now = Date.now()) => Math.floor(now / 86_400_000);
export function dareFor(day: number): Dare {
  // Goes through the whole list in a shuffled order before repeating.
  const round = Math.floor(day / DARES.length);
  const order = [...DARES].sort((a, b) => hash(a.id + round) - hash(b.id + round));
  return order[day % DARES.length];
}

/** Daily dares done in a row, and the weapon each run earns: a week is a start, a year is a wizard. */
export const DARE_RUNS = [
  { days: 7, badge: "no-fear", title: "No fear", weapon: "short-sword", name: "Short sword" },
  { days: 30, badge: "iron-will", title: "Iron will", weapon: "spear", name: "Spear" },
  { days: 365, badge: "year-of-dares", title: "A year of dares", weapon: "staff", name: "Wizard’s staff" },
] as const;
export type DareRun = (typeof DARE_RUNS)[number];
export const dareRunHow = (days: number) => `Do the daily dare ${days} days running`;
/** The next weapon a run of `streak` days is heading for, or none once it has them all. */
export const nextDareRun = (streak: number): DareRun | undefined => DARE_RUNS.find(({ days }) => days > streak);

