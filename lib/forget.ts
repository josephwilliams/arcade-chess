import { WebSocket } from "ws";
import { wakeGameServer } from "./gameServer";
import { makeForgetPass } from "./pass";
import { SITE_URL } from "./site";

/** Tells the game server to erase a deleted account's data. Throws if it didn't confirm, so the webhook is retried. */
export async function forgetPlayer(clerkId: string) {
  const url = process.env.VERCEL ? await wakeGameServer(SITE_URL) : (process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:3001");
  const pass = await makeForgetPass(clerkId);
  const socket = new WebSocket(url, { origin: SITE_URL });
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("The game server didn't confirm in time")), 10_000);
      socket.once("open", () => socket.send(JSON.stringify({ t: "forget", pass })));
      socket.on("message", (data) => {
        if ((JSON.parse(data.toString()) as { t: string }).t !== "forgotten") return;
        clearTimeout(timer);
        resolve();
      });
      socket.once("close", (code) => (clearTimeout(timer), reject(new Error(`The game server hung up (${code})`))));
      socket.once("error", (error) => (clearTimeout(timer), reject(error)));
    });
  } finally {
    socket.close();
  }
}
