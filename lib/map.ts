import { MISSIONS, partOf } from "@/shared/story";
import { abs, cos, floor, max, mix, pack, Pen, round, sin, tone, Mask, type Point } from "./pen";
import { seeded } from "./random";
import { saucer } from "./scene";

/** Drawn with the goos' pen, a little smaller than they are, so the city looks like their city. */
export const MAP = { width: 288, height: 180 };
const { width: W, height: H } = MAP;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const dither = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)];
const area = (draw: (m: Mask) => void) => {
  const mask = new Mask(W, H, 0, 0);
  draw(mask);
  return mask;
};

/** Where each mission of a part sits on its map. */
const spotsOf = (part: number) =>
  MISSIONS.filter((mission) => partOf(mission) === part).map(({ at: [x, y] }): Point => [(x / 100) * W, (0.06 + (y / 100) * 0.9) * H]);

/** Every pixel along a path, in order. */
function trace(points: Point[]): Point[] {
  const out: Point[] = [];
  for (let i = 1; i < points.length; i++) {
    const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
    const steps = max(abs(bx - ax), abs(by - ay), 1);
    for (let n = 0; n < steps; n++) out.push([round(ax + ((bx - ax) * n) / steps), round(ay + ((by - ay) * n) / steps)]);
  }
  return out;
}
/** The yellow dashes along the mission path, marching towards the next one. Nothing is drawn over what's in `under`. */
function dashes(p: Pen, points: Point[], tick: number, under?: Mask) {
  trace(points).forEach(([x, y], i) => {
    if (under?.has(x, y)) return;
    const on = (i - floor(tick * 0.6)) % 6 < 3;
    p.dot("#140a26", x, y + 1);
    if (on) p.dot("#ffd400", x, y);
  });
}

// Part one ---------------------------------------------------------------

/** Where the land stops. South of it is sea, apart from the farms in the east, which run all the way down. */
const shore = (x: number) => (x > 196 ? H + 10 : 152 + round(4 * sin(x * 0.05) + 2 * sin(x * 0.17) + max(0, x - 170) * 0.6));
/** Sand to the north-east, round Area 64. */
const desert = (x: number, y: number) => x > 212 + sin(y * 0.15) * 4 && y < 84 + sin(x * 0.1) * 4;
/** Farmland to the south-east. */
const farmland = (x: number, y: number) => x > 206 + sin(y * 0.2) * 3 && !desert(x, y);

/** A building seen from above and a little to the south: its roof, then its front with the lights on. */
function building(p: Pen, x: number, y: number, w: number, d: number, h: number, color: string, lit: (i: number) => boolean) {
  const front = mix(color, "#140a26", 0.5);
  p.shape(tone(front), (m) => m.rect(x, y + d, w, h), { depth: 1, lit: 0 });
  p.shape(tone(color), (m) => m.rect(x, y, w, d), { depth: 1, lit: 1 });
  let i = 0;
  for (let wy = y + d + 1; wy < y + d + h - 1; wy += 3) for (let wx = x + 1; wx < x + w - 1; wx += 3) if (lit(i++)) p.dot("#ffd86b", wx, wy, 2, 1);
}
function tree(p: Pen, x: number, y: number, r: number) {
  p.shape(tone("#2f8a5a"), (m) => m.oval(x, y, r, r), { depth: 1, lit: 1 });
}

