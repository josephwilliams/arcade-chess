/** Ranks, in place of bare ratings: tiers of three divisions, then Arcade Legend at 2900. Ratings still decide them. */

export interface Tier {
  id: string;
  name: string;
  /** Outline, shade, body, shine, then the gem's two colours. */
  colors: readonly [string, string, string, string, string, string];
  /** Which pixel emblem it wears (lib/emblems.ts). */
  shape: "shield" | "winged" | "gem" | "crowned" | "planet" | "eye" | "star";
  /** Rating points per division, if not the usual. */
  step?: number;
}

export const TIERS: readonly Tier[] = [
  { id: "bronze", name: "Bronze", colors: ["#2a1306", "#7a4420", "#c0793f", "#f0b98a", "#ffe08a", "#fff6d6"], shape: "shield" },
  { id: "silver", name: "Silver", colors: ["#1a1d4a", "#6d7893", "#b9c3d6", "#eef2fa", "#1f6bff", "#9cc0ff"], shape: "shield" },
  { id: "gold", name: "Gold", colors: ["#2a1a00", "#b07a00", "#ffc928", "#fff0a0", "#e3173a", "#ff9aa8"], shape: "winged" },
  { id: "platinum", name: "Platinum", colors: ["#062a27", "#2b8f86", "#5fe3d0", "#d6fff8", "#ffffff", "#ffffff"], shape: "winged" },
  { id: "diamond", name: "Diamond", colors: ["#071a3d", "#2657b8", "#5aa8ff", "#d8ecff", "#ffffff", "#ffffff"], shape: "gem" },
  { id: "master", name: "Master", colors: ["#1c0838", "#6a2fb8", "#b36bff", "#ecd6ff", "#ffd400", "#fff3b8"], shape: "crowned" },
  { id: "grandmaster", name: "Grandmaster", colors: ["#300610", "#a3162f", "#ff4d6d", "#ffd1da", "#ffd400", "#fff3b8"], shape: "crowned" },
  { id: "astral", name: "Astral", colors: ["#0a0426", "#3b1c8c", "#6a3dff", "#c7b8ff", "#36e0ff", "#e0fbff"], shape: "planet" },
  { id: "ethereal", name: "Ethereal", colors: ["#2a1440", "#b77ee0", "#f0c8ff", "#ffffff", "#6fffe9", "#ffffff"], shape: "eye", step: 100 },
  { id: "legend", name: "Arcade Legend", colors: ["#1a1400", "#e08a00", "#ffd400", "#fff8c8", "#ff4dd2", "#ffd1f3"], shape: "star" },
];

/** Where Bronze II starts, and how far apart divisions usually are. New players, at 1200, start halfway through Gold I, so one loss doesn't drop them. */
const FIRST = 760;
/** How many places the leaderboard shows, and so how many Arcade Legends carry their number. */
export const NUMBERED = 100;
const STEP = 80;
const DIVISIONS = 3;

export interface Rank {
  tier: Tier;
  /** 1 to 3, or 0 for Arcade Legend, which has none. */
  division: number;
  name: string;
  /** The ratings this rank runs from and to. Null `to` at the top. */
  from: number;
  to: number | null;
  /** How far through this rank, from 0 to 1. Always full at the top. */
  progress: number;
  /** 0 for Bronze I, up to the top. */
  level: number;
}

const ROMAN = ["", "I", "II", "III"];

/** Every rank, lowest first: three divisions a tier, and one Arcade Legend at the top. */
export const RANKS: readonly Omit<Rank, "progress">[] = (() => {
  const ranks: Omit<Rank, "progress">[] = [];
  let from = FIRST - STEP;
  for (const tier of TIERS.slice(0, -1)) {
    for (let division = 1; division <= DIVISIONS; division++) {
      const to = from + (tier.step ?? STEP);
      ranks.push({ tier, division, name: `${tier.name} ${ROMAN[division]}`, from: ranks.length ? from : 0, to, level: ranks.length });
      from = to;
    }
  }
  const top = TIERS[TIERS.length - 1];
  ranks.push({ tier: top, division: 0, name: top.name, from, to: null, level: ranks.length });
  return ranks;
})();

export function rankOf(rating: number): Rank {
  const rank = RANKS.findLast(({ from }) => rating >= from) ?? RANKS[0];
  // Bronze I has no floor; its bar measures a division's worth below Bronze II.
  const bottom = rank.level === 0 ? FIRST - STEP : rank.from;
  const progress = rank.to === null ? 1 : Math.max(0, Math.min(1, (rating - bottom) / (rank.to - bottom)));
  return { ...rank, progress };
}

/** The place a top-100 Arcade Legend carries, or null for everyone else. */
export const numberedPlace = (rank: Pick<Rank, "tier">, place?: number) => (rank.tier.id === "legend" && place && place <= NUMBERED ? place : null);

/** A rank's name, with a top-100 Legend's place after it. */
export const rankLabel = (rank: Rank, place?: number) => (numberedPlace(rank, place) ? `${rank.name} #${place}` : rank.name);

/** What's left to climb, in words. */
export const toNext = (rank: Rank, rating: number) => (rank.to === null ? "The top of the ladder" : `${rank.to - rating} to ${RANKS[rank.level + 1].name}`);

/**
 * The after-game bar, step by step: the rank shown and how full its bar is. Crossing into another rank, it runs to the
 * end, the rank swaps with the bar at the other end, then it carries on.
 */
export function progressSteps(before: number, after: number): { rank: Rank; progress: number }[] {
  const from = rankOf(before);
  const to = rankOf(after);
  const moved = to.level - from.level;
  const steps = [{ rank: from, progress: from.progress }];
  if (moved) steps.push({ rank: from, progress: moved > 0 ? 1 : 0 }, { rank: to, progress: moved > 0 ? 0 : 1 });
  steps.push({ rank: to, progress: to.progress });
  return steps;
}
