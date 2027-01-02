import * as Sentry from "@sentry/nextjs";
import { IDLE_CLOSE, type ClientMessage, type Profile, type ServerMessage } from "@/shared/protocol";
import { applyLooks } from "./looks";
import { rememberBot } from "./myBot";

interface Listener {
  onMessage(message: ServerMessage): void;
  /** Runs on every (re)connection, and immediately if already connected. */
  onOpen?(): void;
  onClose?(): void;
}

/** Who the game server knows this browser as. Guests have no pass. */
export interface Account {
  pass: string | null;
  /** Clerk's user id. */
  id?: string;
  /** Null until they've picked an allowed username. */
  name?: string | null;
  /** Whether they still have their one username change. */
  canRename?: boolean;
}
const GUEST: Account = { pass: null };

const listeners = new Set<Listener>();
const accountListeners = new Set<() => void>();
let account: Account | null = null;
/** The last profile the server sent, so a page opened later can draw at its full size at once, before its own arrives. */
let profile: Profile | null = null;
let queue: ClientMessage[] = [];
let socket: WebSocket | null = null;
/** Open, and the game server has been told who this is. */
let ready = false;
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

/** A message's plain fields, for a breadcrumb. Never the pass or the browser's token. */
const crumb = (message: ClientMessage | ServerMessage) =>
  Object.fromEntries(
    Object.entries(message).filter(([key, value]) => !["t", "pass", "token"].includes(key) && ["string", "number", "boolean"].includes(typeof value)),
  );

const transmit = (message: ClientMessage) => {
  Sentry.addBreadcrumb({ category: "game.send", message: message.t, data: crumb(message) });
  socket!.send(JSON.stringify(message));
};

/** A fresh pass each time: they only last a few minutes. */
async function fetchAccount(): Promise<Account> {
  try {
    const response = await fetch("/api/pass", { method: "POST" });
    return response.ok ? ((await response.json()) as Account) : GUEST;
  } catch {
    return GUEST;
  }
}

async function hello() {
  account = await fetchAccount();
  Sentry.setUser(account.id ? { id: account.id, username: account.name ?? undefined } : null);
  accountListeners.forEach((listener) => listener());
  if (socket?.readyState !== WebSocket.OPEN) return false;
  transmit({ t: "hello", token: playerToken(), ...(account.pass && { pass: account.pass }) });
  // Whoever this is now brings their own board and pieces: not the ones the last person on this browser picked.
  transmit({ t: "profile" });
  return true;
}

/** This session's latest profile, if one has come. Not kept across a reload, so the server always has the last word. */
export const lastProfile = () => profile;

/** Who's signed in, once known. Null while it's being checked. */
export const currentAccount = () => account;
export function onAccountChange(listener: () => void) {
  accountListeners.add(listener);
  return () => void accountListeners.delete(listener);
}

/**
 * Signed in or out, or changed username: say hello again as whoever this is now. Pages hear it as a reconnection, so
 * they ask again for what they show. `userId` is Clerk's, to skip the hello when nothing changed.
 */
export async function accountChanged(userId?: string | null) {
  if (userId !== undefined && account && (account.id ?? null) === userId) return;
  profile = null;
  if (!ready) return void (await hello());
  if (await hello()) listeners.forEach((listener) => listener.onOpen?.());
}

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
  } catch (error) {
    Sentry.addBreadcrumb({ category: "game.socket", message: "couldn't reach the game server", level: "warning", data: { attempts, error: String(error) } });
    listeners.forEach((listener) => listener.onClose?.());
    retry();
  } finally {
    connecting = false;
  }
}

function open(url: string) {
  socket = new WebSocket(url);
  socket.onopen = async () => {
    Sentry.addBreadcrumb({ category: "game.socket", message: "connected", data: { attempts } });
    attempts = 0;
    if (!(await hello())) return;
    ready = true;
    listeners.forEach((listener) => listener.onOpen?.());
    queue.forEach(transmit);
    queue = [];
  };
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data) as ServerMessage;
    const data = message.t === "end" ? { reason: message.result.reason, winner: message.result.winner ?? "draw" } : crumb(message);
    Sentry.addBreadcrumb({ category: "game.receive", message: message.t, data, level: message.t === "error" ? "warning" : "info" });
    if (message.t === "profile") {
      profile = message.profile;
      rememberBot(message.profile);
      applyLooks(message.profile.looks);
    }
    listeners.forEach((listener) => listener.onMessage(message));
  };
  socket.onclose = ({ code, reason }) => {
    Sentry.addBreadcrumb({ category: "game.socket", message: "closed", data: { code, reason } });
    // 1008 is the game server refusing something this page sent: a bug here, or someone poking at it.
    if (code === 1008 || code === 1011) Sentry.captureMessage(`The game server closed the connection: ${reason}`, "warning");
    socket = null;
    ready = false;
    // Nothing was going on. The next message or page reconnects.
    if (code === IDLE_CLOSE) return;
    listeners.forEach((listener) => listener.onClose?.());
    retry();
  };
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  void connect();
  if (ready) listener.onOpen?.();
  return () => listeners.delete(listener);
}

/** Sends now, or as soon as the connection is back. */
export function send(message: ClientMessage) {
  if (ready) transmit(message);
  else {
    queue.push(message);
    void connect();
  }
}
