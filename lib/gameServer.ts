import type { Sandbox } from "@vercel/sandbox";
import { SENTRY_DSN } from "./sentry";

/** The hosted game server: one Vercel Sandbox, because every game has to live in the same process. */
export const SANDBOX = "game-server";
export const PORT = 3001;
export const HOME = "/vercel";
/**
 * Load-tested on Sandbox: 2,000 games at once, a move every 2 seconds each, used 2.8 of 4 vCPUs with 0.5% of
 * effects late, because searches go quicker while the engines are swamped. 8 vCPUs is the room for more.
 */
export const VCPUS = 4;
/** It sleeps this long after the last connection, and its disk is saved. */
export const AWAKE_MS = 15 * 60_000;

/** A WebSocket server answers a plain request with "426 Upgrade Required". */
async function isUp(sandbox: Sandbox) {
  const response = await fetch(sandbox.domain(PORT), { signal: AbortSignal.timeout(2_000) }).catch(() => null);
  return response?.status === 426;
}

/** Wakes the machine and starts the server on it, if needed. Returns where to connect. */
export async function startGameServer(sandbox: Sandbox, siteUrl: string): Promise<string> {
  if (sandbox.status !== "running" || !(await isUp(sandbox))) {
    // If two visitors get here together the second copy finds the port taken and exits.
    await sandbox.runCommand({
      cmd: "node",
      args: ["server.mjs"],
      cwd: HOME,
      detached: true,
      env: {
        NODE_ENV: "production",
        PORT: String(PORT),
        STOCKFISH_PATH: `${HOME}/stockfish`,
        DATABASE_PATH: `${HOME}/data/arcade.db`,
        // The old address too, for tabs still open on it; it redirects here now.
        ALLOWED_ORIGINS: [siteUrl, "https://arcade-chess-sigma.vercel.app"].join(","),
        KEEP_AWAKE_URL: `${siteUrl}/api/game-server`,
        SENTRY_DSN: SENTRY_DSN.server,
        SENTRY_ENVIRONMENT: process.env.VERCEL_ENV ?? "production",
        // Shared with the website, which signs players' passes with it.
        ...(process.env.PLAYER_PASS_SECRET && { PLAYER_PASS_SECRET: process.env.PLAYER_PASS_SECRET }),
      },
    });
    for (let tries = 0; !(await isUp(sandbox)); tries++) {
      if (tries === 40) throw new Error("The game server did not start");
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  const left = (sandbox.expiresAt?.getTime() ?? 0) - Date.now();
  // Fails once a machine has been up for a day. It then stops when its time runs out, and the next visitor restarts it.
  if (left < AWAKE_MS - 60_000) await sandbox.extendTimeout(AWAKE_MS - left).catch((error) => console.warn("Could not extend:", error.message));
  return sandbox.domain(PORT).replace(/^http/, "ws");
}

/** Wakes the hosted game server, from the website. */
export async function wakeGameServer(siteUrl: string): Promise<string> {
  // Loaded here because it needs a newer Node than local development does.
  const { Sandbox } = await import("@vercel/sandbox");
  return startGameServer(await Sandbox.get({ name: SANDBOX }), siteUrl);
}
