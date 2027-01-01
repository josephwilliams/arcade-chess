import assert from "node:assert/strict";
import { test } from "node:test";
import { RANKS } from "@/shared/ranks";
import { emblem } from "./emblems";

/** The pixels an emblem paints, as "x,y" strings, from its paths of one-pixel-high runs. */
function pixels(rank: (typeof RANKS)[number]) {
  const painted: string[] = [];
  for (const { d } of emblem(rank)) {
    for (const [, x, y, width] of d.matchAll(/M(\d+) (\d+)h(\d+)/g)) {
      for (let i = 0; i < Number(width); i++) painted.push(`${Number(x) + i},${y}`);
    }
  }
  return painted;
}

test("every rank draws an emblem inside its 16×20 grid, with no pixel painted twice", () => {
  for (const rank of RANKS) {
    const painted = pixels(rank);
    assert.ok(painted.length > 40, rank.name);
    assert.equal(new Set(painted).size, painted.length, `${rank.name} paints a pixel twice`);
    for (const pixel of painted) {
      const [x, y] = pixel.split(",").map(Number);
      assert.ok(x >= 0 && x < 16 && y >= 0 && y < 20, `${rank.name} paints outside at ${pixel}`);
    }
  }
});

test("every colour an emblem uses is its tier's", () => {
  for (const rank of RANKS) for (const { fill } of emblem(rank)) assert.ok(rank.tier.colors.includes(fill as never), `${rank.name}: ${fill}`);
});

test("pips under the emblem count the division, and Arcade Legend has none", () => {
  for (const rank of RANKS) {
    const xs = pixels(rank).filter((pixel) => pixel.endsWith(",17")).map((pixel) => Number(pixel.split(",")[0])).sort((a, b) => a - b);
    const runs = xs.filter((x, i) => i === 0 || x !== xs[i - 1] + 1).length;
    assert.equal(runs, rank.division, rank.name);
  }
});

test("divisions of a tier share a picture; tiers don't", () => {
  const shape = (rank: (typeof RANKS)[number]) => pixels(rank).filter((pixel) => Number(pixel.split(",")[1]) < 16).sort().join(" ");
  const byTier = new Map<string, string>();
  for (const rank of RANKS) {
    const drawn = shape(rank);
    if (byTier.has(rank.tier.id)) assert.equal(drawn, byTier.get(rank.tier.id), rank.name);
    byTier.set(rank.tier.id, drawn);
  }
  const shapes = new Set([...new Set(RANKS.map(({ tier }) => tier.shape))].map((name) => byTier.get(RANKS.find(({ tier }) => tier.shape === name)!.tier.id)));
  assert.equal(shapes.size, 7, "seven different shapes");
});
