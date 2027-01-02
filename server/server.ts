import { trail, who } from "./log";
import { WebSocketServer, type WebSocket } from "ws";
import type { IncomingHttpHeaders, IncomingMessage } from "node:http";
import { cpus, loadavg } from "node:os";
import { isMember, memberToken, readAdminPass, readForgetPass, readPass } from "../lib/pass";
import type { ServerStats } from "../shared/admin";
import { EMOTES, tauntSent, tauntWait, THROWABLES } from "../shared/emotes";
import { isLook } from "../shared/looks";
import { BOT_LEVELS, IDLE_CLOSE, TIME_CONTROLS, VARIANTS, type ClientMessage, type ServerMessage } from "../shared/protocol";
import { solves } from "../shared/stasis";
import { isOpen, missionById } from "../shared/story";
import { isUnlocked, WARDROBE } from "../shared/wardrobe";
import type { Connection, Game, GameEngines } from "./game";
import { Lobby } from "./lobby";
import type { Store } from "./store";

const HEARTBEAT_MS = 30_000;
/** Connections that aren't playing, waiting or searching are let go after this long, so the host can sleep. */
export const IDLE_MS = 10 * 60_000;
/** Each connection may send this many messages at once, refilling at `perSecond`. Starting a game costs more. */
const RATE = { burst: 30, perSecond: 5, newGame: 5 };
/** Two players a game for 2,000 games, with room for the lobby and people watching. */
const MAX_CONNECTIONS = 6_000;
/** From one address: a household or a school's worth of tabs, but not enough to crowd everyone else out. */
export const MAX_PER_ADDRESS = 40;

/**
 * The visitor's address. Vercel sets X-Real-IP itself, replacing whatever a visitor sent; the sandbox's proxy then adds
 * its own hop to the end of X-Forwarded-For, so that header's last entry changes with every connection. Elsewhere, the
 * last X-Forwarded-For entry is the one the nearest proxy added. Null with neither, where every connection would seem
 * to come from the proxy, so none is turned away for it.
 */
export function clientAddress(headers: IncomingHttpHeaders): string | null {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() || null;
  const real = first(headers["x-real-ip"]);
  if (real) return real;
  const forwarded = headers["x-forwarded-for"];
  return (Array.isArray(forwarded) ? forwarded.join(",") : forwarded)?.split(",").at(-1)?.trim() || null;
}

export interface ServerOptions {
  /** Web origins allowed to connect. Leave out to allow any, as in development. */
  origins?: string[];
  idleMs?: number;
  /** Bots play each other on the homepage while no one else is playing. */
  house?: boolean;
}

/** Returns null for anything that isn't a well-formed client message. */
export function parseMessage(raw: string): ClientMessage | null {
  let message: Record<string, unknown>;
  try {
    message = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof message !== "object" || message === null) return null;
  const oneOf = (options: object, value: unknown) => typeof value === "string" && Object.hasOwn(options, value);
  const termsOk = oneOf(TIME_CONTROLS, message.timeControl) && oneOf(VARIANTS, message.variant);
  const missionOk = typeof message.mission === "string" && missionById(message.mission) !== undefined;
  const isUci = (value: unknown) => typeof value === "string" && value.length <= 5;
  const valid = {
    forget: () => typeof message.pass === "string" && message.pass.length <= 2048,
    admin: () => typeof message.pass === "string" && message.pass.length <= 2048,
    player: () =>
      typeof message.name === "string" &&
      /^[A-Za-z0-9_-]{1,32}$/.test(message.name) &&
      (message.before === undefined || (Number.isSafeInteger(message.before) && (message.before as number) > 0)),
    hello: () => typeof message.token === "string" && /^[\w-]{16,64}$/.test(message.token) && (message.pass === undefined || (typeof message.pass === "string" && message.pass.length <= 2048)),
    create: () => termsOk,
    seek: () => termsOk,
    unseek: () => true,
    bot: () => termsOk && (BOT_LEVELS as unknown[]).includes(message.level),
    story: () => missionOk,
    solve: () => missionOk && Array.isArray(message.moves) && message.moves.length <= 10 && message.moves.every(isUci),
    live: () => true,
    top: () => typeof message.on === "boolean",
    leaders: () => oneOf(TIME_CONTROLS, message.timeControl),
    join: () => typeof message.id === "string" && message.id.length <= 16,
    past: () => typeof message.id === "string" && message.id.length <= 16,
    move: () => isUci(message.uci) && Number.isInteger(message.ply),
    resign: () => true,
    takeback: () => true,
    rematch: () => true,
    emote: () => oneOf(EMOTES, message.id),
    throw: () => oneOf(THROWABLES, message.item) && (message.at === "white" || message.at === "black"),
    profile: () => true,
    reroll: () => message.what === "name" || message.what === "bot",
    colour: () => Number.isInteger(message.bot) && (message.bot as number) >= 0 && (message.bot as number) < 2147483648,
    look: () => isLook(message.kind, message.id),
    wear: () => {
      if (!oneOf(WARDROBE, message.slot)) return false;
      return message.id === null || WARDROBE[message.slot as keyof typeof WARDROBE].some(({ id }) => id === message.id);
    },
    // Every message the protocol has must be checked here, and nothing else accepted: the compiler holds it to that.
  } satisfies Record<ClientMessage["t"], () => boolean>;
  if (typeof message.t !== "string" || !Object.hasOwn(valid, message.t)) return null;
  return valid[message.t as keyof typeof valid]() ? (message as unknown as ClientMessage) : null;
}

