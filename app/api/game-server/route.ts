import { clerkClient } from "@clerk/nextjs/server";
import * as Sentry from "@sentry/nextjs";
import { recordReport, wakeGameServer } from "@/lib/gameServer";
import { forbidden, fromThisSite } from "@/lib/http";
import { readServerReport } from "@/lib/pass";
import { SITE_URL } from "@/lib/site";
import { notify } from "@/lib/tinyowl";

export const maxDuration = 60;

/** Shared by everyone on this instance, so a busy minute makes one lookup. */
let current: { url: Promise<string>; until: number } | null = null;
/** When this instance last told the owner the server was down: once every half hour is enough. */
let toldDown = 0;

/** Wakes the game server if it's asleep, keeps it awake, and says where it is. */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return forbidden();
  if (!process.env.VERCEL) return Response.json({ url: null });
  // The game server's own keep-awake says how busy it's been.
  const header = request.headers.get("x-load");
  const report = header ? await readServerReport(header) : null;
  if (report) {
    const accounts = await clerkClient()
      .then((clerk) => clerk.users.getCount())
      .catch(() => null);
    await recordReport(report, accounts).catch((error) => console.warn("Could not record the report:", error.message));
  }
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
    if (Date.now() - toldDown > 30 * 60_000) {
      toldDown = Date.now();
      await notify("game server is down", `Visitors can't play online. ${error instanceof Error ? error.message : String(error)}`);
    }
    return Response.json({ error: "The game server isn't ready" }, { status: 503 });
  }
}
