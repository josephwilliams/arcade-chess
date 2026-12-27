import assert from "node:assert/strict";
import { test } from "node:test";
import { TOOLS } from "./mcp";

test("the public MCP tools search badges and openings", () => {
  assert.ok(TOOLS.list_badges.run("smothered").badges.some(({ name }) => name === "Smothered mate"));
  const { families, lines } = TOOLS.list_openings.run("najdorf");
  assert.deepEqual(families.map(({ name }) => name), ["Sicilian Defense"]);
  assert.ok(lines.every((line) => /najdorf/i.test(line)));
  assert.match(TOOLS.get_rules.run().rules, /FATALITY/);
});