/** What's at each mission in part one, drawn over the blocks. */
const LANDMARKS: ((p: Pen, [x, y]: Point) => void)[] = [
  // The arcade, with its sign on the roof
  (p, [x, y]) => {
    building(p, x - 14, y - 20, 28, 12, 8, "#c33a8a", (i) => i % 2 === 0);
    p.shape(tone("#2a0a2c"), (m) => m.rect(x - 11, y - 26, 22, 7), { depth: 1, lit: 0 });
  },
  // Auntie Fork's pawn shop and its three gold balls
  (p, [x, y]) => {
    building(p, x - 11, y - 18, 22, 10, 7, "#8a5a3a", (i) => i % 3 === 0);
    for (const [bx, by] of [[x - 5, y - 21], [x + 5, y - 21], [x, y - 17]]) p.shape(tone("#ffc81f"), (m) => m.oval(bx, by, 2.5, 2.5), { depth: 1 });
  },
  // The radio station's tower
  (p, [x, y]) => {
    building(p, x - 10, y - 12, 20, 8, 6, "#5a5ca8", (i) => i % 2 === 1);
    p.shape(tone("#e8ecff"), (m) => m.poly([[x - 1, y - 40], [x + 1, y - 40], [x + 5, y - 10], [x - 5, y - 10]]), { depth: 1 });
    for (let ry = y - 36; ry < y - 12; ry += 6) p.dot("#e3173a", x - 1 - (ry - y + 40) / 10, ry, 3 + (ry - y + 40) / 5, 2);
  },
  // The street where Sgt. Skewer pulled us over
  () => {},
  // Crop circles. Square ones.
  (p, [x, y]) => {
    for (const [dx, dy] of [[-8, -8], [0, -8], [8, -8], [-4, 0], [4, 0]]) p.dot("#e8d070", x + dx - 2, y + dy - 2, 5, 5);
  },
  // The barn, with a horse-shaped gap in the fence
  (p, [x, y]) => {
    p.shape(tone("#b02a2a"), (m) => m.rect(x - 9, y - 22, 18, 9), { depth: 1 });
    p.shape(tone("#7a1c1c"), (m) => m.rect(x - 9, y - 13, 18, 7), { depth: 1, lit: 0 });
    p.dot("#f4e8d0", x - 9, y - 18, 18, 1);
    p.shape(tone("#c3cad9"), (m) => m.oval(x + 13, y - 16, 4, 4), { depth: 1 });
  },
  // The highway out of town
  () => {},
  // The lab, under its dome
  (p, [x, y]) => {
    building(p, x - 12, y - 18, 24, 12, 6, "#2a6a6a", (i) => i % 2 === 0);
    p.shape(tone("#7df9ff"), (m) => m.oval(x, y - 14, 7, 5), { depth: 2, lit: 2 });
  },
  // Area 64's hangar
  (p, [x, y]) => {
    const roof = p.shape(tone("#9aa3b8"), (m) => m.rect(x - 16, y - 24, 32, 16), { depth: 3, lit: 2 });
    for (let rx = x - 13; rx < x + 16; rx += 5) p.inside(roof, "#7f88a3", (m) => m.rect(rx, y - 24, 1, 16));
    p.shape(tone("#3b3f66"), (m) => m.rect(x - 16, y - 8, 32, 4), { depth: 1, lit: 0 });
    p.dot("#ffd400", x - 5, y - 21, 3, 5);
    p.dot("#ffd400", x + 1, y - 21, 3, 5);
  },
  // Area 64's back gate
  (p, [x, y]) => {
    p.shape(tone("#7f88a3"), (m) => m.rect(x - 8, y - 14, 16, 8), { depth: 1 });
    p.dot("#ffd400", x - 6, y - 11, 12, 1);
  },
  // The docks
  (p, [x, y]) => {
    p.shape(tone("#a5662f"), (m) => {
      m.rect(x - 22, y - 2, 6, 22);
      m.rect(x + 16, y - 2, 6, 22);
    }, { depth: 1 });
    p.shape(tone("#ffc928"), (m) => {
      m.rect(x + 24, y - 20, 3, 18);
      m.rect(x + 12, y - 21, 20, 2);
    }, { depth: 1 });
    for (const [cx, cy, c] of [[x - 12, y - 10, "#a5662f"], [x - 6, y - 12, "#3f8a8a"], [x - 9, y - 16, "#a5662f"]] as const) p.shape(tone(c), (m) => m.rect(cx, cy, 6, 5), { depth: 1 });
  },
];

