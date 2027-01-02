/** How big the game server runs: shared by the website, which sizes it, and the admin page, which shows and sets it. */

/**
 * Load-tested on Sandbox: 2,000 games at once, a move every 2 seconds each, used 2.8 of 4 vCPUs with 0.5% of
 * effects late, because searches go quicker while the engines are swamped. 8 vCPUs is the room for more.
 */
export const SIZES = [1, 2, 4, 8] as const;
export type Size = (typeof SIZES)[number];
/** What the admin picked: a fixed size, or "auto" to follow the load. */
export type SizeSetting = Size | "auto";
/** Auto keeps the busiest minute at no more than this share of the cores, so a rush has room. */
const HEADROOM = 0.6;

/** The smallest size that would have run the busiest minute of the last session with room to spare. */
export const autoSize = (peakCores: number): Size => SIZES.find((size) => peakCores <= size * HEADROOM) ?? 8;

/** How big to wake: the admin's size, or for auto one fitted to the last session's load, if there was any. */
export const sizeFor = (setting: SizeSetting, peak: number | null, current: number): number => (setting !== "auto" ? setting : peak === null ? current : autoSize(peak));

/** Kept on the machine itself, as tags: the admin's setting, and the busiest minute this session. */
export function readScale(tags: Record<string, string> | undefined): { setting: SizeSetting; peak: number | null } {
  const fixed = Number(tags?.scale);
  const peak = Number(tags?.peak);
  return { setting: SIZES.includes(fixed as Size) ? (fixed as Size) : "auto", peak: tags?.peak !== undefined && Number.isFinite(peak) ? peak : null };
}

export interface ScaleState {
  setting: SizeSetting;
  /** What it's running at, or last ran at. */
  vcpus: number;
  /** The size the next wake will pick. */
  next: number;
  /** The busiest minute this session, in cores. */
  peak: number | null;
  awake: boolean;
}
