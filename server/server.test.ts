import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync } from "node:fs";
import { GOOS, isUnlocked } from "../shared/wardrobe";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, before, mock, test } from "node:test";
import { makeUci } from "chessops/util";
import { WebSocket } from "ws";
import { positionAfter, STANDARD } from "../shared/chess";
import { IDLE_CLOSE, type Color, type ServerMessage, type TopGame } from "../shared/protocol";
import { unpackMoves } from "../shared/replay";
import { MISSIONS, missionById } from "../shared/story";
import { Engines } from "./engine";
import { Game, type Connection } from "./game";
import { Lobby } from "./lobby";
import { clientAddress, MAX_PER_ADDRESS, parseMessage, startServer } from "./server";
import { DELETED_NAME, Store } from "./store";
import { TestClient } from "./testClient";
import { FINISHED_TTL_MS, K_FIRST, LEADERS_SHOWN, PUZZLE, TOP_HOLD_MS } from "./tuning";
import { BOT_PLAYERS, START_RATING } from "../shared/tuning";
import { eloChange } from "./elo";

/** A first game between two newcomers moves each by half the first K. */
const FIRST_SWING = K_FIRST / 2;
import { randomUUID } from "node:crypto";
import { makeAdminPass, makeForgetPass, makePass, memberToken, readAdminPass, readForgetPass, readPass } from "../lib/pass";

/** Signed-in players, as the server knows them. Guests earn nothing. */
const [A, B, MINE] = ["a", "b", "my-secret-token"].map(memberToken);

const engines = new Engines(2);
const store = new Store(":memory:");
const idle = { analyse: async () => null };
let url: string;
let server: ReturnType<typeof startServer>;

before(async () => {
  await engines.ready;
  server = startServer(0, engines, store);
  await new Promise((resolve) => server.once("listening", resolve));
  url = `ws://localhost:${(server.address() as AddressInfo).port}`;
});
after(() => {
  for (const socket of server.clients) socket.terminate();
  server.close();
  engines.close();
});

/** Two connected players in one invite game, by colour. */
async function newGame() {
  const host = await TestClient.connect(url);
  const guest = await TestClient.connect(url);
  host.send({ t: "create", timeControl: "3+0", variant: "standard" });
  const { id } = await host.next("created");
  host.send({ t: "join", id });
  const waiting = await host.next("state");
  assert.equal(waiting.state.status, "waiting");
  guest.send({ t: "join", id });
  const started = await guest.next("state");
  assert.equal(started.state.status, "playing");
  const players = (started.state.you === "white" ? { white: guest, black: host } : { white: host, black: guest });
  return { id, ...players };
}

/** Plays moves one at a time, waiting for each effect, and returns the effects. */
async function play(players: Record<Color, TestClient>, line: string) {
  const effects = [];
  for (const [i, uci] of line.split(" ").entries()) {
    players[i % 2 ? "black" : "white"].send({ t: "move", uci, ply: i + 1 });
    const started = performance.now();
    const [fx, same] = await Promise.all([
      players.white.next("fx", (m) => m.ply === i + 1),
      players.black.next("fx", (m) => m.ply === i + 1),
    ]);
    const latency = performance.now() - started;
    assert.deepEqual(fx, same, "both players see the same effect");
    assert.ok(latency >= 150 && latency <= 300, `effect took ${latency}ms`);
    effects.push(fx);
  }
  return effects;
}

test("Scholar's Mate ends in FATALITY, with no engine data on the wire", async () => {
  const players = await newGame();
  const effects = await play(players, "e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7");
  // Too early for FINISH THEM: the free mate is a puzzle instead.
  assert.deepEqual([effects[5].effect, effects[5].side, effects[5].intensity], ["crack", "white", PUZZLE]);
  assert.deepEqual([effects[6].effect, effects[6].side], ["fatality", "white"]);

  const allowed: Record<ServerMessage["t"], string[]> = {
    created: ["id"],
    state: ["state"],
    move: ["clocks", "ply", "uci"],
    fx: ["advantage", "effect", "intensity", "level", "ply", "side"],
    finds: ["finds", "side"],
    opening: ["name"],
    profile: ["profile"],
    end: ["clocks", "ratings", "result", "score"],
    emote: ["from", "id"],
    throw: ["at", "from", "item"],
    crowd: ["crowd"],
    rematch: ["by"],
    left: ["side"],
    live: ["games"],
    top: ["game"],
    past: ["game"],
    leaders: ["leaders", "timeControl"],
    error: ["code"],
    forgotten: [],
    stats: ["stats"],
    player: ["player"],
  };
  const stateKeys = ["advantage", "bot", "clocks", "crowd", "id", "level", "mission", "moves", "players", "rated", "result", "score", "start", "status", "timeControl", "watching", "you"];
  for (const client of [players.white, players.black]) {
    for (const raw of client.raw) {
      const { t, ...rest } = JSON.parse(raw) as ServerMessage;
      // A puzzle also says how many moves win it.
      assert.deepEqual(Object.keys(rest).filter((key) => t !== "fx" || key !== "winners").sort(), allowed[t]);
      if ("state" in rest) assert.deepEqual(Object.keys(rest.state).sort(), stateKeys);
      if ("finds" in rest) for (const find of rest.finds) assert.deepEqual(Object.keys(find).sort(), ["big", "goo", "group", "id", "isNew", "name"]);
      assert.ok(!raw.includes(players.white.token) && !raw.includes(players.black.token), "no tokens on the wire");
    }
  }
});

/** Asks for a finished game, as the analysis board does, and returns every message that came back. */
async function askPast(url: string, id: string, t: "past" | "join" = "past") {
  const visitor = await TestClient.connect(url);
  visitor.send({ t, id });
  visitor.send({ t: "leaders", timeControl: "3+0" });
  await visitor.next("leaders");
  visitor.close();
  return visitor.raw.map((raw) => JSON.parse(raw) as ServerMessage).filter(({ t }) => t !== "leaders");
}

test("a game can be analysed only once it's over, and what's sent holds no secrets and nothing from the engine", async () => {
  const { id, white, black } = await newGame();
  await play({ white, black }, "e2e4 e7e5 g1f3 d8g5");
  assert.deepEqual(await askPast(url, id), [{ t: "error", code: "not_found" }], "still being played");
  assert.equal((await askPast(url, id, "join"))[1].t, "state", "joining it watches it");
  await Promise.all([white, black].map((player) => (player.send({ t: "past", id }), player.next("error"))));

  black.send({ t: "resign" });
  await white.next("end");
  const [message, ...rest] = await askPast(url, id);
  assert.ok(message.t === "past" && !rest.length);
  const { game } = message;
  assert.deepEqual(Object.keys(message).sort(), ["game", "t"]);
  assert.deepEqual(Object.keys(game).sort(), ["endedAt", "id", "moves", "players", "result", "start", "timeControl", "view"]);
  assert.deepEqual(unpackMoves(game.moves, game.start), "e2e4 e7e5 g1f3 d8g5".split(" "));
  assert.deepEqual(game.result, { winner: "white", reason: "resign" });
  assert.equal(game.players.white.rating, START_RATING, "before it moved");
  white.send({ t: "profile" });
  const info = Object.keys((await white.next("profile")).profile);
  for (const player of Object.values(game.players)) assert.ok(Object.keys(player).every((key) => info.includes(key)), "only a player's public look");
  for (const { token } of [white, black]) {
    for (const secret of [token, createHash("sha256").update(token).digest("hex")]) assert.ok(!JSON.stringify(message).includes(secret));
  }
});

