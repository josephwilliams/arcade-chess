import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { fromThisSite, readJson } from "./http";

const post = (headers: Record<string, string>, body = "{}") => new Request("https://arcadechess.org/api/username", { method: "POST", headers, body });

test("only this site's own pages pass", () => {
  assert.equal(fromThisSite(post({ origin: "https://arcadechess.org", "sec-fetch-site": "same-origin" })), true);
  assert.equal(fromThisSite(post({})), true);
  assert.equal(fromThisSite(post({ origin: "https://evil.example", "sec-fetch-site": "cross-site" })), false);
  assert.equal(fromThisSite(post({ "sec-fetch-site": "same-site" })), false);
  assert.equal(fromThisSite(post({ origin: "https://evil.example" })), false);
  assert.equal(fromThisSite(post({ origin: "https://arcadechess.org.evil.example" })), false);
  assert.equal(fromThisSite(post({ origin: "null" })), false);
});

test("bodies are read only when they're small JSON of the right shape", async () => {
  const schema = z.object({ username: z.string().max(20) });
  const json = { "content-type": "application/json" };
  assert.deepEqual(await readJson(post(json, '{"username":"ok"}'), schema), { username: "ok" });
  assert.equal(await readJson(post(json, '{"username":5}'), schema), null);
  assert.equal(await readJson(post(json, "not json"), schema), null);
  assert.equal(await readJson(post({ "content-type": "text/plain" }, '{"username":"ok"}'), schema), null);
  assert.equal(await readJson(post(json, JSON.stringify({ username: "x".repeat(5000) })), schema), null);
  assert.equal(await readJson(post(json, '{"__proto__":{"admin":true},"username":"ok"}'), schema).then((v) => (v as { admin?: boolean }).admin), undefined);
});
