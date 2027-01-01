import { WebSocket } from "ws";
import type { ClientMessage, ServerMessage } from "@/shared/protocol";
import { wakeGameServer } from "./gameServer";
import { SITE_URL } from "./site";

/**
 * From the website's server: sends the game server one message and waits for the answer of type `t`. Throws if it
 * doesn't come within 10 seconds, or the game server hangs up first.
 */
export async function askGameServer<T extends ServerMessage["t"]>(message: ClientMessage, t: T): Promise<Extract<ServerMessage, { t: T }>> {
  const url = process.env.VERCEL ? await wakeGameServer(SITE_URL) : (process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:3001");
  const socket = new WebSocket(url, { origin: SITE_URL });
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("The game server didn't answer in time")), 10_000);
      socket.once("open", () => socket.send(JSON.stringify(message)));
      socket.on("message", (data) => {
        const answer = JSON.parse(data.toString()) as ServerMessage;
        if (answer.t !== t) return;
        clearTimeout(timer);
        resolve(answer as Extract<ServerMessage, { t: T }>);
      });
      socket.once("close", (code) => (clearTimeout(timer), reject(new Error(`The game server hung up (${code})`))));
      socket.once("error", (error) => (clearTimeout(timer), reject(error)));
    });
  } finally {
    socket.close();
  }
}
