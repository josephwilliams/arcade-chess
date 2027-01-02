import { hash, seeded } from "./random";

/** 8x8 icons, one row per string. */
const ICONS: Record<string, string> = {
  Streaks: "...#.... ..##.... .###..#. .####.## ######## ###..### .##..##. ..####..",
  Dares: "...##... ...##... ...##... ...##... ...##... ........ ...##... ...##...",
  Story: "...##... ..####.. .######. ######## #.#..#.# ........ ...##... ..#..#..",
  Call: ".##..... ####.... ###..... .##..... ..##.... ...##.## ....#### .....##.",
  Openings: "######.. #....### #.##.#.# #....#.# #.##.#.# #....#.# ######.# .#######",
  Openers: "##...... ####.... ######.. ######## ######.. ####.... ##...... ........",
  Pawns: "...##... ..####.. ..####.. ...##... ..####.. ...##... ..####.. .######.",
  Castling: "#.#..#.# ######## .######. ..####.. ..####.. ..####.. .######. ########",
  Checks: "...###.. ..###... .###.... ######.. ...###.. ..###... .##..... #.......",
  Tactics: "#..##..# #..##..# #..##..# ######## .######. ...##... ...##... ...##...",
  Captures: "......## .....### #...###. ##.###.. .####... ..###... .##.##.. ##...##.",
  Pieces: "...#.... ..####.. .###.##. .####### ..##.### ..####.. .#####.. ########",
  Kings: "...##... .######. ...##... ##.##.## ######## ######## .######. .######.",
  Promotions: "...##... ..####.. .######. ######## ...##... ...##... ...##... ...##...",
  Checkmates: ".######. ######## #..##..# #..##..# ######## .######. .#.##.#. ........",
  Results: "######## #.####.# #.####.# .######. ..####.. ...##... ...##... .######.",
  "pawn-cube": "###..### ###..### ###..### ........ ........ ###..### ###..### ###..###",
  "pawn-wall": "##.##.## ##.##.## ........ #.##.##. #.##.##. ........ ##.##.## ##.##.##",
  "pawn-diamond": "...##... ..####.. .##..##. ##....## ##....## .##..##. ..####.. ...##...",
  bongcloud: "........ ..###... .######. ######## ######## ........ .#..#..# #..#..#.",
  "holy-hell": "...#.... ..##..#. .####.## .####### ######## ###..### .##..##. ..####..",
  "smothered-mate": "######## #......# #.#..#.# #......# #..##..# #.#..#.# #......# ########",
  "double-check": "##...##. .##...## ..##...# .##...## ##...##. .##...## ..##...# ........",
  "giant-killer": ".#....#. ..#..#.. ...##... ######## ...##... ...##... ..#..#.. .#....#.",
  stalemate: "######## #......# ######## ........ ........ ######## #......# ########",
  "flawless-victory": "...##... ...##... ######## .######. ..####.. .######. .##..##. ##....##",
};
const SHAPES = {
  shield: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 6],
  round: [5, 3, 2, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 2, 3, 5],
  hexagon: [4, 3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4],
  plate: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
};

const cache = new Map<string, string>();

/** A 16x16 badge as an image URL. The icon says what kind it is; colours, shape and studs are its own. */
export function badgeImage(id: string, group: string, big: boolean): string {
  const key = `${id}|${group}|${big}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const { int, pick, chance } = seeded(hash(id));
  const hue = int(0, 359);
  const rim = big ? "#ffd400" : `hsl(${hue} 55% 78%)`;
  const face = `hsl(${hue} 70% 38%)`;
  const faceLow = `hsl(${(hue + int(15, 60)) % 360} 75% 28%)`;
  const stud = `hsl(${(hue + int(120, 240)) % 360} 95% 65%)`;
  const insets = SHAPES[pick(Object.keys(SHAPES) as (keyof typeof SHAPES)[])];
  const split = pick(["half", "bands", "diagonal"]);
  const rects: string[] = [];
  const rect = (x: number, y: number, w: number, fill: string) => rects.push(`<rect x="${x}" y="${y}" width="${w}" height="1" fill="${fill}"/>`);

  insets.forEach((inset, y) => {
    rect(inset, y, 16 - inset * 2, rim);
    const next = Math.max(inset, insets[y - 1] ?? 16, insets[y + 1] ?? 16);
    if (next > 7) return;
    const from = next + 1;
    const width = 16 - from * 2;
    if (split === "diagonal") {
      const cut = Math.max(0, Math.min(width, 16 - y - from));
      if (cut) rect(from, y, cut, face);
      if (width - cut) rect(from + cut, y, width - cut, faceLow);
    } else rect(from, y, width, (split === "half" ? y < 8 : y % 4 < 2) ? face : faceLow);
  });
  // Studs along the rim, mirrored.
  for (let y = 1; y < 12; y += 2) {
    if (!chance(0.45)) continue;
    rect(insets[y], y, 1, stud);
    rect(15 - insets[y], y, 1, stud);
  }
  (ICONS[id] ?? ICONS[group] ?? ICONS.Pieces).split(" ").forEach((row, y) => {
    for (const run of row.matchAll(/#+/g)) {
      rect(4 + run.index, 4 + y, run[0].length, "#ffffff");
    }
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${rects.join("")}</svg>`;
  const url = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  cache.set(key, url);
  return url;
}

/** One of the 8x8 icons on its own, with a dark outline unless `outlined` is false, as on a bright button where it would only blur a dark icon. */
export function iconImage(name: string, color: string, outlined = true): string {
  const cells = ICONS[name].split(" ").flatMap((row, y) => [...row].flatMap((cell, x) => (cell === "#" ? [[x + 1, y + 1]] : [])));
  const outline = outlined ? cells.map(([x, y]) => `<rect x="${x - 1}" y="${y - 1}" width="3" height="3" fill="#0a0a1c"/>`).join("") : "";
  const fill = cells.map(([x, y]) => `<rect x="${x}" y="${y}" width="1" height="1" fill="${color}"/>`).join("");
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" shape-rendering="crispEdges">${outline}${fill}</svg>`)}`;
}