test("finished games outlive the server's memory and a restart, whatever the start, and so do called-off ones and ones the server stopped", async (t) => {
  const path = join(mkdtempSync(join(tmpdir(), "arcade-")), "games.db");
  const lobby = new Lobby(idle, new Store(path));
  const sent: ServerMessage[] = [];
  const me: Connection = { send: (m) => void sent.push(m) };
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.now() });
  t.after(() => mock.timers.reset());
  const finish = (game: Game, line: string) => {
    game.connect(me, MINE);
    line.split(" ").forEach((uci, i) => game.move(me, uci, i + 1));
    game.resign(me);
    assert.equal(game.status, "over");
    return game;
  };
  const terms = { timeControl: "3+2", variant: "standard" } as const;
  const bot = finish(lobby.playBot(MINE, terms, "easy"), "e2e4 e7e5 g1f3");
  const mission = finish(lobby.playMission(MINE, missionById("cop")!), "a2a3 a7a6");
  const aborted = finish(lobby.playBot(MINE, terms, "easy"), "e2e4");
  const stopped = lobby.playBot(MINE, terms, "easy");
  stopped.connect(me, MINE);
  stopped.move(me, "e2e4", 1);
  lobby.abortAll();
  assert.equal(stopped.status, "over", "a stopping server calls off games still going");
  const shuffled = lobby.playBot(MINE, { ...terms, variant: "chess960" }, "hard");
  const first = [...positionAfter([], shuffled.start).allDests()].flatMap(([from, to]) => [...to].map((to) => makeUci({ from, to })))[0];
  finish(shuffled, `${first} ${first.replace(/1/g, "8").replace(/2/g, "7").replace(/3/g, "6").replace(/4/g, "5")}`);
  mock.timers.tick(FINISHED_TTL_MS);
  for (const { options } of [bot, mission, shuffled]) assert.equal(lobby.find(options.id), undefined, "gone from memory");
  mock.timers.reset();

  const restarted = startServer(0, engines, new Store(path));
  await new Promise((resolve) => restarted.once("listening", resolve));
  const address = `ws://localhost:${(restarted.address() as AddressInfo).port}`;
  for (const game of [bot, mission, shuffled]) {
    // The old link works too, not only the analysis board's.
    for (const t of ["join", "past"] as const) {
      const [message] = await askPast(address, game.options.id, t);
      assert.ok(message.t === "past");
      const { start, moves, view, result } = message.game;
      assert.deepEqual([start, unpackMoves(moves, start)], [game.start, game.moves]);
      assert.deepEqual([view, result], [game.bot === "white" ? "black" : "white", game.result]);
    }
  }
  for (const game of [aborted, stopped]) {
    const [message] = await askPast(address, game.options.id, "join");
    assert.ok(message.t === "past" && message.game.result.reason === "aborted", "its link still opens it");
  }
  assert.deepEqual(await askPast(address, "neverwas", "join"), [{ t: "error", code: "not_found" }]);
  restarted.close();
  assert.ok(!readFileSync(path).includes(MINE) && !readFileSync(`${path}-wal`).includes(MINE), "no tokens on disk");
});

test("hanging the queen cracks, taking it explodes", async () => {
  const effects = await play(await newGame(), "e2e4 e7e5 g1f3 d8g5 f3g5");
  assert.deepEqual([effects[3].effect, effects[3].side], ["crack", "white"]);
  assert.deepEqual([effects[4].effect, effects[4].side], ["explosion", "white"]);
  assert.deepEqual([effects[4].advantage, effects[4].level], ["white", 2]);
});

test("threefold repetition is a draw", async () => {
  const players = await newGame();
  await play(players, "g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8");
  assert.deepEqual((await players.white.next("end")).result, { winner: null, reason: "threefold" });
});

test("resigning loses, and players can reconnect to the same seat", async () => {
  const { id, white, black } = await newGame();
  await play({ white, black }, "e2e4 e7e5");
  white.close();
  const again = await TestClient.connect(url, white.token);
  again.send({ t: "join", id });
  const { state } = await again.next("state");
  assert.deepEqual([state.you, state.moves, state.clocks.running], ["white", ["e2e4", "e7e5"], "white"]);
  again.send({ t: "resign" });
  assert.deepEqual((await black.next("end")).result, { winner: "black", reason: "resign" });
});

test("illegal, out-of-turn and stale moves put the board back", async () => {
  const players = await newGame();
  await play(players, "e2e4");
  const rejected = [
    [players.black, "e7e4", 2],
    [players.black, "e7e5", 1],
    [players.white, "d2d4", 2],
  ] as const;
  for (const [player, uci, ply] of rejected) {
    player.send({ t: "move", uci, ply });
    await player.next("state", (m) => m.state.moves.join() === "e2e4");
  }
});

test("a third visitor watches: they see moves and can throw things, but not play", async () => {
  const { id, white, black } = await newGame();
  const third = await TestClient.connect(url);
  third.send({ t: "join", id });
  const { state } = await third.next("state");
  assert.deepEqual([state.watching, state.you], [true, "white"]);
  const { crowd } = await white.next("crowd", (m) => m.crowd.length === 1);

  third.send({ t: "move", uci: "e2e4", ply: 1 });
  third.send({ t: "resign" });
  third.send({ t: "throw", item: "tomato", at: "black" });
  assert.deepEqual(await black.next("throw"), { t: "throw", from: crowd[0].id, item: "tomato", at: "black" });
  black.send({ t: "emote", id: "cry" });
  assert.equal((await third.next("emote")).from, "black");

  await play({ white, black }, "e2e4");
  assert.equal((await third.next("move")).uci, "e2e4");
  third.close();
  await white.next("crowd", (m) => m.crowd.length === 0);

  const stranger = await TestClient.connect(url);
  stranger.send({ t: "join", id: "nope" });
  assert.equal((await stranger.next("error")).code, "not_found");
});

test("a rematch needs both players, swaps colours, keeps score and rewards revenge", async () => {
  const { id: first, white, black } = await newGame();
  await play({ white, black }, "f2f3 e7e5 g2g4 d8h4");
  assert.deepEqual((await white.next("end")).score, { white: 0, black: 1 });
  white.send({ t: "rematch" });
  assert.equal((await black.next("rematch")).by, "white");
  black.send({ t: "rematch" });
  const [{ id }, other] = await Promise.all([white.next("created", (m) => m.id !== first), black.next("created", (m) => m.id !== first)]);
  assert.equal(other.id, id);
  white.send({ t: "join", id });
  black.send({ t: "join", id });
  const { state } = await white.next("state", (m) => m.state.id === id);
  assert.deepEqual([state.you, state.score], ["black", { white: 1, black: 0 }]);
  await black.next("state", (m) => m.state.id === id);
  // The old loser, now Black, mates back.
  await play({ white: black, black: white }, "f2f3 e7e5 g2g4 d8h4");
  const revenge = await white.next("finds", (m) => m.finds.some(({ id }) => id === "sweet-revenge"));
  assert.equal(revenge.side, "black");
});

test("quick match pairs by time control and never with yourself", async () => {
  const a = await TestClient.connect(url);
  const sameA = await TestClient.connect(url, a.token);
  const slow = await TestClient.connect(url);
  const b = await TestClient.connect(url);
  a.send({ t: "seek", timeControl: "1+1", variant: "standard" });
  sameA.send({ t: "seek", timeControl: "1+1", variant: "standard" });
  slow.send({ t: "seek", timeControl: "3+0", variant: "standard" });
  await new Promise((resolve) => setTimeout(resolve, 50));
  b.send({ t: "seek", timeControl: "1+1", variant: "standard" });
  const [{ id }, other] = await Promise.all([b.next("created"), sameA.next("created")]);
  assert.equal(other.id, id);
  assert.equal(a.raw.length + slow.raw.length, 0);
});