const packed = new WeakMap<ServerMessage, string>();
/** A message sent to many people is turned into text once. */
function pack(message: ServerMessage): string {
  let text = packed.get(message);
  if (!text) packed.set(message, (text = JSON.stringify(message)));
  return text;
}

/** Sent too often to note each one: moves, glances at the lobby, and emotes. How each game ends is noted instead. */
const QUIET = new Set<ClientMessage["t"]>(["move", "live", "top", "leaders", "past", "emote", "throw", "profile"]);

/** A message's plain fields, for a breadcrumb. */
const details = (message: ClientMessage) =>
  Object.fromEntries(Object.entries(message).filter(([key, value]) => key !== "t" && ["string", "number", "boolean"].includes(typeof value)));

export function startServer(
  port: number,
  engines: GameEngines,
  store: Store,
  { origins, idleMs = IDLE_MS, house = false }: ServerOptions = {},
): WebSocketServer & { players(): number } {
  const lobby = new Lobby(engines, store, house);
  const perAddress = new Map<string, number>();
  const server = new WebSocketServer({
    port,
    // Room for a pass.
    maxPayload: 4096,
    // Compression is where ws's denial-of-service bugs have lived, and messages are small.
    perMessageDeflate: false,
    verifyClient: ({ origin, req }: { origin?: string; req: IncomingMessage }) => {
      if (server.clients.size >= MAX_CONNECTIONS || (origins && !origins.includes(origin ?? ""))) return false;
      const address = clientAddress(req.headers);
      return !address || (perAddress.get(address) ?? 0) < MAX_PER_ADDRESS;
    },
  });
  const alive = new WeakSet<WebSocket>();
  const idle = new WeakMap<WebSocket, () => boolean>();

  server.on("connection", (socket, request) => {
    const { note, user, report } = trail();
    const address = clientAddress(request.headers);
    if (address) {
      perAddress.set(address, (perAddress.get(address) ?? 0) + 1);
      socket.once("close", () => {
        const left = (perAddress.get(address) ?? 1) - 1;
        if (left > 0) perAddress.set(address, left);
        else perAddress.delete(address);
      });
    }
    const connection: Connection = {
      send: (message: ServerMessage) => {
        if (message.t === "end") note(`Game over: ${message.result.reason}`, { winner: message.result.winner ?? "draw" });
        if (socket.readyState === socket.OPEN) socket.send(pack(message));
      },
    };
    /** Who this is: a member once their pass checks out, otherwise a guest known by their browser's token. */
    let identity: Promise<string> | null = null;
    let current: Game | null = null;
    let taunts: number[] = [];
    let lastMessage = Date.now();
    let allowance = RATE.burst;
    /** False once this connection has sent too much, too fast. */
    const withinRate = (cost: number) => {
      const now = Date.now();
      allowance = Math.min(RATE.burst, allowance + ((now - lastMessage) / 1_000) * RATE.perSecond) - cost;
      lastMessage = now;
      return allowance >= 0;
    };
    idle.set(socket, () => {
      const busy = (current && current.status !== "over") || lobby.seeking(connection);
      return !busy && Date.now() - lastMessage > idleMs;
    });
    const leave = () => {
      current?.disconnect(connection);
      current = null;
    };

    /** Games are only saved once they're over, so this can't find one that's still being played. */
    const sendPast = (id: string) => {
      const game = store.past(id);
      connection.send(game ? { t: "past", game } : { t: "error", code: "not_found" });
    };

    alive.add(socket);
    socket.on("pong", () => alive.add(socket));
    socket.on("error", () => socket.terminate());
    socket.on("close", () => {
      leave();
      lobby.disconnected(connection);
    });

    socket.on("message", (data) => void handle(data.toString()).catch((error) => {
      report(error);
      socket.close(1011, "Something went wrong");
    }));
    const handle = async (data: string) => {
      const message = parseMessage(data);
      if (!message) {
        note("Closed a connection that sent an invalid message", {}, "warning");
        return socket.close(1008, "Invalid message");
      }
      if (!withinRate(["create", "bot", "story"].includes(message.t) ? RATE.newGame : 1)) {
        note("Closed a connection that sent too much, too fast", { last: message.t }, "warning");
        return socket.close(1008, "Too many messages");
      }
      if (message.t === "hello") {
        // Signing in or out says hello again, as someone else: whatever the old self was doing stops.
        const before = identity;
        const { token: guest, pass } = message;
        identity = (async () => {
          const was = await before;
          if (was) {
            leave();
            lobby.unseek(was);
          }
          const member = pass ? await readPass(pass) : null;
          if (pass && !member) note("A pass didn't check out; playing as a guest", {}, "warning");
          note(member ? "Member said hello" : "Guest said hello", member ? { player: member.id, name: member.name ?? "" } : {});
          if (!member) return guest;
          const token = memberToken(member.id);
          user(token);
          store.setUsername(token, member.name);
          return token;
        })();
        return;
      }
      if (message.t === "admin") {
        if (!(await readAdminPass(message.pass))) return socket.close(1008, "Not an admin pass");
        note("Admin asked for stats");
        return connection.send({ t: "stats", stats: stats() });
      }
      if (message.t === "forget") {
        const id = await readForgetPass(message.pass);
        if (!id) return socket.close(1008, "Not a forget pass");
        store.forget(memberToken(id));
        note("Forgot a deleted account", { player: id });
        return connection.send({ t: "forgotten" });
      }
      if (!identity) return socket.close(1008, "Say hello first");
      // Waiting on the pass keeps messages in order: each waits for the same answer.
      const token = await identity;
      if (!QUIET.has(message.t)) note(`Player: ${message.t}`, { player: who(token), game: current?.options.id ?? "", ...details(message) });

      switch (message.t) {
        // Online play is for members. Guests can still play the bots.
        case "create":
          if (!isMember(token)) return;
          return connection.send({ t: "created", id: lobby.invite(token, message).options.id });
        case "bot":
          return connection.send({ t: "created", id: lobby.playBot(token, message, message.level).options.id });
        case "seek":
          if (!isMember(token)) return;
          return lobby.seek(token, connection, message);
        case "unseek":
          return lobby.unseek(token);
        case "live":
          return connection.send(lobby.live());
        case "top":
          return message.on ? lobby.top.follow(connection) : lobby.top.unfollow(connection);
        case "leaders":
          return connection.send({ t: "leaders", timeControl: message.timeControl, leaders: store.leaders(token, message.timeControl) });
        case "story": {
          if (!isMember(token)) return;
          const mission = missionById(message.mission)!;
          if (!mission.battle || !isOpen(mission.id, store.found(token))) return;
          return connection.send({ t: "created", id: lobby.playMission(token, mission).options.id });
        }
        case "solve": {
          if (!isMember(token)) return;
          const { id, puzzle } = missionById(message.mission)!;
          if (puzzle && isOpen(id, store.found(token)) && solves(puzzle, message.moves)) store.award(token, `story:${id}`);
          return connection.send({ t: "profile", profile: store.profile(token) });
        }
        case "join": {
          leave();
          const game = lobby.find(message.id);
          if (!game) return sendPast(message.id);
          current = game;
          return game.connect(connection, token);
        }
        case "past":
          return sendPast(message.id);
        case "player": {
          const page: Extract<ServerMessage, { t: "player" }> = { t: "player", name: message.name, before: message.before ?? null, profile: null, games: [], more: false };
          // Players' pages are for members: a guest is asked to sign in.
          if (!isMember(token)) return connection.send({ ...page, signIn: true });
          const found = store.publicProfile(message.name);
          if (!found) return connection.send(page);
          return connection.send({ ...page, profile: found.profile, ...store.history(found.id, message.before) });
        }
        case "move":
          return current?.move(connection, message.uci, message.ply);
        case "resign":
          return current?.resign(connection);
        case "takeback":
          return current?.takeback(connection);
        case "rematch":
          return current?.rematch(connection);
        case "emote":
        case "throw": {
          const now = Date.now();
          if (tauntWait(taunts, now) > 0) return;
          taunts = tauntSent(taunts, now);
          return message.t === "emote" ? current?.emote(connection, message.id) : current?.throw(connection, message.item, message.at);
        }
        case "wear": {
          const { slot, id } = message;
          const item = WARDROBE[slot].find((item) => item.id === id);
          if (isMember(token) && (!item || isUnlocked(item, store.found(token)))) store.wear(token, slot, id);
          return connection.send({ t: "profile", profile: store.profile(token) });
        }
        case "look":
          store.look(token, message.kind, message.id);
          return connection.send({ t: "profile", profile: store.profile(token) });
        case "reroll":
          if (isMember(token)) store.reroll(token, message.what);
          return connection.send({ t: "profile", profile: store.profile(token) });
        case "colour":
          if (isMember(token)) store.colour(token, message.bot);
          return connection.send({ t: "profile", profile: store.profile(token) });
        case "profile":
          return connection.send({ t: "profile", profile: store.profile(token) });
      }
    };
  });

  const heartbeat = setInterval(() => {
    for (const socket of server.clients) {
      if (!alive.has(socket)) socket.terminate();
      else if (idle.get(socket)?.()) socket.close(IDLE_CLOSE, "Idle");
      alive.delete(socket);
      socket.ping();
    }
  }, Math.min(HEARTBEAT_MS, idleMs));
  // Time awake and CPU used, a minute at a time: what the host bills for.
  let sample = { at: Date.now(), cpu: process.cpuUsage() };
  let cpuPercent = 0;
  const meter = setInterval(() => {
    const now = { at: Date.now(), cpu: process.cpuUsage() };
    const cpuMs = (now.cpu.user - sample.cpu.user + now.cpu.system - sample.cpu.system) / 1000;
    cpuPercent = (100 * cpuMs) / (now.at - sample.at);
    store.addUsage(now.at - sample.at, cpuMs);
    sample = now;
  }, 60_000);
  meter.unref();

  const stats = (): ServerStats => {
    const memory = process.memoryUsage();
    return {
      at: Date.now(),
      ...store.stats(),
      live: { connections: server.clients.size, ...lobby.census() },
      engines: engines.stats?.() ?? { size: 0, busy: 0, queued: 0, searches: 0, quick: 0 },
      process: {
        uptimeS: Math.round(process.uptime()),
        rssMb: Math.round(memory.rss / 1e6),
        heapMb: Math.round(memory.heapUsed / 1e6),
        cpuPercent: Math.round(cpuPercent * 10) / 10,
        load: loadavg().map((n) => Math.round(n * 100) / 100),
        cpus: cpus().length,
        dbMb: Math.round(store.size() * 10) / 10,
      },
    };
  };

  server.on("close", () => (clearInterval(heartbeat), clearInterval(meter), lobby.abortAll()));
  return Object.assign(server, { players: () => lobby.players() });
}
