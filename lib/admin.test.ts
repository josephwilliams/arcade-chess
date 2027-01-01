import assert from "node:assert/strict";
import { test } from "node:test";
import { isAdminEmail } from "./admin";

const verified = (emailAddress: string) => ({ emailAddress, verification: { status: "verified" } });

test("only a verified address on the list is an admin", () => {
  const list = "boss@example.com, second@example.com";
  assert.equal(isAdminEmail([verified("boss@example.com")], list), true);
  assert.equal(isAdminEmail([verified("BOSS@Example.com")], list), true);
  assert.equal(isAdminEmail([verified("second@example.com")], list), true);
  assert.equal(isAdminEmail([verified("someone@example.com")], list), false);
  assert.equal(isAdminEmail([{ emailAddress: "boss@example.com", verification: { status: "unverified" } }], list), false);
  assert.equal(isAdminEmail([{ emailAddress: "boss@example.com", verification: null }], list), false);
  assert.equal(isAdminEmail([], list), false);
});

test("a near miss isn't an admin", () => {
  const list = "boss@example.com";
  assert.equal(isAdminEmail([verified("boss@example.com.evil.io")], list), false);
  assert.equal(isAdminEmail([verified("xboss@example.com")], list), false);
  assert.equal(isAdminEmail([verified("boss@example.co")], list), false);
});

test("no list, no admins", () => {
  assert.equal(isAdminEmail([verified("boss@example.com")], ""), false);
  assert.equal(isAdminEmail([verified("")], ""), false);
  assert.equal(isAdminEmail([verified("")], " , "), false);
});