/** A game against a bot, with its moves sent by the player as their browser would. */
async function botGame(player?: TestClient) {
  const human = player ?? (await TestClient.connect(url));
  human.send({ t: "bot", timeControl: "3+0", variant: "standard", level: "easy" });
  const { id } = await human.next("created");
  human.send({ t: "join", id });
  const { state } = await human.next("state", (m) => m.state.id === id);
  assert.notEqual(state.bot, state.you);
  return { human, you: state.you };
}

test("takebacks rewind a bot game and the clock", async () => {
  const { human, you } = await botGame();
  const line = ["e2e4", "e7e5", "d2d4"];
  line.forEach((uci, i) => human.send({ t: "move", uci, ply: i + 1 }));
  await human.next("move", (m) => m.ply === 3);
  const states = () => human.raw.filter((raw) => raw.includes('"t":"state"')).length;
  human.send({ t: "takeback" });
  // White loses only the last move. Black loses their own move and the bot's reply.
  const { state } = await human.next("state");
  assert.equal(state.moves.length, you === "white" ? 2 : 1);
  assert.ok(state.clocks.white > 179_900);
  assert.equal(state.rated, false);
  if (you === "white") {
    human.send({ t: "takeback" });
    assert.equal((await human.next("state")).state.moves.length, 0);
  }
  const before = states();
  human.send({ t: "takeback" });
  human.send({ t: "profile" });
  await human.next("profile");
  assert.equal(states(), before, "nothing left to take back");
});

test("story missions open in order, and puzzles are checked on the server", async () => {
  const human = await TestClient.connect(url);
  const solve = async (id: string, moves: string[]) => {
    human.send({ t: "solve", mission: id, moves });
    return Object.keys((await human.next("profile")).profile.found);
  };
  const diamond = MISSIONS[1];
  assert.deepEqual(await solve(diamond.id, diamond.puzzle!.solution.split(" ")), [], "still locked");

  human.send({ t: "story", mission: "quarter" });
  human.send({ t: "join", id: (await human.next("created")).id });
  const { state } = await human.next("state");
  assert.deepEqual([state.you, state.bot, state.rated, state.mission], ["white", "black", false, "quarter"]);
  store.award(human.member, "story:quarter");
  assert.ok(!(await solve(diamond.id, ["f4e5"])).includes("story:diamond"), "not solved yet");
  assert.ok((await solve(diamond.id, diamond.puzzle!.solution.split(" "))).includes("story:diamond"));
});

test("surviving and taking a target end a mission", async () => {
  const missions = { cop: "a2a3 a7a6", mole: "e2e4 d7d5 e4d5 d8d5 b1c3 a7a6 c3d5" };
  for (const [id, line] of Object.entries(missions)) {
    const game = new Game({ id, timeControl: "3+0", engines: idle, mission: missionById(id) });
    const ends: ServerMessage[] = [];
    const badges: string[] = [];
    const connection = {
      send: (m: ServerMessage) => {
        if (m.t === "end") ends.push(m);
        if (m.t === "finds") badges.push(...m.finds.map(({ id }) => id));
      },
    };
    game.connect(connection, A);
    const moves = line.split(" ");
    // Twelve quiet moves each: every pawn one step, then four more.
    if (id === "cop") {
      moves.length = 0;
      for (const rank of [[2, 3, 7, 6], [3, 4, 6, 5]]) for (const file of rank[0] === 2 ? "abcdefgh" : "abch") moves.push(`${file}${rank[0]}${file}${rank[1]}`, `${file}${rank[2]}${file}${rank[3]}`);
    }
    moves.forEach((uci, i) => game.move(connection, uci, i + 1));
    assert.deepEqual(ends.map((m) => m.t === "end" && m.result), [{ winner: "white", reason: "mission" }], id);
    assert.ok(badges.includes(`story:${id}`));
  }
});

test("outfits need unlocking", async () => {
  const human = await TestClient.connect(url);
  human.send({ t: "wear", slot: "hat", id: "wizard" });
  assert.equal((await human.next("profile")).profile.hat, null);
  human.send({ t: "wear", slot: "dance", id: "bounce" });
  assert.equal((await human.next("profile")).profile.dance, "bounce");
  human.send({ t: "wear", slot: "goo", id: "om" });
  assert.equal((await human.next("profile")).profile.goo, "goo");
});

test("a deleted account is forgotten: its ranks, finds and looks go, and its name leaves its games", async () => {
  const name = `gone_${randomUUID().slice(0, 8)}`;
  const member = await TestClient.connect(url, randomUUID(), { name });
  member.send({ t: "look", kind: "board", id: "wood" });
  await member.next("profile");
  store.award(member.member, "family-fork");
  store.saveGame({
    id: "forget-1",
    start: STANDARD,
    moves: "",
    timeControl: "3+0",
    players: { white: { ...store.player(member.member), name }, black: store.player(B) },
    result: { winner: "white", reason: "resign" },
    view: "white",
    endedAt: Date.now(),
  });
  member.close();

  const website = await TestClient.connect(url, randomUUID(), { guest: true });
  website.send({ t: "forget", pass: await makeForgetPass(member.token) });
  await website.next("forgotten");
  assert.deepEqual(store.found(member.member), {});
  assert.equal(store.profile(member.member).looks.board, "arcade");
  assert.equal(store.past("forget-1")!.players.white.name, DELETED_NAME);
  assert.notEqual(store.past("forget-1")!.players.black.name, DELETED_NAME);
  website.close();
});

test("the website's webhook reaches the game server and waits until it has forgotten", async () => {
  const member = await TestClient.connect(url, randomUUID(), { name: null });
  store.award(member.member, "family-fork");
  member.close();
  process.env.NEXT_PUBLIC_WS_URL = url;
  const { forgetPlayer } = await import("../lib/forget");
  await forgetPlayer(member.token);
  assert.deepEqual(store.found(member.member), {});
});

test("the admin pass gets the numbers, and nothing else does", async () => {
  const admin = await TestClient.connect(url, randomUUID(), { guest: true });
  admin.send({ t: "admin", pass: await makeAdminPass() });
  const { stats } = await admin.next("stats");
  assert.ok(stats.players.total >= stats.players.members);
  assert.equal(stats.games.byDay.length, 30);
  assert.equal(stats.usage.length, 30);
  assert.ok(stats.games.total >= stats.games.recent.length);
  assert.ok(stats.live.connections >= 1);
  assert.ok(stats.engines.size >= 1);
  assert.ok(stats.process.rssMb > 0);
  // Nothing secret goes out: no tokens, seats or passes.
  assert.doesNotMatch(JSON.stringify(stats), /member:|token|seat|pass/i);
  admin.close();

  assert.equal(await readPass(await makeAdminPass()), null);
  assert.equal(await readForgetPass(await makeAdminPass()), null);
  assert.equal(await readAdminPass(await makePass({ id: "user_1", name: null })), false);
  assert.equal(await readAdminPass(await makeForgetPass("user_1")), false);
  const intruder = await TestClient.connect(url, randomUUID(), { name: "snoop" });
  intruder.send({ t: "admin", pass: await makePass({ id: intruder.token, name: "snoop" }) });
  assert.equal(await intruder.closed(), 1008);
});

