import assert from "node:assert/strict";
import { test } from "node:test";
import { applyLooks, LOOKS_SCRIPT } from "./looks";

/** Just enough of a page: the root element's dataset and style, and localStorage. */
function fakePage() {
  const props = new Map<string, string>();
  const stored = new Map<string, string>();
  const root = { dataset: {} as Record<string, string>, style: { setProperty: (name: string, value: string) => props.set(name, value) } };
  Object.assign(globalThis, {
    document: { documentElement: root },
    localStorage: { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) },
  });
  return { root, props, stored };
}

test("looks go on the page as square colours, tint filters and a piece set, and are remembered", () => {
  const { root, props, stored } = fakePage();
  applyLooks({ board: "wood", pieces: "crisp", tint: "neon" });
  assert.equal(root.dataset.pieces, "crisp");
  assert.deepEqual(Object.fromEntries(props), {
    "--square-light": "#f0d9b5",
    "--square-dark": "#b58863",
    "--tint-white": "url(#tint-neon-white)",
    "--tint-black": "url(#tint-neon-black)",
  });
  assert.ok(stored.get("looks"));
  applyLooks({ board: "arcade", pieces: "pixel", tint: "classic" });
  assert.equal(props.get("--tint-white"), "none");
});

test("the script before first paint puts back what was remembered, and shrugs off junk", () => {
  const first = fakePage();
  applyLooks({ board: "mint", pieces: "crisp", tint: "forest" });
  const remembered = first.stored.get("looks")!;
  const page = fakePage();
  page.stored.set("looks", remembered);
  new Function(LOOKS_SCRIPT)();
  assert.equal(page.root.dataset.pieces, "crisp");
  assert.equal(page.props.get("--square-dark"), "#6fa97a");
  assert.equal(page.props.get("--tint-black"), "url(#tint-forest-black)");
  for (const junk of ["{", "null", "[]"]) {
    const broken = fakePage();
    broken.stored.set("looks", junk);
    assert.doesNotThrow(() => new Function(LOOKS_SCRIPT)());
  }
});