/** The city, with the landmarks of missions past the next one (after `done`) faded into it. */
function cityStill(done: number): Pen {
  const p = new Pen(W, H, 0, 0);
  const { int, pick, chance } = seeded(64);
  // Ground: streets everywhere, sand, fields
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sand = desert(x, y);
    const field = farmland(x, y);
    p.pixels[y * W + x] = pack(sand ? (dither(x, y) < 0.15 ? "#b8704a" : "#a8603e") : field ? "#24402a" : "#262848");
  }
  // Fields in a patchwork, rows ploughed
  for (let fy = 84; fy < H; fy += 16) for (let fx = 208; fx < W; fx += 20) {
    const color = pick(["#4a6a2a", "#6a7a2a", "#3a5a3a", "#7a6a3a"]);
    const field = area((m) => m.rect(fx + 1, fy + 1, 18, 14));
    p.paint(field, (x, y) => (farmland(x, y) ? ((y + (fx >> 2)) % 3 ? color : mix(color, "#140a26", 0.3)) : null));
  }
  // Mesas in the desert
  for (const [x, y, w, h] of [[226, 6, 22, 10], [266, 26, 18, 12], [222, 58, 14, 8]]) {
    p.shape(tone("#c87a50"), (m) => m.rect(x, y, w, h), { depth: 1 });
    p.shape(tone("#7a3a2a"), (m) => m.rect(x, y + h, w, 4), { depth: 1, lit: 0 });
  }
  // The highway, up to the base
  const highway: Point[] = [[196, 92], [212, 70], [252, 48], [292, 40]];
  p.shape(tone("#3b3d5c"), (m) => m.limb(highway, 3.5), { depth: 1 });
  for (const [x, y] of trace(highway)) if ((x >> 2) % 2) p.dot("#8087c8", x, y);
  // City blocks
  const roads = area((m) => m.limb(highway, 6));
  const clear = (x: number, y: number, w: number, h: number) => {
    for (let j = y; j <= y + h; j += 2) for (let i = x; i <= x + w; i += 2) if (roads.has(i, j) || farmland(i, j) || desert(i, j) || j > shore(i) - 4) return false;
    return true;
  };
  const roofs = ["#4a4c9a", "#5a3e8a", "#3a5a8a", "#6a4a7a", "#3a6a7a", "#7a5a6a", "#4a6a8a"];
  const spots = spotsOf(0);
  for (let by = 4; by < H; by += 26) for (let bx = 4; bx < 210; bx += 30) {
    // Avenues every few blocks, with lines down the middle
    if (bx > 4) for (let y = by - 2; y < by + 24; y += 4) if (!farmland(bx - 3, y) && !desert(bx - 3, y) && y < shore(bx - 3) - 4) p.dot("#3a3c64", bx - 3, y, 1, 2);
    const kind = int(0, 9);
    if (kind === 0 && clear(bx, by, 26, 22)) {
      p.shape(tone("#2a5a3a"), (m) => m.rect(bx, by, 26, 22), { depth: 1, lit: 1 });
      for (let i = 0; i < 7; i++) tree(p, bx + int(4, 22), by + int(4, 18), int(2, 4));
      continue;
    }
    if (kind < 4 && clear(bx, by, 26, 22)) {
      // One big one
      const h = int(4, 9);
      building(p, bx, by, 26, 21 - h, h, pick(roofs), () => chance(0.4));
      p.shape(tone("#9aa3b8"), (m) => m.rect(bx + int(3, 16), by + 2, 5, 3), { depth: 1, lit: 0 });
      if (chance(0.5)) p.shape(tone("#c3cad9"), (m) => m.oval(bx + 20, by + 5, 2.5, 2.5), { depth: 1, lit: 0 });
      continue;
    }
    if (kind < 7 && clear(bx, by, 26, 22)) {
      // Two, side by side
      for (const i of [0, 1]) {
        const h = int(3, 8);
        building(p, bx + i * 13, by + (i ? int(0, 3) : 0), 12, 18 - h, h, pick(roofs), () => chance(0.35));
      }
      continue;
    }
    for (let i = 0; i < 4; i++) {
      const [x, y] = [bx + (i % 2) * 13, by + (i >> 1) * 11];
      const h = int(2, 5);
      if (!clear(x, y, 12, 6 + h)) continue;
      building(p, x, y, 12, 6, h, pick(roofs), () => chance(0.35));
      if (chance(0.3)) p.shape(tone("#9aa3b8"), (m) => m.rect(x + int(2, 7), y + 1, 3, 2), { depth: 1, lit: 0 });
    }
  }
  // Sea and beach
  for (let x = 0; x < W; x++) {
    const edge = shore(x);
    for (let y = max(0, edge - 3); y < H; y++) p.pixels[y * W + x] = pack(y < edge ? "#c8a070" : y < edge + 2 ? "#e8ecff" : (y + x) % 9 === 0 ? "#1c4a80" : "#123a6a");
  }
  // What's still locked fades with the city.
  spots.forEach((spot, i) => i > done && LANDMARKS[i]?.(p, spot));
  // The city fades back, so the landmarks of missions done and next, drawn on top at full strength, are what you see.
  const fade = (channel: number, to: number) => round(channel + (to - channel) * 0.55);
  for (let i = 0; i < p.pixels.length; i++) {
    const v = p.pixels[i];
    p.pixels[i] = ((255 << 24) | (fade((v >> 16) & 255, 0x34) << 16) | (fade((v >> 8) & 255, 0x17) << 8) | fade(v & 255, 0x16)) >>> 0;
  }
  spots.forEach((spot, i) => i <= done && LANDMARKS[i]?.(p, spot));
  return p;
}

