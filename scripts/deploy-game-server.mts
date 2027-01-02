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
  const cli = (...args: string[]) => execFileSync("node_modules/.bin/sentry-cli", args, { stdio: ["ignore", "ignore", "inherit"] });
  cli("sourcemaps", "inject", out);
  cli("sourcemaps", "upload", "--org", "dilo-kh", "--project", "arcade-chess-server", out);
} else console.warn("No SENTRY_AUTH_TOKEN: the game server's stack traces will show bundled code");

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

// Started detached and checked on every second. Streaming its output or waiting on it holds a connection open, and
// long-held connections get dropped on the way here, failing the deploy with "other side closed".
async function run(script: string) {
  const { cmdId } = await sandbox.runCommand({ cmd: "bash", args: ["-euc", script], cwd: HOME, detached: true });
  let command = await sandbox.getCommand(cmdId);
  while (command.exitCode === null) {
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    command = await sandbox.getCommand(cmdId);
  }
  if (command.exitCode !== 0) throw new Error(`${script}\n${await command.stderr()}`);
  return command.stdout();
}

await run(`mkdir -p data; [ -x stockfish ] || {
  curl -fsSL "https://github.com/official-stockfish/Stockfish/releases/download/sf_19/${STOCKFISH.name}.tar.gz" -o sf.tar.gz
  echo "${STOCKFISH.sha256}  sf.tar.gz" | sha256sum -c -
  tar -xzf sf.tar.gz && mv "stockfish/${STOCKFISH.name}" sf && rm -rf stockfish sf.tar.gz && mv sf stockfish && chmod 755 stockfish
}`);
await sandbox.writeFiles([{ path: `${HOME}/server.mjs`, content: readFileSync(bundle) }]);
await run("pkill -f '[s]erver.mjs' || true; while pgrep -f '[s]erver.mjs' >/dev/null; do sleep 0.1; done");
console.log(`Game server running at ${await startGameServer(sandbox, siteUrl)}`);
