import { IDLE_CLOSE, type ClientMessage, type ServerMessage } from "@/shared/protocol";
import { rememberBot } from "./myBot";

interface Listener {
  onMessage(message: ServerMessage): void;
  /** Runs on every (re)connection, and immediately if already connected. */
  onOpen?(): void;
  onClose?(): void;
}

const listeners = new Set<Listener>();
let queue: ClientMessage[] = [];
let socket: WebSocket | null = null;
let connecting = false;
let attempts = 0;

/** Secret that identifies this browser as a player, so a refresh keeps the seat. */
function playerToken(): string {
  const key = "arcade-chess-token";
  let token = localStorage.getItem(key);
  if (!token) {
    token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(key, token);
  }
  return token;
}

const transmit = (message: ClientMessage) => socket!.send(JSON.stringify(message));

/** In production the site wakes the game server if it's asleep, and says where it is. */
async function serverUrl(): Promise<string> {
  if (process.env.NEXT_PUBLIC_WS_URL) return process.env.NEXT_PUBLIC_WS_URL;
  if (process.env.NODE_ENV === "production") {
    const response = await fetch("/api/game-server", { method: "POST" });
    if (!response.ok) throw new Error("The game server isn't ready");
    const { url } = (await response.json()) as { url: string | null };
    if (url) return url;
  }
  return `ws://${location.hostname}:3001`;
}

const retry = () => setTimeout(connect, Math.min(5_000, 250 * 2 ** attempts++));

async function connect() {
  if (socket || connecting) return;
  connecting = true;
  try {
    open(await serverUrl());
  } catch {
    listeners.forEach((listener) => listener.onClose?.());
    retry();
  } finally {
    connecting = false;
  }
}

function open(url: string) {
  socket = new WebSocket(url);
  socket.onopen = () => {
    attempts = 0;
    transmit({ t: "hello", token: playerToken() });
    listeners.forEach((listener) => listener.onOpen?.());
    queue.forEach(transmit);
    queue = [];
  };
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data) as ServerMessage;
    if (message.t === "profile") rememberBot(message.profile);
    listeners.forEach((listener) => listener.onMessage(message));
  };
  socket.onclose = ({ code }) => {
    socket = null;
    // Nothing was going on. The next message or page reconnects.
    if (code === IDLE_CLOSE) return;
    listeners.forEach((listener) => listener.onClose?.());
    retry();
  };
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  void connect();
  if (socket?.readyState === WebSocket.OPEN) listener.onOpen?.();
  return () => listeners.delete(listener);
}

/** Sends now, or as soon as the connection is back. */
export function send(message: ClientMessage) {
  if (socket?.readyState === WebSocket.OPEN) transmit(message);
  else {
    queue.push(message);
    void connect();
  }
}