const cities = new Map<number, Pen>();
/** Port Gambit from above: the city in the middle, sea to the south, farms in the east, Area 64 out in the desert. */
export function drawMap(ctx: CanvasRenderingContext2D, tick: number, done: number) {
  if (!cities.has(done)) cities.set(done, cityStill(done));
  const p = new Pen(W, H, 0, 0);
  p.pixels.set(cities.get(done)!.pixels);
  const spots = spotsOf(0);
  const [arcade, , tower, street] = spots;
  // Neon, a blinking mast, a squad car
  const flick = (tick % 29) > 1;
  for (let i = 0; i < 4; i++) p.dot(flick ? ["#ff5fa2", "#4fd8ff", "#ffe14d", "#5dff9a"][i] : "#3a1a3a", arcade[0] - 9 + i * 5, arcade[1] - 24, 3, 3);
  p.dot((tick >> 3) % 2 ? "#ff2d4d" : "#5a1020", tower[0] - 1, tower[1] - 42, 3, 3);
  p.shape(tone("#e8ecff"), (m) => m.rect(street[0] + 6, street[1] - 10, 12, 6), { depth: 1 });
  p.dot((tick >> 2) % 2 ? "#ff2d4d" : "#4d8dff", street[0] + 9, street[1] - 11, 6, 2);
  // Surf
  for (let x = 0; x < 200; x++) {
    const edge = shore(x);
    if (edge < H && (x + (tick >> 1)) % 14 < 4) p.dot("#e8ecff", x, edge + 2 + round(sin(tick * 0.15 + x * 0.3)));
  }
  for (let i = 0; i < 18; i++) {
    const x = (i * 41 + (tick >> 2)) % 200;
    const y = shore(x) + 6 + ((i * 7) % 16);
    if (y < H) p.dot("#4a8ac8", x, y, 4, 1);
  }
  // The trail only goes as far as you have, and one step on to the next mission. The last three are up in the
  // mothership, so it stops at the docks.
  dashes(p, spots.slice(0, Math.min(done + 2, spots.length - 3)), tick);
  // The mothership waits up north until the docks hold it down.
  if (done < spots.length) {
    const [mx, my] = [196 + sin(tick * 0.03) * 4, 20];
    p.paint(area((m) => m.oval(mx + 6, my + 20, 30, 6)), (x, y) => (dither(x, y) < 0.5 ? "#141530" : null));
    saucer(p, mx, my, 64, tick);
  }
  p.put(ctx);
}

// Part two ---------------------------------------------------------------