test("the visitor's address is the one the proxy added", () => {
  assert.equal(clientAddress({ "x-forwarded-for": "6.6.6.6, 1.2.3.4" }), "1.2.3.4");
  assert.equal(clientAddress({ "x-forwarded-for": "1.2.3.4" }), "1.2.3.4");
  assert.equal(clientAddress({ "x-real-ip": "5.6.7.8" }), "5.6.7.8");
  // As on Vercel's sandbox: the visitor, then the proxy's own hop.
  assert.equal(clientAddress({ "x-real-ip": "5.6.7.8", "x-forwarded-for": "5.6.7.8, 10.1.2.3" }), "5.6.7.8");
  assert.equal(clientAddress({}), null);
  assert.equal(clientAddress({ "x-forwarded-for": " " }), null);
});

test("one address can't take every seat", async () => {
  const opened: WebSocket[] = [];
  const open = (ip: string) =>
    new Promise<boolean>((resolve) => {
      const socket = new WebSocket(url, { headers: { "x-forwarded-for": `9.9.9.9, ${ip}` } });
      opened.push(socket);
      socket.once("open", () => resolve(true));
      socket.once("error", () => resolve(false));
    });
  const results = await Promise.all(Array.from({ length: MAX_PER_ADDRESS + 3 }, () => open("10.0.0.1")));
  assert.equal(results.filter(Boolean).length, MAX_PER_ADDRESS);
  // Someone else still gets in.
  assert.equal(await open("10.0.0.2"), true);
  // And a seat frees up when one leaves.
  const one = opened.find((socket) => socket.readyState === WebSocket.OPEN)!;
  await new Promise((resolve) => (one.once("close", resolve), one.close()));
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(await open("10.0.0.1"), true);
  for (const socket of opened) socket.terminate();
});

/** A finished game for the store, between two tokens (null for a bot). */
function finished(id: string, endedAt: number, seats: Record<Color, string | null>, local: Store, winner: Color | null = "white") {
  const info = (token: string | null) => (token ? local.player(token) : { name: "Rookie", bot: 1, rating: 800, goo: null, hat: null, dance: null, streak: 0 });
  local.saveGame(
    { id, start: STANDARD, moves: "abcd", timeControl: "3+0", players: { white: info(seats.white), black: info(seats.black) }, result: { winner, reason: "checkmate" }, view: "white", endedAt },
    seats,
  );
}

test("a member's page: found by username in any case, with their badges and ranks", () => {
  const local = new Store(":memory:");
  const ada = memberToken("user_ada");
  local.setUsername(ada, "Ada_L");
  local.award(ada, "fatality");
  local.recordGame(ada, 12, true, "3+0");
  const page = local.publicProfile("ada_l")!;
  assert.equal(page.profile.name, "Ada_L");
  assert.equal(page.profile.found.fatality, 1);
  assert.ok(page.profile.ranked["3+0"]);
  // Nothing private comes with it.
  assert.deepEqual(Object.keys(page.profile).filter((k) => ["looks", "dare", "member"].includes(k)), []);
  assert.equal(local.publicProfile("nobody"), null);
  // Guests have no page, even by the name they're shown under.
  const guest = randomUUID();
  assert.equal(local.publicProfile(local.player(guest).name), null);
});

test("history pages go back in time, from each side, and end", () => {
  const local = new Store(":memory:");
  const ada = memberToken("user_ada");
  const bob = memberToken("user_bob");
  local.setUsername(ada, "ada");
  local.setUsername(bob, "bob");
  for (let i = 1; i <= 45; i++) finished(`g${i}`, 1000 + i, i % 3 ? { white: ada, black: bob } : { white: null, black: ada }, local, i % 5 ? "white" : null);
  const { id } = local.publicProfile("ada")!;
  const first = local.history(id);
  assert.equal(first.games.length, 20);
  assert.equal(first.more, true);
  assert.equal(first.games[0].id, "g45");
  assert.deepEqual(first.games.map((g) => g.endedAt), [...first.games.map((g) => g.endedAt)].sort((a, b) => b - a));
  const second = local.history(id, first.games.at(-1)!.endedAt);
  const third = local.history(id, second.games.at(-1)!.endedAt);
  assert.equal(third.games.length, 5);
  assert.equal(third.more, false);
  assert.equal(new Set([...first.games, ...second.games, ...third.games].map((g) => g.id)).size, 45);
  const g45 = first.games[0];
  assert.deepEqual([g45.color, g45.result, g45.opponent.name, g45.opponentPage], ["black", "draw", "Rookie", false]);
  const g44 = first.games[1];
  assert.deepEqual([g44.color, g44.result, g44.opponent.name, g44.moves, g44.opponentPage], ["white", "won", "bob", 2, true]);
  // Bob sees the same games from his side.
  assert.equal(local.history(local.publicProfile("bob")!.id, Number.MAX_SAFE_INTEGER, 100).games.length, 30);
});

test("a deleted account's games leave its history and its page", () => {
  const local = new Store(":memory:");
  const ada = memberToken("user_ada");
  const bob = memberToken("user_bob");
  local.setUsername(ada, "ada");
  local.setUsername(bob, "bob");
  finished("g1", 1, { white: ada, black: bob }, local);
  const { id } = local.publicProfile("ada")!;
  local.forget(ada);
  assert.equal(local.publicProfile("ada"), null);
  assert.equal(local.history(id).games.length, 0);
  // Bob keeps the game, against a deleted player.
  const [game] = local.history(local.publicProfile("bob")!.id).games;
  assert.equal(game.opponent.name, DELETED_NAME);
});

test("a guest's seat isn't linked, and guests can't see players' pages", async () => {
  const local = new Store(":memory:");
  const guest = randomUUID();
  const ada = memberToken("user_ada");
  local.setUsername(ada, "ada");
  finished("g1", 1, { white: guest, black: ada }, local);
  assert.equal(local.history(local.publicProfile("ada")!.id).games[0].opponent.name, local.player(guest).name);

  const name = `pg_${randomUUID().slice(0, 8)}`;
  const member = await TestClient.connect(url, randomUUID(), { name });
  member.send({ t: "profile" });
  await member.next("profile");
  const onlooker = await TestClient.connect(url, randomUUID(), { guest: true });
  onlooker.send({ t: "player", name });
  assert.deepEqual(await onlooker.next("player"), { t: "player", name, before: null, profile: null, games: [], more: false, signIn: true });

  const viewer = await TestClient.connect(url, randomUUID(), { name: `pv_${randomUUID().slice(0, 8)}` });
  viewer.send({ t: "player", name: name.toUpperCase() });
  const page = await viewer.next("player");
  assert.equal(page.profile?.name, name);
  viewer.send({ t: "player", name: "no_such_player" });
  assert.equal((await viewer.next("player", (m) => m.name === "no_such_player")).profile, null);
  // A name that can't be a username is refused outright.
  viewer.send({ t: "player", name: "../etc" } as never);
  assert.equal(await viewer.closed(), 1008);
  for (const client of [member, onlooker]) client.close();
});

test("usage adds up by day", () => {
  const local = new Store(":memory:");
  local.addUsage(60_000, 1_500);
  local.addUsage(60_000, 500);
  const today = local.stats().usage.at(-1)!;
  assert.deepEqual([today.awakeMin, today.cpuMin], [2, 0]);
});

test("a forget pass only forgets: it can't sign anyone in, and a player's pass can't forget", async () => {
  assert.equal(await readPass(await makeForgetPass("user_1")), null);
  assert.equal(await readForgetPass(await makePass({ id: "user_1", name: null })), null);
  const intruder = await TestClient.connect(url, randomUUID(), { guest: true });
  intruder.send({ t: "forget", pass: await makePass({ id: "user_1", name: null }) });
  assert.equal(await intruder.closed(), 1008);
});

