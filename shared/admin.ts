/** What the game server tells the admin dashboard. Counts only: no tokens, no seats. */
export interface ServerStats {
  at: number;
  players: { total: number; members: number; guests: number; ranked: number };
  games: {
    total: number;
    /** The last 30 days, oldest first, as YYYY-MM-DD in UTC. */
    byDay: { day: string; people: number; bots: number }[];
    byReason: Record<string, number>;
    byTimeControl: Record<string, number>;
    recent: { id: string; endedAt: number; white: string; black: string; winner: string | null; reason: string; timeControl: string; moves: number }[];
  };
  /** Ranked ratings, by time control, for the rank histogram. */
  ratings: Record<string, number[]>;
  badges: { id: string; players: number }[];
  live: { connections: number; playing: number; waiting: number; seeking: number; bots: number; people: number };
  engines: { size: number; busy: number; queued: number; searches: number; quick: number };
  process: { uptimeS: number; rssMb: number; heapMb: number; cpuPercent: number; load: number[]; cpus: number; dbMb: number };
  /** Time awake and CPU used, per UTC day, for the last 30 days: what the host bills. */
  usage: { day: string; awakeMin: number; cpuMin: number }[];
}
