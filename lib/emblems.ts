import type { Rank, Tier } from "@/shared/ranks";

/**
 * Rank emblems, as 16×16 pixel maps. o outline, d shade, b body, l shine, g gem, h the gem's glint.
 * Each tier paints a shape in its own colours; pips underneath count the division.
 */
const SHIELD = [
  "................",
  "................",
  "..oooooooooooo..",
  "..ollllllllbbo..",
  "..olbbbbbbbbdo..",
  "..olbbbggbbbdo..",
  "..olbbgghgbbdo..",
  "..olbbggggbbdo..",
  "..olbbbggbbbdo..",
  "..obbbbbbbbbdo..",
  "...obbbbbbbdo...",
  "....obbbbbdo....",
  ".....obbbdo.....",
  "......obdo......",
  ".......oo.......",
  "................",
];

const WINGS: Record<number, [string, string]> = { 2: [".o", "o."], 3: ["ol", "lo"], 4: ["ol", "lo"], 5: ["od", "do"], 6: [".o", "o."] };
const WINGED = SHIELD.map((row, y) => (WINGS[y] ? WINGS[y][0] + row.slice(2, 14) + WINGS[y][1] : row));

const GEM = [
  "................",
  "................",
  "....oooooooo....",
  "...ollllllbbo...",
  "..ollhbbbbbddo..",
  ".oooooooooooooo.",
  "..olbbbbbbbbdo..",
  "...olbbbbbbdo...",
  "....olbbbbdo....",
  ".....olbbdo.....",
  "......obdo......",
  ".......oo.......",
  "................",
  "................",
  "................",
  "................",
];

const CROWNED = [
  "...o...oo...o...",
  "..ogo.ohho.ogo..",
  "..oggoggggoggo..",
  "..oooooooooooo..",
  ...SHIELD.slice(3, 15),
];

const STAR = [
  ".......oo.......",
  "......olbo......",
  "......olbo......",
  ".....olbbdo.....",
  "ooooollbbbddoooo",
  ".olllbbggbbbddo.",
  "..olbbghgbbbdo..",
  "...obbgggbbdo...",
  "....obbbbbdo....",
  "...obbbddbbdo...",
  "...obbdoobbdo...",
  "..obbdo..obddo..",
  "..obdo....obdo..",
  "..oo........oo..",
  "................",
  "................",
];

/** Astral: a ringed planet. */
const PLANET = [
  "................",
  ".....oooooo.....",
  "...oolllbbboo...",
  "..olllbbbbbbdo..",
  "..olbbbbbbbbdo..",
  "hgolbbbbbbbbdogh",
  ".ohhggggggggggo.",
  "..oggggggggggo..",
  "..odbbbbbbbddo..",
  "...oddbbbbddo...",
  "....ooddddoo....",
  "......oooo......",
  "................",
  "................",
  "................",
  "................",
];

/** Ethereal: an open eye, glowing. */
const EYE = [
  ".......hh.......",
  "..h....hh....h..",
  "...h...ll...h...",
  "................",
  ".....oooooo.....",
  "...oollllbboo...",
  ".oollbbggbbbdoo.",
  "olbbbgghhggbbbdo",
  "odbbbggggggbbbdo",
  ".oodbbbggbbbdoo.",
  "...ooddddddoo...",
  ".....oooooo.....",
  "................",
  "...h...ll...h...",
  "..h....hh....h..",
  ".......hh.......",
];

const SHAPES: Record<Tier["shape"], string[]> = { shield: SHIELD, winged: WINGED, gem: GEM, crowned: CROWNED, planet: PLANET, eye: EYE, star: STAR };
const SLOTS = "odblgh";

export interface EmblemPath {
  fill: string;
  d: string;
}

/** The emblem as one path per colour, on a 16×20 grid: the shape, then a row of pips for the division. */
export function emblem({ tier, division }: Pick<Rank, "tier" | "division">): EmblemPath[] {
  const rows = [...SHAPES[tier.shape], "................", ...pips(division)];
  return [...SLOTS].flatMap((slot, i) => {
    let d = "";
    rows.forEach((row, y) => {
      for (const match of row.matchAll(new RegExp(`${slot}+`, "g"))) d += `M${match.index} ${y}h${match[0].length}v1h-${match[0].length}z`;
    });
    return d ? [{ fill: tier.colors[i], d }] : [];
  });
}

/** Two rows of pips, centred: two pixels each, a pixel apart, with an outline. */
function pips(division: number): string[] {
  if (!division) return ["................", "................"];
  const width = division * 3 - 1;
  const left = Math.floor((16 - width) / 2);
  const row = Array.from({ length: division }, () => "bb").join(".");
  const line = ".".repeat(left) + row + ".".repeat(16 - left - width);
  return [line, line.replace(/b/g, "d")];
}