test("members and guests alike choose their board, tint and pieces", async () => {
  const member = await TestClient.connect(url, randomUUID(), { name: "looker" });
  const guest = await TestClient.connect(url, randomUUID(), { guest: true });
  for (const client of [member, guest]) {
    client.send({ t: "look", kind: "board", id: "wood" });
    client.send({ t: "look", kind: "tint", id: "neon" });
    client.send({ t: "look", kind: "pieces", id: "crisp" });
  }
  const crisp = (m: { profile: { looks: { pieces: string } } }) => m.profile.looks.pieces === "crisp";
  assert.deepEqual((await member.next("profile", crisp)).profile.looks, { board: "wood", pieces: "crisp", tint: "neon" });
  assert.deepEqual((await guest.next("profile", crisp)).profile.looks, { board: "wood", pieces: "crisp", tint: "neon" });
  member.close();
  guest.close();
});

test("a weapon is worn only once its feat is found", async () => {
  const member = await TestClient.connect(url, randomUUID(), { name: "warrior" });
  member.send({ t: "wear", slot: "weapon", id: "sword" });
  assert.equal((await member.next("profile")).profile.weapon ?? null, null);
  store.award(member.member, "family-fork");
  member.send({ t: "wear", slot: "weapon", id: "sword" });
  assert.equal((await member.next("profile", (m) => m.profile.weapon === "sword")).profile.weapon, "sword");
  member.send({ t: "wear", slot: "weapon", id: null });
  assert.equal((await member.next("profile", (m) => !m.profile.weapon)).profile.weapon, null);
  member.close();
});

test("Rookie and Pro keep their ratings; Boss rolls one between 1900 and 2000 each game", () => {
  const rating = (level: "easy" | "medium" | "hard") => new Game({ id: "bot", timeControl: "3+0", engines: idle, bot: { color: "black", level } }).player("black")!.rating;
  assert.equal(rating("easy"), 800);
  assert.equal(rating("medium"), 1400);
  const boss = Array.from({ length: 200 }, () => rating("hard"));
  assert.ok(boss.every((r) => r >= 1900 && r <= 2000), "within the spread");
  assert.ok(new Set(boss).size > 20, "and it varies");
  const game = new Game({ id: "bot", timeControl: "3+0", engines: idle, bot: { color: "black", level: "hard" } });
  assert.equal(game.player("black")!.rating, game.player("black")!.rating, "the same all game");
});

test("a rating reached against people unlocks its goo, and keeps it", () => {
  const store = new Store(":memory:");
  /** Returns Black's finds. */
  const play = (line: string, open: boolean) => {
    const game = new Game({ id: "t", timeControl: "3+0", engines: idle, store, open });
    const finds: string[] = [];
    const black = { send: (m: ServerMessage) => void (m.t === "finds" && m.side === "black" && finds.push(...m.finds.map(({ id }) => id))) };
    const white = { send: () => {} };
    game.seat(A, "black");
    game.seat(B, "white");
    game.connect(black, A);
    game.connect(white, B);
    line.split(" ").forEach((uci, i) => game.move(i % 2 ? black : white, uci, i + 1));
    return finds.filter((id) => id.startsWith("rank:"));
  };
  const [win, lose] = ["f2f3 e7e5 g2g4 d8h4", "e2e4 f7f6 d2d4 g7g5 d1h5"];
  store.recordGame(A, 1299 - START_RATING, true, "3+0"); // 1299
  assert.deepEqual(play(win, false), ["rank:1300"], "an invite game counts too");
  assert.deepEqual(play(lose, true), []);
  assert.ok(store.standing(A, "3+0").rating < 1300);
  assert.deepEqual(play(win, true), []);
  const gum = GOOS.find(({ id }) => id === "gum")!;
  assert.equal(isUnlocked(gum, store.found(A)), true);
  store.wear(A, "goo", "gum");
  assert.equal(store.player(A).goo, "gum");
});

test("places in the world follow the leaderboard's order, and stop where it does", () => {
  const store = new Store(":memory:");
  const players = Array.from({ length: LEADERS_SHOWN + 2 }, (_, i) => memberToken(`p${i}`));
  players.forEach((token, i) => {
    store.setUsername(token, `player${i}`);
    store.recordGame(token, 500 - i, true, "3+0");
  });
  const leaders = store.leaders(players[0], "3+0");
  assert.deepEqual(players.slice(0, 3).map((token) => store.placeOf(token, "3+0").place), [1, 2, 3]);
  assert.equal(leaders[1].rank, store.placeOf(players[1], "3+0").place);
  assert.equal(store.placeOf(players[LEADERS_SHOWN - 1], "3+0").place, LEADERS_SHOWN);
  assert.deepEqual(store.placeOf(players[LEADERS_SHOWN], "3+0"), {});
  assert.deepEqual(store.placeOf(players[0], "1+1"), {});
  assert.equal(store.profile(players[0]).ranked["3+0"]?.place, 1);
});

test("a goo is announced once, and only to whoever won it", () => {
  const store = new Store(":memory:");
  /** White's and Black's news of White's goos. */
  const play = (line: string) => {
    const news: Record<Color, (string | null)[]> = { white: [], black: [] };
    const game = new Game({ id: "goo", timeControl: "3+0", engines: idle, store });
    const seats = (["white", "black"] as const).map((color) => {
      game.seat(memberToken(color), color);
      const connection = { send: (m: ServerMessage) => void (m.t === "finds" && m.side === "white" && news[color].push(...m.finds.flatMap(({ goo }) => goo ?? []))) };
      game.connect(connection, memberToken(color));
      return connection;
    });
    line.split(" ").forEach((uci, i) => game.move(seats[i % 2], uci, i + 1));
    return news;
  };
  const promote = "a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6";
  assert.deepEqual(play(`${promote} b7a8n`), { white: ["spawn"], black: [] });
  assert.deepEqual(play(`${promote} b7a8r`), { white: [], black: [] });
  assert.ok(isUnlocked(GOOS.find(({ id }) => id === "spawn")!, store.found(memberToken("white"))));
  assert.deepEqual(play("e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6"), { white: ["leftovers", "ice"], black: [] });
});

test("the opening is named for everyone once it's settled, and only once", () => {
  const named = (line: string) => {
    const seen: Record<Color, string[]> = { white: [], black: [] };
    const game = new Game({ id: "opening", timeControl: "3+0", engines: idle });
    const seats = (["white", "black"] as const).map((color) => {
      game.seat(memberToken(color), color);
      const connection = { send: (m: ServerMessage) => void (m.t === "opening" && seen[color].push(m.name)) };
      game.connect(connection, memberToken(color));
      return connection;
    });
    line.split(" ").forEach((uci, i) => game.move(seats[i % 2], uci, i + 1));
    assert.deepEqual(seen.white, seen.black);
    return seen.white;
  };
  // Nothing named goes further.
  assert.deepEqual(named("e2e4 e7e5 e1e2"), ["Bongcloud Attack"]);
  // Named lines go on from 4. b4, so it waits until the game leaves them.
  assert.deepEqual(named("e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4"), []);
  assert.deepEqual(named("e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4 h7h6 h2h3 a7a6"), ["Italian Game: Evans Gambit"]);
});

test("the daily dare pays out once a day and counts days in a row", () => {
  const store = new Store(":memory:");
  assert.equal(store.completeDare("a", 100), 1);
  assert.equal(store.completeDare("a", 100), null);
  assert.equal(store.completeDare("a", 101), 2);
  assert.equal(store.completeDare("a", 103), 1);
});

