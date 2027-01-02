import { makeServerReport } from "../lib/pass";
import { startSentry } from "./log";
import { Engines } from "./engine";
import { startServer } from "./server";
import { Store } from "./store";

startSentry();

const port = Number(process.env.PORT) || 3001;
const engines = new Engines();

void engines.ready.then(() => {
  const origins = process.env.ALLOWED_ORIGINS?.split(",");
  const store = new Store();
  const server = startServer(port, engines, store, { origins, house: true });
  // A host that sleeps when unused is kept awake for as long as anyone is connected.
  const keepAwake = process.env.KEEP_AWAKE_URL;
  if (keepAwake) {
    // With each, the busiest minute and the most people playing at once since the last, so the website can size the
    // next session to the load, and tell the owner about milestones.
    let busiest = 0;
    let playing = 0;
    let sample = process.cpuUsage();
    setInterval(() => {
      const now = process.cpuUsage();
      busiest = Math.max(busiest, (now.user - sample.user + now.system - sample.system) / 60e6);
      playing = Math.max(playing, server.players());
      sample = now;
    }, 60_000).unref();
    setInterval(async () => {
      if (!server.clients.size) return;
      const report = await makeServerReport({ load: busiest, playing: Math.max(playing, server.players()), games: store.gamesPlayed() }).catch(() => null);
      busiest = 0;
      playing = 0;
      fetch(keepAwake, { method: "POST", headers: report ? { "x-load": report } : {} }).catch((error) => console.error("Could not stay awake:", error.message));
    }, 5 * 60_000);
  }
  // Stopped, as a deploy does: games still going are called off and kept, so their links don't die.
  for (const signal of ["SIGTERM", "SIGINT"] as const) process.on(signal, () => server.close(() => process.exit(0)));
  server.on("listening", () => console.log(`Game server ready on ws://localhost:${port}`));
  server.on("error", (error) => {
    console.error(`Game server failed: ${error.message}`);
    process.exit(1);
  });
});
