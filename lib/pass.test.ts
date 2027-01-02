import assert from "node:assert/strict";
import { test } from "node:test";
import { SignJWT } from "jose";
import { isMember, makeServerReport, makePass, memberToken, readServerReport, readPass } from "./pass";

process.env.PLAYER_PASS_SECRET = "a-secret-only-for-this-test";

test("a pass says who it's for, and only our secret makes one that reads", async () => {
  assert.deepEqual(await readPass(await makePass({ id: "user_1", name: "pawn_storm" })), { id: "user_1", name: "pawn_storm" });
  assert.deepEqual(await readPass(await makePass({ id: "user_2", name: null })), { id: "user_2", name: null });
  const forged = await new SignJWT({ name: "x" }).setProtectedHeader({ alg: "HS256" }).setSubject("user_1").setExpirationTime("10m").sign(new TextEncoder().encode("someone-else"));
  assert.equal(await readPass(forged), null);
  assert.equal(await readPass("not.a.pass"), null);
  assert.equal(await readPass(""), null);
});

test("an expired pass doesn't read", async () => {
  const key = new TextEncoder().encode(process.env.PLAYER_PASS_SECRET);
  const old = await new SignJWT({ name: "x" }).setProtectedHeader({ alg: "HS256" }).setSubject("user_1").setIssuedAt(0).setExpirationTime(60).sign(key);
  assert.equal(await readPass(old), null);
});

test("without a secret, nobody gets a pass and none reads", async () => {
  const pass = await makePass({ id: "user_1", name: null });
  const secret = process.env.PLAYER_PASS_SECRET;
  delete process.env.PLAYER_PASS_SECRET;
  try {
    await assert.rejects(makePass({ id: "user_1", name: null }));
    assert.equal(await readPass(pass), null);
  } finally {
    process.env.PLAYER_PASS_SECRET = secret;
  }
});

test("members' tokens are told apart from guests'", () => {
  assert.ok(isMember(memberToken("user_1")));
  assert.equal(isMember("a-browser-token"), false);
  assert.notEqual(memberToken("user_1"), memberToken("user_2"));
});

test("the game server's reports are signed, read back, and never pass as a player", async () => {
  const report = await makeServerReport({ load: 0.42, playing: 12, games: 300 });
  assert.deepEqual(await readServerReport(report), { load: 0.42, playing: 12, games: 300 });
  assert.equal(await readPass(report), null);
  assert.equal(await readServerReport(await makePass({ id: "user_1", name: "a" })), null);
  assert.equal(await readServerReport(report.slice(0, -2) + "xx"), null);
});