test("an older database gains the new columns and keeps its players", () => {
  const path = join(mkdtempSync(join(tmpdir(), "arcade-")), "old.db");
  const old = new DatabaseSync(path);
  old.exec("CREATE TABLE players (id TEXT PRIMARY KEY, name INTEGER NOT NULL, bot INTEGER NOT NULL, rating INTEGER NOT NULL, games INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID");
  old.prepare("INSERT INTO players VALUES (?, 1, 2, 1456, 9, 5)").run(createHash("sha256").update("a").digest("hex"));
  old.close();
  const { rating, wins, streak, hat } = new Store(path).profile("a");
  assert.deepEqual([rating, wins, streak, hat], [1456, 5, 0, null]);
});

test("games saved before players were linked are matched to members by name", () => {
  const path = join(mkdtempSync(join(tmpdir(), "arcade-")), "old-games.db");
  const before = new Store(path);
  const ada = memberToken("user_ada");
  before.setUsername(ada, "ada");
  const guest = randomUUID();
  finished("g1", 1, { white: ada, black: null }, before);
  finished("g2", 2, { white: guest, black: ada }, before);
  // A guest who happened to be shown as "ada" isn't her.
  const raw = new DatabaseSync(path);
  raw.exec(`INSERT INTO games (id, chess960, moves, time_control, players, winner, reason, view, ended_at)
    VALUES ('g3', 0, '', '3+0', '{"white":{"name":"ada","bot":1,"rating":1,"goo":null,"hat":null,"dance":null,"streak":0},"black":{"name":"x","bot":1,"rating":1,"goo":"goo","hat":null,"dance":null,"streak":0}}', 'white', 'checkmate', 'white', 3)`);
  raw.exec("DROP INDEX games_white; DROP INDEX games_black; ALTER TABLE games DROP COLUMN white_player; ALTER TABLE games DROP COLUMN black_player;");
  raw.close();
  const after = new Store(path);
  const games = after.history(after.publicProfile("ada")!.id).games;
  assert.deepEqual(games.map((g) => [g.id, g.color]), [["g2", "black"], ["g1", "white"]]);
});

test("people can't take moves back against each other", async () => {
  const players = await newGame();
  await play(players, "e2e4 e7e5");
  const states = players.white.raw.filter((raw) => raw.includes('"t":"state"')).length;
  players.white.send({ t: "takeback" });
  players.white.send({ t: "profile" });
  await players.white.next("profile");
  assert.equal(players.white.raw.filter((raw) => raw.includes('"t":"state"')).length, states);
});

test("finds are announced to both players, saved for the finder, and new only once", async () => {
  const { white, black } = await newGame();
  await play({ white, black }, "e2e4 c7c5");
  const named = (m: Extract<ServerMessage, { t: "finds" }>) => m.finds.some(({ name }) => name === "Sicilian Defense");
  assert.equal((await black.next("finds", named)).finds.find(({ name }) => name === "Sicilian Defense")!.isNew, true);
  const seen = await white.next("finds", named);
  assert.deepEqual([seen.side, seen.finds.every(({ isNew }) => !isNew)], ["black", true]);
  black.send({ t: "profile" });
  assert.deepEqual((await black.next("profile")).profile.found, { "opening:Sicilian Defense": 1 });
});

test("people's games move their clock's rating, invites included; bot games without takebacks move the general one", async () => {
  const { white, black } = await newGame();
  await play({ white, black }, "f2f3 e7e5 g2g4 d8h4");
  const { ratings } = await white.next("end");
  assert.deepEqual(ratings, { white: { rating: START_RATING - FIRST_SWING, change: -FIRST_SWING, streak: 0 }, black: { rating: START_RATING + FIRST_SWING, change: FIRST_SWING, streak: 1 } });
  black.send({ t: "reroll", what: "bot" });
  const { profile } = await black.next("profile");
  assert.deepEqual([profile.rating, profile.games, profile.wins], [START_RATING, 1, 1], "the general rating is for bots");
  const { rating, games, wins } = profile.ranked["3+0"]!;
  assert.deepEqual([rating, games, wins], [START_RATING + FIRST_SWING, 1, 1]);
  assert.ok(profile.found["fool-s-mate"]);
  black.send({ t: "colour", bot: 7 });
  assert.equal((await black.next("profile")).profile.bot, 7, "a member picks their goo's colour");

  for (const takeback of [false, true]) {
    const { human, you } = await botGame();
    "e2e4 e7e5".split(" ").forEach((uci, i) => human.send({ t: "move", uci, ply: i + 1 }));
    if (takeback) {
      human.send({ t: "takeback" });
      const { moves } = (await human.next("state", (m) => !m.state.rated)).state;
      "e2e4 e7e5".split(" ").forEach((uci, i) => i >= moves.length && human.send({ t: "move", uci, ply: i + 1 }));
    }
    human.send({ t: "resign" });
    const end = await human.next("end");
    assert.equal(end.ratings?.[you].change, takeback ? undefined : eloChange(START_RATING, BOT_PLAYERS.easy.rating, 0, 0));
  }
});

test("winning streaks grow, earn badges and end with a loss", () => {
  const store = new Store(":memory:");
  const badges: string[] = [];
  const streaks = [true, true, true, false].map((win) => {
    const game = new Game({ id: "t", timeControl: "3+0", engines: idle, store, bot: { color: "white", level: "easy" } });
    let streak = -1;
    const connection = {
      send: (m: ServerMessage) => {
        if (m.t === "end") streak = m.ratings!.black.streak;
        if (m.t === "finds" && m.side === "black") badges.push(...m.finds.map(({ id }) => id));
      },
    };
    game.connect(connection, A);
    const line = win ? "f2f3 e7e5 g2g4 d8h4" : "e2e4 f7f6 d2d4 g7g5 d1h5";
    line.split(" ").forEach((uci, i) => game.move(connection, uci, i + 1));
    return streak;
  });
  assert.deepEqual(streaks, [1, 2, 3, 0]);
  assert.equal(badges.filter((id) => id === "on-fire").length, 1);
  assert.equal(store.profile(A).bestStreak, 3);
});

test("a bot whose browser has gone doesn't lose on time", async () => {
  const game = new Game({ id: "t", timeControl: "1+1", engines: idle, bot: { color: "black", level: "easy" }, clock: { initialMs: 40, incrementMs: 0 } });
  const result = new Promise<ServerMessage>((resolve) => {
    const connection = { send: (m: ServerMessage) => void (m.t === "end" && resolve(m)) };
    game.connect(connection, A);
    ["e2e4", "e7e5", "d2d4"].forEach((uci, i) => game.move(connection, uci, i + 1));
  });
  assert.deepEqual(((await result) as Extract<ServerMessage, { t: "end" }>).result, { winner: null, reason: "aborted" });
});

test("running out of time loses", async () => {
  const game = new Game({ id: "t", timeControl: "1+1", engines: idle, clock: { initialMs: 60, incrementMs: 0 } });
  const result = new Promise<ServerMessage>((resolve) => {
    const white = { send: (m: ServerMessage) => void (m.t === "end" && resolve(m)) };
    const black = { send: () => {} };
    game.seat(A, "white");
    game.connect(white, A);
    game.connect(black, B);
    game.move(white, "e2e4", 1);
    game.move(black, "e7e5", 2);
  });
  const end = (await result) as Extract<ServerMessage, { t: "end" }>;
  assert.deepEqual(end.result, { winner: "black", reason: "timeout" });
  assert.equal(end.clocks.white, 0);
});

