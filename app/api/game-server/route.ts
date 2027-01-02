import * as Sentry from "@sentry/nextjs";
import { recordLoad, wakeGameServer } from "@/lib/gameServer";
import { forbidden, fromThisSite } from "@/lib/http";
import { readLoadReport } from "@/lib/pass";
import { SITE_URL } from "@/lib/site";

export const maxDuration = 60;

/** Shared by everyone on this instance, so a busy minute makes one lookup. */
let current: { url: Promise<string>; until: number } | null = null;

/** Wakes the game server if it's asleep, keeps it awake, and says where it is. */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return forbidden();
  if (!process.env.VERCEL) return Response.json({ url: null });
  // The game server's own keep-awake says how busy it's been.
  const report = request.headers.get("x-load");
  const cores = report ? await readLoadReport(report) : null;
  if (cores !== null) await recordLoad(cores).catch((error) => console.warn("Could not record the load:", error.message));
  if (!current || Date.now() > current.until) {
    current = { url: wakeGameServer(SITE_URL), until: Infinity };
    const mine = current;
    mine.url.then(
      () => (mine.until = Date.now() + 20_000),
      () => (mine.until = 0),
    );
  }
  try {
    return Response.json({ url: await current.url }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    // Sentry emails on a new issue: this is the alert that the game server is down.
    Sentry.captureException(error, { tags: { alert: "game-server-down" } });
    console.error("Game server unavailable:", error);
    return Response.json({ error: "The game server isn't ready" }, { status: 503 });
  }
}
