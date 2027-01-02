import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { notify } from "./tinyowl";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.TINYOWL_API_KEY;
});

test("without a key, nothing is sent", async () => {
  globalThis.fetch = () => assert.fail("sent without a key");
  assert.equal(await notify("t", "b"), false);
});

test("an alert goes to the Arcade Chess group only, with the key, and a failure is reported, not thrown", async () => {
  process.env.TINYOWL_API_KEY = "owl_test";
  const sent: RequestInit[] = [];
  globalThis.fetch = async (_url, init) => (sent.push(init!), new Response(null, { status: 200 }));
  assert.equal(await notify("500 people on at once", "Now 512."), true);
  const body = JSON.parse(String(sent[0].body));
  assert.deepEqual(body.groups, ["arcade-chess"]);
  assert.match(body.title, /500 people on at once/);
  assert.equal((sent[0].headers as Record<string, string>).Authorization, "Bearer owl_test");

  globalThis.fetch = async () => new Response(null, { status: 500 });
  assert.equal(await notify("t", "b"), false);
  globalThis.fetch = async () => Promise.reject(new Error("offline"));
  assert.equal(await notify("t", "b"), false);
});