test("a loss on time says how the board stood, and only once the game is over", async () => {
  const losing = { analyse: async () => ({ score: -7.2, mate: null }) };
  const game = new Game({ id: "t", timeControl: "1+1", engines: losing, clock: { initialMs: 400, incrementMs: 0 } });
  const seen: ServerMessage[] = [];
  await new Promise<void>((resolve) => {
    const white = { send: (m: ServerMessage) => void (seen.push(m), m.t === "end" && resolve()) };
    const black = { send: () => {} };
    game.seat(A, "white");
    game.connect(white, A);
    game.connect(black, B);
    game.move(white, "e2e4", 1);
    game.move(black, "e7e5", 2);
  });
  const at = seen.findIndex(({ t }) => t === "end");
  const end = seen[at] as Extract<ServerMessage, { t: "end" }>;
  assert.deepEqual(end.result, { winner: "black", reason: "timeout", balance: { ahead: "black", lead: "crushing" } });
  assert.ok(!JSON.stringify(seen.slice(0, at)).includes("balance"));
});

test("malformed messages are rejected", async () => {
  for (const raw of ["", "null", "[]", "{}", '{"t":"constructor"}', '{"t":"create","timeControl":"toString"}', '{"t":"hello","token":"bot"}', '{"t":"move","uci":1,"ply":1}', '{"t":"emote","id":"toString"}', '{"t":"wear","slot":"hat","id":"nope"}', '{"t":"look","kind":"toString","id":"wood"}', '{"t":"look","kind":"board","id":"nope"}', '{"t":"look","kind":"__proto__","id":"wood"}', '{"t":"story","mission":"nope"}', '{"t":"solve","mission":"cube","moves":["toolong"]}']) {
    assert.equal(parseMessage(raw), null, raw);
  }
  const socket = new WebSocket(url);
  await new Promise((resolve) => socket.once("open", resolve));
  socket.send("garbage");
  assert.equal(await new Promise((resolve) => socket.once("close", resolve)), 1008);
});

test("only allowed sites can connect, floods are cut off, and idle connections are let go", async () => {
  const strict = startServer(0, engines, new Store(":memory:"), { origins: ["https://chess.example"], idleMs: 300 });
  await new Promise((resolve) => strict.once("listening", resolve));
  const address = `ws://localhost:${(strict.address() as AddressInfo).port}`;
  const open = (origin?: string) => new Promise<WebSocket | null>((resolve) => {
    const socket = new WebSocket(address, { origin });
    socket.once("open", () => resolve(socket)).once("error", () => resolve(null));
  });
  const closed = (socket: WebSocket) => new Promise<number>((resolve) => socket.once("close", resolve));
  assert.equal(await open("https://evil.example"), null);
  assert.equal(await open(), null);

  const flooder = (await open("https://chess.example"))!;
  const cut = closed(flooder);
  flooder.send(JSON.stringify({ t: "hello", token: "a".repeat(16) }));
  for (let i = 0; i < 60; i++) flooder.send(JSON.stringify({ t: "profile" }));
  assert.equal(await cut, 1008);

  const idler = (await open("https://chess.example"))!;
  const seeker = (await open("https://chess.example"))!;
  // Only members can look for a game.
  seeker.send(JSON.stringify({ t: "hello", token: "b".repeat(16), pass: await makePass({ id: "seeker", name: null }) }));
  seeker.send(JSON.stringify({ t: "seek", timeControl: "3+0", variant: "standard" }));
  assert.equal(await closed(idler), IDLE_CLOSE);
  assert.equal(seeker.readyState, WebSocket.OPEN);
  seeker.terminate();
  strict.close();
});

test("only matched games count for the leaderboard, separately for each time control", async () => {
  const players = [await TestClient.connect(url), await TestClient.connect(url)];
  const leaders = async (client: TestClient, timeControl: "1+1" | "3+2") => {
    client.send({ t: "leaders", timeControl });
    return (await client.next("leaders", (m) => m.timeControl === timeControl)).leaders;
  };
  for (const client of players) client.send({ t: "seek", timeControl: "1+1", variant: "standard" });
  for (const client of players) client.send({ t: "join", id: (await client.next("created")).id });
  const first = (await players[0].next("state", (m) => m.state.status === "playing")).state.you;
  const [white, black] = first === "white" ? players : players.toReversed();
  await play({ white, black }, "f2f3 e7e5 g2g4 d8h4");
  await black.next("end");
  const board = await leaders(black, "1+1");
  assert.deepEqual(board.map(({ rank, rating, games, wins, you }) => [rank, rating, games, wins, you]), [[1, START_RATING + FIRST_SWING, 1, 1, true], [2, START_RATING - FIRST_SWING, 1, 0, false]]);
  assert.ok(!JSON.stringify(board).includes(createHash("sha256").update(white.token).digest("hex")), "no ids on the wire");
  assert.deepEqual(await leaders(black, "3+2"), []);
  black.send({ t: "profile" });
  const { profile } = await black.next("profile");
  assert.deepEqual([profile.rating, profile.games, profile.ranked], [START_RATING, 1, { "1+1": { rating: START_RATING + FIRST_SWING, games: 1, wins: 1, place: 1 } }]);
});

test("the lobby's top game is the strongest one on, and its result stays up for a moment", (t) => {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.now() });
  t.after(() => mock.timers.reset());
  const store = new Store(":memory:");
  const lobby = new Lobby(idle, store);
  const start = (name: string, rating: number) => {
    let id = "";
    const players = [0, 1].map((n) => {
      const token = memberToken(`${name}-player-number-${n}`);
      store.recordGame(token, rating - START_RATING, true, "3+0");
      return { token, connection: { send: (m) => m.t === "created" && (id = m.id) } as Connection };
    });
    for (const { token, connection } of players) lobby.seek(token, connection, { timeControl: "3+0", variant: "standard" });
    const game = lobby.find(id)!;
    for (const { token, connection } of players) game.connect(connection, token);
    const move = (uci: string) => players.forEach(({ connection }) => game.move(connection, uci, game.moves.length + 1));
    return { id, move, resign: () => game.resign(players[0].connection) };
  };
  const seen: (TopGame | null)[] = [];
  const follower: Connection = { send: (m) => m.t === "top" && seen.push(m.game) };
  lobby.top.follow(follower);
  assert.ok(seen.length === 1 && !seen[0]);

  const weak = start("weak", 1100);
  weak.move("e2e4");
  assert.equal(seen.length, 1, "not until both sides have moved");
  weak.move("e7e5");
  const strong = start("strong", 1900);
  strong.move("d2d4");
  strong.move("d7d5");
  const middling = start("middling", 1500);
  middling.move("c2c4");
  middling.move("c7c5");
  weak.move("g1f3");
  assert.deepEqual(seen.slice(1).map((game) => game!.id), [weak.id, strong.id]);
  assert.deepEqual([seen[2]!.lastMove, seen[2]!.moves, seen[2]!.players.white.rating, "winner" in seen[2]!], ["d7d5", 2, 1900, false]);

  strong.resign();
  assert.ok(seen.at(-1)!.id === strong.id && seen.at(-1)!.winner);
  mock.timers.tick(TOP_HOLD_MS);
  assert.equal(seen.at(-1)!.id, middling.id);
  middling.resign();
  weak.resign();
  mock.timers.tick(TOP_HOLD_MS);
  assert.ok(seen.at(-1)!.id === middling.id && seen.at(-1)!.winner, "stays up when nothing else is on");

  lobby.disconnected(follower);
  const count = seen.length;
  const next = start("next", 1300);
  next.move("e2e4");
  next.move("e7e5");
  assert.equal(seen.length, count);
  lobby.top.follow(follower);
  assert.equal(seen.at(-1)!.id, next.id);
});

