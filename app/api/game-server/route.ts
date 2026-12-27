import { SANDBOX, startGameServer } from "@/lib/gameServer";
import { SITE_URL } from "@/lib/site";

export const maxDuration = 60;

/** Shared by everyone on this instance, so a busy minute makes one lookup. */
let current: { url: Promise<string>; until: number } | null = null;

async function wake() {
  // Loaded here because it needs a newer Node than local development does.
  const { Sandbox } = await import("@vercel/sandbox");
  return startGameServer(await Sandbox.get({ name: SANDBOX }), SITE_URL);
}

/** Wakes the game server if it's asleep, keeps it awake, and says where it is. */
export async function POST() {
  if (!process.env.VERCEL) return Response.json({ url: null });
  if (!current || Date.now() > current.until) {
    current = { url: wake(), until: Infinity };
    const mine = current;
    mine.url.then(
      () => (mine.until = Date.now() + 20_000),
      () => (mine.until = 0),
    );
  }
  try {
    return Response.json({ url: await current.url }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Game server unavailable:", error);
    return Response.json({ error: "The game server isn't ready" }, { status: 503 });
  }
}
