import { startSentry } from "./log";
import { Engines } from "./engine";
import { startServer } from "./server";
import { Store } from "./store";

startSentry();

const port = Number(process.env.PORT) || 3001;
const engines = new Engines();

void engines.ready.then(() => {
  const origins = process.env.ALLOWED_ORIGINS?.split(",");
  const server = startServer(port, engines, new Store(), { origins });
  // A host that sleeps when unused is kept awake for as long as anyone is connected.
  const keepAwake = process.env.KEEP_AWAKE_URL;
  if (keepAwake) {
    setInterval(() => {
      if (server.clients.size) fetch(keepAwake, { method: "POST" }).catch((error) => console.error("Could not stay awake:", error.message));
    }, 5 * 60_000);
  }
  server.on("listening", () => console.log(`Game server ready on ws://localhost:${port}`));
  server.on("error", (error) => {
    console.error(`Game server failed: ${error.message}`);
    process.exit(1);
  });
});
