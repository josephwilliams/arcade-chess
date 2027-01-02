import type { Sandbox } from "@vercel/sandbox";
import { readScale, sizeFor, type ScaleState, type Size, type SizeSetting } from "../shared/scale";
import { passed, readSeen, writeSeen, type Count } from "../shared/milestones";
import type { ServerReport } from "./pass";
import { SENTRY_DSN } from "./sentry";
import { notify } from "./tinyowl";

/** The hosted game server: one Vercel Sandbox, because every game has to live in the same process. */
export const SANDBOX = "game-server";
export const PORT = 3001;
export const HOME = "/vercel";
/** The size a brand-new machine starts at, before there's any load to go on. */
export const VCPUS: Size = 2;
/** It sleeps this long after the last connection, and its disk is saved. */
export const AWAKE_MS = 15 * 60_000;
const DATABASE = `${HOME}/data/arcade.db`;
/** The database only changes while the server is awake, so while it is, a copy goes to Blob at most this often. */
const BACKUP_MS = 60 * 60_000;

/** A WebSocket server answers a plain request with "426 Upgrade Required". */
async function isUp(sandbox: Sandbox) {
  const response = await fetch(sandbox.domain(PORT), { signal: AbortSignal.timeout(2_000) }).catch(() => null);
  return response?.status === 426;
}

/** Wakes the machine and starts the server on it, if needed. Returns where to connect. */
export async function startGameServer(sandbox: Sandbox, siteUrl: string): Promise<string> {
  // Asleep, it can change size: a running machine keeps its size until its next session.
  if (sandbox.status !== "running") {
    const { setting, peak } = readScale(sandbox.tags);
    const was = sandbox.vcpus ?? VCPUS;
    const size = sizeFor(setting, peak, was);
    // Each session measures its own busiest minute, for the next wake to go by.
    await sandbox.update({ ...(size !== was && { resources: { vcpus: size } }), tags: { ...sandbox.tags, peak: "0" } });
    // Bigger costs more, so the owner hears about it. Smaller is the point of auto, and goes unsaid.
    if (size > was) {
      void notify(
        `game server woke at ${size} vCPUs`,
        setting === "auto" ? `Up from ${was}: the last session's busiest minute used ${peak} cores.` : `Up from ${was}, as set on the admin page.`,
      );
    }
  }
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
        DATABASE_PATH: DATABASE,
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

const gameServer = async () => {
  const { Sandbox } = await import("@vercel/sandbox");
  return Sandbox.get({ name: SANDBOX });
};

/** Past this share of its cores for a minute, the server is running hot and the owner hears about it, once a session. */
const HOT = 0.8;
const NAMES: Record<Count, string> = { playing: "people playing at once", games: "games played", accounts: "accounts" };

/**
 * Keeps the busiest minute the game server has reported this session, for auto to size the next one by, and tells the
 * owner when it runs hot or passes a milestone. Backs up the database, once an hour at most. All of it lives in the
 * machine's tags (it allows five: scale, peak, seen and backup), so the website needs no database of its own.
 */
export async function recordReport({ load, playing, games }: ServerReport, accounts: number | null) {
  const sandbox = await gameServer();
  const tags = { ...sandbox.tags };
  const alerts: [string, string][] = [];
  const peak = readScale(tags).peak ?? 0;
  const cores = sandbox.vcpus ?? VCPUS;
  if (load > peak) {
    tags.peak = load.toFixed(2);
    if (load > cores * HOT && peak <= cores * HOT) {
      alerts.push([
        "game server running hot",
        `Its busiest minute used ${load.toFixed(1)} of ${cores} vCPUs.${readScale(tags).setting === "auto" ? " Auto will wake it bigger next time;" : ""} To resize now, use the admin page.`,
      ]);
    }
  }
  const seen = readSeen(tags.seen);
  for (const [key, count] of [["playing", playing], ["games", games], ["accounts", accounts]] as const) {
    const milestone = count === null ? null : passed(seen[key], count);
    if (milestone === null) continue;
    seen[key] = milestone;
    alerts.push([`${milestone.toLocaleString("en")} ${NAMES[key]}`, `Now ${count!.toLocaleString("en")}.`]);
  }
  tags.seen = writeSeen(seen);
  if (Date.now() - Number(tags.backup ?? 0) > BACKUP_MS) {
    // Stamped even when it fails, so a broken backup is retried, and told of, once an hour rather than every report.
    tags.backup = String(Date.now());
    await backUp(sandbox).catch((error) => alerts.push(["backup failed", `The database wasn't copied: ${error.message}`]));
  }
  if (JSON.stringify(tags) !== JSON.stringify(sandbox.tags ?? {})) await sandbox.update({ tags });
  await Promise.all(alerts.map(([title, body]) => notify(title, body)));
}

/**
 * Copies the database, whole and consistent even mid-game, to private Blob: a file a day, holding the day's last copy,
 * kept for good. To restore one, stop the server and put it back at DATABASE.
 */
async function backUp(sandbox: Sandbox) {
  const copy = "/tmp/backup.db";
  const script = `require("fs").rmSync("${copy}",{force:true});new (require("node:sqlite").DatabaseSync)("${DATABASE}").exec("VACUUM INTO '${copy}'")`;
  const made = await sandbox.runCommand({ cmd: "node", args: ["-e", script] });
  if (made.exitCode !== 0) throw new Error((await made.stderr()).trim() || `exit ${made.exitCode}`);
  const bytes = await sandbox.readFileToBuffer({ path: copy });
  if (!bytes) throw new Error("the copy wasn't there to read");
  const { put } = await import("@vercel/blob");
  await put(`backups/arcade-${new Date().toISOString().slice(0, 10)}.db`, bytes, {
    access: "private",
    allowOverwrite: true,
    contentType: "application/vnd.sqlite3",
  });
}

export async function scaleState(): Promise<ScaleState> {
  const sandbox = await gameServer();
  const { setting, peak } = readScale(sandbox.tags);
  const vcpus = sandbox.vcpus ?? VCPUS;
  return { setting, vcpus, next: sizeFor(setting, peak, vcpus), peak, awake: sandbox.status === "running" };
}

/**
 * Saves the admin's size. It takes effect at the next wake, or now with `restart`: the server is stopped the way a
 * deploy stops it, so games still going are called off and kept, then woken at the new size.
 */
export async function setScale(setting: SizeSetting, restart: boolean, siteUrl: string): Promise<ScaleState> {
  let sandbox = await gameServer();
  await sandbox.update({ tags: { ...sandbox.tags, scale: String(setting) } });
  if (restart) {
    if (sandbox.status === "running") {
      await sandbox.runCommand({ cmd: "bash", args: ["-c", "pkill -f '[s]erver.mjs' || true; while pgrep -f '[s]erver.mjs' >/dev/null; do sleep 0.1; done"] });
      await sandbox.stop();
    }
    sandbox = await gameServer();
    await startGameServer(sandbox, siteUrl);
  }
  return scaleState();
}