test("the leaderboard shows the top hundred players, plus your own place below them", () => {
  const store = new Store(":memory:");
  const player = (i: number) => memberToken(`player-${i}`);
  const count = LEADERS_SHOWN + 10;
  for (let i = 0; i < count; i++) {
    store.setUsername(player(i), `player_${i}`);
    store.recordGame(player(i), i, true, "3+0");
  }
  const best = START_RATING + count - 1;
  const top = store.leaders(player(count - 1), "3+0");
  assert.deepEqual([top.length, top[0].rating, top[0].you, top[0].name, top[LEADERS_SHOWN - 1].rank], [LEADERS_SHOWN, best, true, `player_${count - 1}`, LEADERS_SHOWN]);
  const low = store.leaders(player(0), "3+0");
  assert.deepEqual([low.length, low[LEADERS_SHOWN].rank, low[LEADERS_SHOWN].you, low[LEADERS_SHOWN].rating], [LEADERS_SHOWN + 1, count, true, START_RATING]);
  assert.equal(store.leaders("stranger", "3+0").length, LEADERS_SHOWN);
  // Ratings from before accounts, kept by a browser token, stay off the board.
  store.recordGame("an-old-anonymous-browser-token", 500, true, "3+0");
  assert.equal(store.leaders("stranger", "3+0")[0].rating, best);
});

test("guests play the bots unrated, can't play people, keep nothing, and can't dress up or start the story", async () => {
  const guest = await TestClient.connect(url, randomUUID(), { guest: true });
  const member = await TestClient.connect(url, randomUUID(), { name: "pawn_storm" });
  guest.send({ t: "create", timeControl: "3+0", variant: "standard" });
  guest.send({ t: "seek", timeControl: "3+0", variant: "standard" });
  member.send({ t: "create", timeControl: "3+0", variant: "standard" });
  const { id } = await member.next("created");
  member.send({ t: "join", id });
  guest.send({ t: "join", id });
  const watching = await guest.next("state");
  assert.equal(watching.state.watching, true, "a guest following an invite watches");
  assert.equal(watching.state.status, "waiting", "and the seat stays free for a member");
  assert.equal(guest.raw.filter((raw) => raw.includes('"t":"created"')).length, 0, "guests can't invite or seek");

  guest.send({ t: "bot", timeControl: "3+0", variant: "standard", level: "easy" });
  const { id: botGame } = await guest.next("created");
  guest.send({ t: "join", id: botGame });
  const { state } = await guest.next("state", (m) => m.state.status === "playing" && !m.state.watching);
  assert.equal(state.rated, false, "a guest's game against the bot isn't rated");
  assert.equal(state.players[state.you]!.guest, true);
  guest.send({ t: "resign" });
  assert.equal((await guest.next("end")).ratings, null);

  guest.send({ t: "wear", slot: "hat", id: null });
  guest.send({ t: "reroll", what: "bot" });
  guest.send({ t: "profile" });
  const first = (await guest.next("profile")).profile;
  guest.send({ t: "reroll", what: "bot" });
  guest.send({ t: "colour", bot: first.bot + 1 });
  guest.send({ t: "profile" });
  const { profile } = await guest.next("profile");
  assert.equal(profile.member, false);
  assert.equal(profile.bot, first.bot, "no new colours");
  assert.deepEqual(profile.found, {}, "no badges");
  const created = () => guest.raw.filter((raw) => raw.includes('"t":"created"')).length;
  const before = created();
  guest.send({ t: "story", mission: "quarter" });
  guest.send({ t: "profile" });
  await guest.next("profile");
  assert.equal(created(), before, "no story");
  guest.close();
  member.close();
});

test("a forged pass is a guest, and signing in mid-visit says hello as the member", async () => {
  const token = randomUUID();
  const forged = await TestClient.connect(url, token, { guest: true });
  forged.send({ t: "hello", token, pass: "not.a.pass" });
  forged.send({ t: "profile" });
  assert.equal((await forged.next("profile")).profile.member, false);
  forged.send({ t: "hello", token, pass: await makePass({ id: token, name: "late_joiner" }) });
  forged.send({ t: "profile" });
  const { profile } = await forged.next("profile");
  assert.deepEqual([profile.member, profile.name], [true, "late_joiner"]);
  forged.close();
});

test("people playing counts two in a game between people and one in a game against a bot", () => {
  const store = new Store(":memory:");
  const lobby = new Lobby(idle, store);
  const terms = { timeControl: "3+0", variant: "standard" } as const;
  const me: Connection = { send: () => {} };
  lobby.playBot(MINE, terms, "easy").connect(me, MINE);
  let id = "";
  const people = [0, 1].map((n) => ({ token: memberToken(`counted-player-number-${n}`), connection: { send: (m) => m.t === "created" && (id = m.id) } as Connection }));
  for (const { token, connection } of people) lobby.seek(token, connection, terms);
  for (const { token, connection } of people) lobby.find(id)!.connect(connection, token);
  assert.equal(lobby.players(), 3);
  lobby.abortAll();
});

test("with no one playing, the bots play each other on the homepage, count for nothing, and give way to a real game", async (t) => {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.now() });
  t.after(() => mock.timers.reset());
  const store = new Store(":memory:");
  // Always the first legal move: enough to keep a game going.
  const play = async ({ moves }: { moves: string[] }) => [...positionAfter(moves).allDests()].flatMap(([from, to]) => [...to].map((to) => makeUci({ from, to })))[0] ?? null;
  const lobby = new Lobby({ analyse: async () => null, play }, store);
  const seen: (TopGame | null)[] = [];
  lobby.top.follow({ send: (m) => m.t === "top" && seen.push(m.game) });
  const moves = async (n: number) => {
    for (let i = 0; i < n; i++) {
      await new Promise((resolve) => setImmediate(resolve));
      mock.timers.tick(5_000);
    }
  };

  lobby.startHouse();
  await moves(2);
  const house = seen.at(-1)!;
  assert.ok(house && house.moves >= 2, "on the homepage once both sides have moved");
  const bots = Object.values(BOT_PLAYERS).map(({ name }) => name);
  assert.ok(bots.includes(house.players.white.name) && bots.includes(house.players.black.name), "under the bots' own names");
  lobby.startHouse();
  const live = lobby.live();
  assert.equal(live.t === "live" && live.games.length, 1, "one at a time");
  assert.equal(lobby.players(), 0, "nobody is playing");

  await moves(6);
  assert.ok(seen.at(-1)!.moves > house.moves, "it carries on by itself");

  const players = [0, 1].map((n) => ({ token: memberToken(`real-player-number-${n}`), connection: { send: () => {} } as Connection }));
  let id = "";
  players[1].connection.send = (m) => void (m.t === "created" && (id = m.id));
  for (const { token, connection } of players) lobby.seek(token, connection, { timeControl: "3+0", variant: "standard" });
  const game = lobby.find(id)!;
  for (const { token, connection } of players) game.connect(connection, token);
  for (const uci of ["e2e4", "e7e5"]) players.forEach(({ connection }) => game.move(connection, uci, game.moves.length + 1));
  assert.equal(seen.at(-1)!.id, id, "a real game takes the homepage at once");

  lobby.abortAll();
  assert.equal(store.gamesPlayed(), 1, "only the real game is kept");
});
