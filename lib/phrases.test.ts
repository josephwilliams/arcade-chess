import assert from "node:assert/strict";
import { test } from "node:test";
import { lineFor } from "./chatter";
import { BANNER_NODS, bannerFor, blunderComboFor, comboWord, endingFor, critterLine, huntLine, nodLine, openingNod, quietFor, shoutFor, solvedLine, type Nod, type Quiet } from "./phrases";
import { PROFANE, setProfane } from "./profanity";

const saved = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  value: { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) },
});

const QUIET: Quiet[] = ["quiet", "capture", "check", "castle", "promotion"];
const SWEARING = /fuck|shit|dam[nm]|\bass|hell\b|bitch|bastard|piss|crap/i;

function checkCallOuts() {
  for (const effect of ["brutality", "sacrifice", "finish_him", "fatality"] as const) {
    const collect = (viewer: "white" | "black" | null) => Array.from({ length: 300 }, () => bannerFor(effect, "white", viewer)!);
    const [winner, loser, crowd] = [collect("white"), collect("black"), collect(null)];
    assert.ok(new Set(winner).size >= 12 && new Set(loser).size >= 12, effect);
    assert.ok(!loser.some((line) => winner.includes(line)), effect);
    assert.ok(crowd.every((line) => winner.includes(line)), effect);
    assert.ok(winner.every((line, i) => line !== winner[i - 1]), effect);
    for (const line of [...winner, ...loser]) assert.ok(line.split(" ").length <= 3 && line.split(" ").every((word) => word.length <= 12), line);
  }
  assert.notEqual(shoutFor("crack", "white", "white"), null);
  assert.equal(endingFor({ winner: null, reason: "aborted" }, "white"), null);
  assert.ok(endingFor({ winner: "white", reason: "timeout" }, "black"));
  assert.ok(endingFor({ winner: null, reason: "stalemate" }, "white"));
}

/** A lot of everything a player could be shown. */
const sample = () =>
  Array.from({ length: 300 }, (_, i) => [
    huntLine(),
    solvedLine(),
    ...(["hog", "pigs", "octopus"] as const).flatMap((critter) => [critterLine(critter, "white", "white"), critterLine(critter, "white", "black")]),
    ...[2, 3, 4, 9].flatMap((count) => [blunderComboFor(count, "white", "white"), blunderComboFor(count, "white", "black")]),
    ...(["crack", "escaped", "pulse", "explosion", "brutality", "sacrifice", "finish_him", "fatality"] as const).flatMap((effect) =>
      (["white", "black"] as const).flatMap((viewer) => [bannerFor(effect, "white", viewer), shoutFor(effect, "white", viewer)]),
    ),
    ...QUIET.flatMap((kind) => [quietFor(kind, "white", "white"), quietFor(kind, "white", "black")]),
    endingFor({ winner: "white", reason: i % 2 ? "resign" : "timeout" }, i % 3 ? "white" : "black"),
    endingFor({ winner: null, reason: "stalemate" }, null),
    comboWord(2 + (i % 12)),
    ...["Rookie", "Pro", "Boss"].map((bot) => lineFor(null, bot, (["start", "ouch", "gloat", "capture", "won", "lost"] as const)[i % 6])),
  ]).flat().filter((line) => line !== null);

test("call-outs speak to whoever is looking, vary, and never repeat straight away", checkCallOuts);

test("nobody is sworn at unless they turn profane mode on", () => {
  assert.deepEqual(sample().filter((line) => SWEARING.test(line)), []);
  setProfane(true);
  checkCallOuts();
  const swearing = sample().filter((line) => SWEARING.test(line));
  assert.ok(swearing.length > sample().length * 0.8);
  assert.ok(PROFANE.combos.every((word) => word.split(" ").every((part) => part.length <= 12)));
  setProfane(false);
  assert.deepEqual(sample().filter((line) => SWEARING.test(line)), []);
});

test("nods are clean and banners stay short", () => {
  const nods: Nod[] = ["rook", "queen", "b4", "stafford", "c4", "f6"];
  const lines = () => nods.flatMap((nod) => Array.from({ length: 20 }, () => nodLine(nod)));
  assert.ok(lines().every((line) => line && !SWEARING.test(line)));
  for (const nod of BANNER_NODS) for (const line of Array.from({ length: 20 }, () => nodLine(nod))) assert.ok(line.split(" ").length <= 4 && line.split(" ").every((word) => word.length <= 12), line);
  assert.equal(openingNod("Italian Game: Evans Gambit Accepted"), "b4");
  assert.equal(openingNod("Petrov's Defense: Stafford Gambit"), "stafford");
  assert.equal(openingNod("Sicilian Defense"), null);
});

test("each bot has its own lines for every moment, clean and profane", async () => {
  const { BOTS } = await import("./chatter");
  const { PROFANE_BOTS } = await import("./profanity");
  const { BOT_PLAYERS } = await import("../shared/tuning");
  const names = Object.values(BOT_PLAYERS).map(({ name }) => name).sort();
  assert.deepEqual(Object.keys(BOTS).sort(), names);
  assert.deepEqual(Object.keys(PROFANE_BOTS).sort(), names);
  for (const lines of [...Object.values(BOTS), ...Object.values(PROFANE_BOTS)]) {
    assert.deepEqual(Object.keys(lines).sort(), ["capture", "gloat", "lost", "ouch", "start", "won"]);
    for (const said of Object.values(lines)) assert.ok(said.length >= 2 && said.every((line) => line.trim().length > 0));
  }
});