const PLANETS = [
  ["#1f6bff", "#2fbf5a"], ["#c3cad9", "#8a95ad"], ["#8f2bd9", "#c98bff"], ["#c9a227", "#8a5a2b"],
  ["#e3173a", "#8f2222"], ["#39c7d9", "#17494a"], ["#ff8a3d", "#c9502a"], ["#5dff9a", "#27b85a"],
];
/** Where the planets are, so the path goes behind them. */
const planets = new Mask(W, H, 0, 0);
function spaceStill(): Pen {
  const p = new Pen(W, H, 0, 0);
  const { int, chance } = seeded(2200);
  // Dust, then stars
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const cloud = sin(x * 0.02 + y * 0.01) + cos(y * 0.035 - x * 0.012) * 0.8;
    p.pixels[y * W + x] = pack(cloud > 0.9 && dither(x, y) < cloud - 0.75 ? (x + y) % 3 ? "#1c1250" : "#2a104e" : "#08081e");
  }
  for (let i = 0; i < 180; i++) {
    const [x, y] = [int(0, W - 1), int(0, H - 1)];
    p.dot(i % 6 ? "#ffffff" : "#ffe9a0", x, y);
    if (chance(0.08)) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) p.dot("#8f9cff", x + dx, y + dy);
  }
  const spots = spotsOf(1);
  // A planet behind each stop, and The House at the end
  spots.forEach(([x, y], i) => {
    if (i === spots.length - 1) {
      const house = p.shape(tone("#ffc81f"), (m) => m.oval(x, y + 4, 18, 18), { depth: 4, lit: 2 });
      for (let at = 0; at < house.on.length; at++) if (house.on[at]) planets.on[at] = 1;
      for (let ry = y - 10; ry < y + 20; ry += 6) p.inside(house, "#c98a10", (m) => m.rect(x - 20, ry, 40, 2));
      p.shape(tone("#e3173a"), (m) => {
        m.oval(x, y + 6, 28, 5);
        m.oval(x, y + 6, 21, 3, false);
      }, { depth: 1 });
      return;
    }
    const [base, patch] = PLANETS[i % PLANETS.length];
    const r = 7 + (i % 3) * 2;
    if (i % 4 === 2) p.shape(tone("#e8ecff"), (m) => {
      m.oval(x, y + 4, r + 7, 3);
      m.oval(x, y + 4, r + 4, 1.5, false);
    }, { depth: 1, lit: 0 });
    const planet = p.shape(tone(base), (m) => m.oval(x, y + 4, r, r), { depth: 3, lit: 2 });
    if (i % 4 === 2) p.shape(tone("#e8ecff"), (m) => {
      m.oval(x, y + 4, r + 7, 3);
      m.oval(x, y + 4, r + 4, 1.5, false);
      m.rect(x - r - 8, y, r * 2 + 16, 4, false);
    }, { depth: 1, lit: 0 });
    for (const [px, py] of trace([[x - r, y + 4], [x + r, y + 4]])) for (let dy = -r - 1; dy <= r + 1; dy++) if ((px - x) ** 2 + dy ** 2 <= (r + 1) ** 2) planets.on[(py + dy) * W + px] = 1;
    for (let n = 0; n < 3; n++) p.inside(planet, patch, (m) => m.oval(x - r * 0.4 + ((n * 7) % (r + 2)), y + 1 + ((n * 5) % r), r * 0.35, r * 0.25));
  });
  return p;
}

let space: Pen | null = null;
/** Part two: the road to The House, between the planets. */
export function drawSpace(ctx: CanvasRenderingContext2D, tick: number) {
  space ??= spaceStill();
  const p = new Pen(W, H, 0, 0);
  p.pixels.set(space.pixels);
  const spots = spotsOf(1);
  dashes(p, spots, tick, planets);
  const [hx, hy] = spots.at(-1)!;
  for (let i = 0; i < 8; i++) p.dot((i + (tick >> 1)) % 2 ? "#ffe14d" : "#8a5a00", hx - 14 + i * 4, hy + 6, 2, 1);
  for (let i = 0; i < 12; i++) if ((tick + i * 7) % 23 < 2) p.dot("#ffffff", (i * 97) % W, (i * 53) % H, 1, 1);
  // Our mothership, still towing a piece of the docks
  const x = ((tick * 0.6) % (W + 60)) - 30;
  const y = 22 + sin(tick * 0.05) * 6;
  p.shape(tone("#a5662f"), (m) => m.rect(x - 30, y + 1, 8, 5), { depth: 1 });
  for (let i = 0; i < 4; i++) p.dot("#ffc81f", x - 22 + i * 3, y + 3, 2, 1);
  saucer(p, x, y, 22, tick);
  p.put(ctx);
}
