/**
 * Puts the current game server on its Vercel Sandbox. Games in progress are lost; profiles are kept.
 *
 *   vercel env pull .env.local --environment development
 *   pnpm deploy:server https://arcadechess.org
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Sandbox } from "@vercel/sandbox";
import { AWAKE_MS, HOME, PORT, SANDBOX, startGameServer, VCPUS } from "../lib/gameServer";

const siteUrl = process.argv[2];
if (!siteUrl?.startsWith("https://")) throw new Error("Usage: pnpm deploy:server <site URL>");

const STOCKFISH = {
  name: "stockfish-linux-x86-64-universal",
  sha256: "9defc0d4e55d49c65a6d042f3e571a39fcea499ade6dbe741b53b8c65e03611f",
};


const out = mkdtempSync(join(tmpdir(), "arcade-chess-server-"));
const bundle = join(out, "server.mjs");
execFileSync("node_modules/.bin/esbuild", [
  "server/index.ts", "--bundle", "--platform=node", "--format=esm", "--target=node24", `--outfile=${bundle}`, "--log-level=warning", "--sourcemap",
  "--banner:js=import { createRequire as bannerRequire } from 'node:module'; const require = bannerRequire(import.meta.url);",
], { stdio: "inherit" });

// Stamps the bundle and sends its source map to Sentry, so the game server's stack traces show the real code.
if (process.env.SENTRY_AUTH_TOKEN) {
  // Given two minutes: a stuck upload only costs readable stack traces, never the deploy.
  const cli = (...args: string[]) => execFileSync("node_modules/.bin/sentry-cli", args, { stdio: ["ignore", "ignore", "inherit"], timeout: 120_000 });
  cli("sourcemaps", "inject", out);
  try {
    cli("sourcemaps", "upload", "--org", "dilo-kh", "--project", "arcade-chess-server", out);
  } catch (error) {
    console.warn(`Source maps not uploaded (${(error as Error).message.split("\n")[0]}): the game server's stack traces will show bundled code`);
  }
} else console.warn("No SENTRY_AUTH_TOKEN: the game server's stack traces will show bundled code");

console.log("Waking the sandbox");
const sandbox = await Sandbox.getOrCreate({
  name: SANDBOX,
  image: "vercel/sandbox/node:24",
  ports: [PORT],
  resources: { vcpus: VCPUS },
  timeout: AWAKE_MS,
  snapshotExpiration: 0,
  keepLastSnapshots: { count: 3 },
});

// Its size is left alone: the admin page's setting, or the load, picks it each time it wakes.

// Started detached, then waited on a minute at a time, trying again if the wait fails: on the way here, connections
// held open get dropped ("other side closed"). Asking without waiting never reports the command as finished.
async function run(script: string) {
  const command = await sandbox.runCommand({ cmd: "bash", args: ["-euc", script], cwd: HOME, detached: true, signal: AbortSignal.timeout(30_000) });
  for (let attempt = 1; ; attempt++) {
    try {
      const result = await command.wait({ signal: AbortSignal.timeout(60_000) });
      if (result.exitCode !== 0) throw new Error(`${script}\n${await result.stderr()}`);
      return result.stdout();
    } catch (error) {
      if (error instanceof Error && error.message.startsWith(script)) throw error;
      if (attempt === 10) throw error;
      console.warn(`Still waiting (${(error as Error).message})`);
    }
  }
}

console.log("Checking Stockfish");
await run(`mkdir -p data; [ -x stockfish ] || {
  curl -fsSL "https://github.com/official-stockfish/Stockfish/releases/download/sf_19/${STOCKFISH.name}.tar.gz" -o sf.tar.gz
  echo "${STOCKFISH.sha256}  sf.tar.gz" | sha256sum -c -
  tar -xzf sf.tar.gz && mv "stockfish/${STOCKFISH.name}" sf && rm -rf stockfish sf.tar.gz && mv sf stockfish && chmod 755 stockfish
}`);
console.log("Restarting the game server");
await sandbox.writeFiles([{ path: `${HOME}/server.mjs`, content: readFileSync(bundle) }]);
// Waits at most 10 seconds for the old one to go: the website may start it again meanwhile, from the new file.
await run("pkill -f '[s]erver.mjs' || true; for _ in $(seq 100); do pgrep -f '[s]erver.mjs' >/dev/null || break; sleep 0.1; done");
console.log(`Game server running at ${await startGameServer(sandbox, siteUrl)}`);
