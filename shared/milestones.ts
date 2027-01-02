/** Round numbers worth a ping to the owner's phone. */
export const MILESTONES = [10, 25, 50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000];

/** The biggest milestone passed going from `before` to `now`, or null. */
export const passed = (before: number, now: number): number | null => [...MILESTONES].reverse().find((m) => before < m && m <= now) ?? null;

export const COUNTS = ["playing", "games", "accounts"] as const;
export type Count = (typeof COUNTS)[number];

/** The milestones already announced, kept in one tag on the game server's machine: "playing:50,games:250,accounts:10". */
export function readSeen(tag: string | undefined): Record<Count, number> {
  const seen = { playing: 0, games: 0, accounts: 0 };
  for (const part of tag?.split(",") ?? []) {
    const [key, value] = part.split(":");
    if ((COUNTS as readonly string[]).includes(key) && Number.isFinite(Number(value))) seen[key as Count] = Number(value);
  }
  return seen;
}

export const writeSeen = (seen: Record<Count, number>) => COUNTS.map((key) => `${key}:${seen[key]}`).join(",");
