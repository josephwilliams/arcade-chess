import type { Place } from "@/shared/story";
import { abs, cos, floor, max, min, mix, pack, Pen, PI, round, sin, tone, Mask, type Point } from "./pen";
import { seeded } from "./random";

/** Drawn with the same pen as the goos, at about the same size on screen, so they look like they're standing in it. */
export const SCENE = { width: 288, height: 162 };
const { width: W, height: H } = SCENE;
/** Where the back wall, or the horizon, meets the floor. */
const FLOOR = 116;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const dither = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)];

type Draw = (m: Mask) => void;
const area = (draw: Draw) => {
  const mask = new Mask(W, H, 0, 0);
  draw(mask);
  return mask;
};
const flat = (color: string) => [color, color, color] as const;
const twinkle = (tick: number, i: number) => (tick + i * 7) % 23 < 2;

/** Bands of colour from `top` to `bottom`, dithered where they meet. */
function gradient(p: Pen, colors: string[], top = 0, bottom = FLOOR, left = 0, right = W) {
  const packed = colors.map(pack);
  for (let y = max(0, top); y < min(H, bottom); y++) {
    const at = colors.length > 1 ? ((y - top) / (bottom - top)) * (colors.length - 1) : 0;
    const i = min(colors.length - 2, floor(at));
    for (let x = max(0, left); x < min(W, right); x++) p.pixels[y * W + x] = packed[i < 0 ? 0 : at - i > dither(x, y) ? i + 1 : i];
  }
}
/** Lightens part of the picture in a dithered wash, like light or mist. */
function wash(p: Pen, mask: Mask, color: string, share: number) {
  p.paint(mask, (x, y) => (dither(x, y) < share ? color : null));
}
function stars(p: Pen, seed: number, count: number, bottom: number) {
  const { int, chance } = seeded(seed);
  const spots: Point[] = [];
  for (let i = 0; i < count; i++) {
    const [x, y] = [int(0, W - 1), int(0, bottom)];
    spots.push([x, y]);
    const big = chance(0.12);
    p.dot(i % 5 ? "#ffffff" : "#ffe9a0", x, y);
    if (big) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) p.dot("#8f9cff", x + dx, y + dy);
  }
  return spots;
}
function moon(p: Pen, x: number, y: number, r: number) {
  wash(p, area((m) => m.oval(x, y, r + 9, r + 9)), "#3a3c86", 0.5);
  wash(p, area((m) => m.oval(x, y, r + 4, r + 4)), "#5a5ca8", 0.5);
  const disc = p.shape(tone("#fff1c9"), (m) => m.oval(x, y, r, r), { depth: 3, lit: 0 });
  for (const [dx, dy, s] of [[-0.3, -0.2, 0.22], [0.25, 0.3, 0.16], [0.35, -0.35, 0.1]]) p.inside(disc, "#e6d39e", (m) => m.oval(x + dx * r, y + dy * r, s * r, s * r));
}
/** Buildings far off: flat, softly outlined, a few windows still up. */
function skyline(p: Pen, seed: number, base: number, low: number, high: number, color: string, ink: string, lit = 0.25) {
  const { int, chance } = seeded(seed);
  for (let x = -4; x < W; ) {
    const [w, h] = [int(14, 30), int(low, high)];
    const top = base - h;
    p.shape(flat(color), (m) => {
      m.rect(x, top, w, h);
      if (chance(0.3)) m.rect(x + int(2, w - 6), top - int(3, 8), 3, 8);
      if (chance(0.25)) m.rect(x + 2, top - 3, w - 4, 3);
    }, { ink, lit: 0 });
    for (let wy = top + 3; wy < base - 2; wy += 5) for (let wx = x + 3; wx < x + w - 3; wx += 4) if (chance(lit)) p.dot(chance(0.7) ? "#ffd86b" : "#ff9a5c", wx, wy, 2, 2);
    x += w + int(-2, 2);
  }
}
/** A floor that runs back to the wall: bands that get closer together further away. */
function floor3d(p: Pen, near: string, far: string, line: string, every = 0) {
  gradient(p, [far, near], FLOOR, H);
  for (let i = 1, y = FLOOR + 3; y < H; i++, y += 2 + i * 1.6) p.dot(line, 0, round(y), W, 1);
  if (every) for (let x = -W; x < W * 2; x += every) {
    const lean = (x - W / 2) * 0.9;
    for (let y = FLOOR; y < H; y++) p.dot(line, round(x + (lean * (y - FLOOR)) / (H - FLOOR)), y);
  }
  p.dot(mix(far, "#000000", 0.35), 0, FLOOR, W, 1);
}
export function saucer(p: Pen, x: number, y: number, size: number, tick: number, beam = 0) {
  if (beam) {
    const spread = size * 0.55 + beam * 0.25;
    const light = area((m) => m.poly([[x - size * 0.25, y + 3], [x + size * 0.25, y + 3], [x + spread, y + beam], [x - spread, y + beam]]));
    wash(p, light, "#b8ffcc", 0.32 + 0.08 * sin(tick * 0.5));
  }
  p.shape(tone("#9ff0ff"), (m) => m.oval(x, y - size * 0.12, size * 0.26, size * 0.2), { depth: 2 });
  p.shape(tone("#c3cad9"), (m) => m.oval(x, y + size * 0.04, size * 0.5, size * 0.13), { depth: 2 });
  const bulb = max(2, round(size / 24));
  for (let i = 0; i < 6; i++) p.dot((i + (tick >> 1)) % 3 ? "#ffd400" : "#ff4d6d", x - size * 0.4 + (i * size * 0.8) / 5 - 1, y + size * 0.04 - (bulb >> 2), bulb, max(1, bulb >> 1));
}
/** Little pixel numbers for signs. */
const DIGITS: Record<string, string> = { "6": "111100111101111", "4": "101101111001001", "8": "111101111101111", H: "101101111101101" };
function write(p: Pen, text: string, x: number, y: number, color: string, scale = 1) {
  [...text].forEach((ch, i) => {
    const bits = DIGITS[ch];
    if (bits) for (let b = 0; b < 15; b++) if (bits[b] === "1") p.dot(color, x + i * 4 * scale + (b % 3) * scale, y + floor(b / 3) * scale, scale, scale);
  });
}
/** A pawn, the way the goos swallow them. */
const pawn = (x: number, y: number, s = 1): Point[] =>
  [[-5, 8], [6, 8], [3, 3], [2, -1], [4, -4], [2, -7], [-1, -7], [-3, -4], [-1, -1], [-2, 3]].map(([px, py]): Point => [x + px * s, y + py * s]);

/** Coin edges showing all over a pile. */
function coins(p: Pen, pile: Mask, seed: number) {
  const { int } = seeded(seed);
  for (let i = 0; i < 40; i++) {
    const [x, y] = [int(pile.x0 + 2, pile.x1 - 4), int(pile.y0 + 3, pile.y1 - 2)];
    if (!pile.has(x, y) || !pile.has(x + 3, y + 1)) continue;
    p.inside(pile, "#c98a10", (m) => m.rect(x, y + 1, 4, 1));
    p.inside(pile, "#fff4a0", (m) => m.rect(x, y, 3, 1));
  }
}

/** Everything that doesn't move, drawn once per place. */
const STILL: Record<Place, (p: Pen) => void> = {
  arcade(p) {
    gradient(p, ["#140a30", "#24104a", "#36165e"]);
    for (let x = 0; x < W; x += 24) p.dot("#1a0c38", x, 0, 1, FLOOR);
    // Neon on the back wall
    const sign = area((m) => m.rect(92, 6, 104, 26));
    wash(p, sign, "#5a1f7a", 0.5);
    p.shape(["#3a1a5c", "#1c0c34", "#1c0c34"], (m) => m.rect(98, 9, 92, 20), { depth: 1 });
    for (const [i, x] of [108, 128, 148, 168].entries()) p.shape(tone(["#ff5fa2", "#4fd8ff", "#ffe14d", "#5dff9a"][i]), (m) => m.poly(pawn(x + 4, 19, 1.05)), { depth: 1 });
    // A row of cabinets
    const colors = ["#e3173a", "#1f6bff", "#ffc928", "#2fbf71", "#a33bff"];
    for (let i = 0; i < 5; i++) {
      const x = 4 + i * 57;
      const c = colors[i];
      p.shape(tone(c), (m) => m.poly([[x, 44], [x + 6, 38], [x + 44, 38], [x + 48, 44], [x + 48, FLOOR], [x, FLOOR]]), { depth: 4, lit: 2 });
      p.shape(tone(mix(c, "#fff4e0", 0.5)), (m) => m.rect(x + 6, 41, 36, 8), { depth: 1 });
      for (let n = 0; n < 4; n++) p.dot(mix(c, "#2a0a2c", 0.4), x + 10 + n * 8, 44, 4, 2);
      p.shape(["#3a3a5c", "#0a0a18", "#0a0a18"], (m) => m.rect(x + 6, 53, 36, 28), { depth: 1, lit: 1 });
      p.shape(tone(mix(c, "#341060", 0.3)), (m) => m.poly([[x - 2, 86], [x + 50, 86], [x + 46, 95], [x + 2, 95]]), { depth: 2 });
      p.shape(tone("#2a2a40"), (m) => m.rect(x + 13, 82, 2, 6), { depth: 1, lit: 0 });
      p.shape(tone("#ff4d6d"), (m) => m.oval(x + 14, 81, 2.5, 2.5), { depth: 1 });
      for (const [n, b] of ["#ffd400", "#4fd8ff", "#ff5fa2"].entries()) p.shape(tone(b), (m) => m.oval(x + 26 + n * 6, 89, 1.8, 1.4), { depth: 1, lit: 0 });
      p.shape(tone(mix(c, "#341060", 0.25)), (m) => m.rect(x + 20, 102, 8, 4), { depth: 1, lit: 0 });
    }
    // Arcade carpet: dark, with confetti that hides the stains
    floor3d(p, "#1c1440", "#120c2c", "#0c0820");
    const { int, pick } = seeded(7);
    for (let i = 0; i < 110; i++) {
      const [x, y] = [int(0, W), int(FLOOR + 2, H)];
      const color = mix(pick(["#ff5fa2", "#4fd8ff", "#ffe14d", "#5dff9a", "#9a6bff"]), "#1c1440", 0.35);
      const shape = i % 3;
      if (shape === 0) p.dot(color, x, y, 2, 1);
      else if (shape === 1) p.dot(color, x, y, 1, 2);
      else {
        p.dot(color, x, y);
        p.dot(color, x + 1, y + 1);
      }
    }
  },

  shop(p) {
    // Old wallpaper
    gradient(p, ["#2a1430", "#3a1c3a"]);
    for (let x = 4; x < W; x += 12) p.dot("#462344", x, 0, 4, FLOOR);
    for (let x = 4; x < W; x += 12) for (let y = 6; y < FLOOR; y += 12) p.dot("#5a2e52", x + 1, y, 2, 2);
    // A window onto the street
    p.shape(tone("#6b4426"), (m) => m.rect(196, 14, 76, 56), { depth: 2 });
    const pane = area((m) => m.rect(200, 18, 68, 48));
    p.paint(pane, (x, y) => (y < 40 ? "#141a4a" : "#1c2460"));
    p.paint(pane, (x, y) => (((x * 13 + y * 7) % 97) === 0 ? "#ffffff" : null));
    p.shape(tone("#fff1c9"), (m) => m.oval(250, 30, 6, 6), { depth: 2, lit: 0 });
    for (const [x, h] of [[202, 14], [214, 22], [228, 16], [240, 26], [254, 18]]) {
      p.shape(flat("#0e1236"), (m) => m.rect(x, 66 - h, 11, h), { ink: "#0a0c26", lit: 0 });
      for (let y = 66 - h + 3; y < 64; y += 4) p.dot("#ffd86b", x + 3 + (y % 3) * 2, y, 2, 2);
    }
    p.shape(tone("#6b4426"), (m) => {
      m.rect(232, 18, 4, 48);
      m.rect(200, 40, 68, 3);
    }, { depth: 1 });
    // The three gold balls of a pawn shop
    p.shape(tone("#8a5a2b"), (m) => m.rect(22, 8, 46, 3), { depth: 1 });
    for (const [x, y] of [[32, 26], [58, 26], [45, 38]]) {
      p.dot("#2a160d", x, 11, 1, y - 15);
      p.shape(tone("#ffc81f"), (m) => m.oval(x, y, 6, 6), { depth: 3, lit: 2 });
    }
    // Shelves of things people pawned
    for (const y of [56, 84]) {
      p.shape(tone("#8a5a2b"), (m) => m.rect(8, y, 178, 4), { depth: 2 });
      p.shape(tone("#5a3618"), (m) => {
        m.rect(14, y + 4, 3, 4);
        m.rect(176, y + 4, 3, 4);
      }, { depth: 1, lit: 0 });
    }
    // Top shelf: a trophy, a clock, a lamp, a knight
    p.shape(tone("#ffc81f"), (m) => {
      m.oval(24, 44, 7, 6);
      m.rect(22, 48, 5, 5);
      m.rect(18, 52, 13, 4);
    }, { depth: 2 });
    p.shape(tone("#c3cad9"), (m) => m.oval(52, 46, 9, 9), { depth: 2 });
    p.shape(tone("#fff4e0"), (m) => m.oval(52, 46, 6, 6), { depth: 1, lit: 0 });
    p.dot("#2a160d", 52, 41, 1, 6);
    p.dot("#2a160d", 52, 46, 4, 1);
    p.shape(tone("#3fa34d"), (m) => m.poly([[74, 36], [90, 36], [94, 46], [70, 46]]), { depth: 2 });
    p.shape(tone("#a5662f"), (m) => m.rect(80, 46, 4, 10), { depth: 1 });
    p.shape(tone("#f4f1ff"), (m) => m.poly([[104, 56], [120, 56], [118, 52], [119, 44], [116, 36], [110, 33], [104, 38], [100, 44], [106, 44], [108, 50]]), { depth: 3, lit: 2 });
    p.dot("#140a26", 111, 39, 2, 2);
    p.shape(tone("#5a8fff"), (m) => m.poly([[130, 56], [134, 40], [148, 40], [152, 56]]), { depth: 2 });
    p.shape(tone("#ff5a8a"), (m) => m.oval(168, 48, 8, 8), { depth: 2 });
    // Bottom shelf: a guitar, a toaster, some radios
    p.shape(tone("#c96a2b"), (m) => {
      m.oval(30, 76, 9, 7);
      m.oval(30, 68, 6, 5);
    }, { depth: 2 });
    p.shape(tone("#4a2c10"), (m) => m.rect(29, 56, 3, 12), { depth: 1, lit: 0 });
    p.dot("#2a160d", 28, 72, 5, 5);
    p.shape(tone("#c3cad9"), (m) => m.rect(54, 70, 24, 14), { depth: 3, lit: 2 });
    p.dot("#2a160d", 58, 70, 6, 2);
    p.dot("#2a160d", 68, 70, 6, 2);
    for (const [i, x] of [96, 126, 152].entries()) {
      p.shape(tone(["#3fd6ff", "#ff8a3d", "#a8e05a"][i]), (m) => m.rect(x, 70 - i * 2, 22, 14 + i * 2), { depth: 3, lit: 2 });
      p.shape(tone("#2c2c52"), (m) => m.oval(x + 7, 78, 4, 4), { depth: 1 });
      p.dot("#2c2c52", x + 14, 74, 5, 1);
      p.dot("#2c2c52", x + 14, 77, 5, 1);
    }
    // The counter, full of rings
    p.shape(tone("#6b4426"), (m) => m.rect(-2, 96, W + 4, 22), { depth: 3, lit: 1 });
    p.shape(["#6a6aa8", "#2c2c5a", "#22224a"], (m) => m.rect(8, 99, 272, 12), { depth: 1 });
    const { int, pick } = seeded(3);
    for (let i = 0; i < 16; i++) {
      const x = 16 + i * 17 + int(-2, 2);
      p.shape(tone(pick(["#ffc81f", "#c3cad9"])), (m) => {
        m.oval(x, 106, 3.5, 2.5);
        m.oval(x, 106, 2, 1, false);
      }, { depth: 1, lit: 0 });
      p.shape(tone(pick(["#ff5fa2", "#4fd8ff", "#5dff9a", "#ffffff"])), (m) => m.poly([[x - 2, 103], [x + 2, 103], [x, 100]]), { depth: 1, lit: 0 });
    }
    floor3d(p, "#4a2e1c", "#3a2214", "#2a180e", 22);
  },

  tower(p) {
    gradient(p, ["#060826", "#0c1240", "#1a2468", "#2c3a8a"]);
    stars(p, 11, 70, 70);
    moon(p, 52, 26, 11);
    skyline(p, 5, FLOOR - 10, 14, 50, "#141a4e", "#0e1238", 0.18);
    skyline(p, 9, FLOOR, 6, 26, "#0c1034", "#080a26", 0.3);
    // The radio mast
    const [x, top] = [214, 6];
    for (let y = top + 8; y < FLOOR; y += 8) {
      const half = 2 + ((y - top) / (FLOOR - top)) * 14;
      p.shape(tone("#e3173a"), (m) => {
        m.limb([[x - half, y], [x + half + 1.6, y + 8]], 0.6);
        m.limb([[x + half, y], [x - half - 1.6, y + 8]], 0.6);
      }, { depth: 1, lit: 0 });
    }
    p.shape(tone("#e8ecff"), (m) => {
      m.poly([[x - 2, top + 6], [x + 2, top + 6], [x + 17, FLOOR], [x + 13, FLOOR]]);
      m.poly([[x - 2, top + 6], [x + 2, top + 6], [x - 13, FLOOR], [x - 17, FLOOR]]);
      m.rect(x - 1, top, 2, 8);
    }, { depth: 1, lit: 1 });
    // The roof of the station, with its railing
    p.shape(tone("#2a2c50"), (m) => m.rect(-2, FLOOR - 1, W + 4, H - FLOOR + 2), { depth: 2, lit: 1 });
    gradient(p, ["#26284a", "#1c1e3c"], FLOOR + 1, H);
    for (let y = FLOOR + 6; y < H; y += 9) p.dot("#191a34", 0, y, W, 1);
    p.shape(tone("#8087c8"), (m) => {
      m.rect(-2, FLOOR - 15, W + 4, 2);
      for (let rx = 6; rx < W; rx += 22) m.rect(rx, FLOOR - 15, 2, 15);
    }, { depth: 1 });
    // The DJ's speakers, turned up
    for (const [x, y, size] of [[124, FLOOR - 30, 20], [146, FLOOR - 24, 16], [124, FLOOR - 50, 16]] as const) {
      p.shape(tone("#2c2c52"), (m) => m.rect(x, y, size, size + 6), { depth: 2, lit: 1 });
      p.shape(tone("#5a5ca8"), (m) => m.oval(x + size / 2, y + size / 2 + 3, size * 0.32, size * 0.32), { depth: 1 });
      p.dot("#140a26", round(x + size / 2 - 1), round(y + size / 2 + 2), 2, 2);
      p.shape(tone("#5a5ca8"), (m) => m.oval(x + size / 2, y + 3, 2, 2), { depth: 1, lit: 0 });
    }
  },

  street(p) {
    gradient(p, ["#0a0a26", "#1a1240", "#3a1c50"]);
    stars(p, 4, 30, 30);
    skyline(p, 21, 60, 10, 30, "#1c1646", "#120e30", 0.2);
    // Shops along the street
    const fronts = [["#5a2e6a", "#ff5fa2"], ["#2a4a7a", "#4fd8ff"], ["#6a3a2a", "#ffc928"], ["#2a5a4a", "#5dff9a"]];
    fronts.forEach(([wall, glow], i) => {
      const x = -6 + i * 76;
      p.shape(tone(wall), (m) => m.rect(x, 34 + (i % 2) * 6, 72, FLOOR - 34 - (i % 2) * 6), { depth: 3, lit: 1 });
      for (let wy = 44 + (i % 2) * 6; wy < 64; wy += 10) for (let wx = x + 8; wx < x + 66; wx += 14) p.shape(tone("#ffd86b"), (m) => m.rect(wx, wy, 7, 6), { depth: 1, lit: 0 });
      const window = area((m) => m.rect(x + 8, 84, 40, 30));
      p.paint(window, (wx, wy) => (wy < 96 ? mix(glow, "#140a26", 0.55) : mix(glow, "#140a26", 0.7)));
      p.shape(tone(wall), (m) => m.rect(x + 7, 83, 42, 2), { depth: 1 });
      p.shape(tone("#140a26"), (m) => m.rect(x + 54, 86, 12, 30), { depth: 1, lit: 0 });
      // Striped awning
      const awning = p.shape(tone(glow), (m) => m.poly([[x + 4, 72], [x + 68, 72], [x + 72, 82], [x, 82]]), { depth: 2 });
      for (let s = 0; s < 9; s++) if (s % 2) p.inside(awning, "#f4f1ff", (m) => m.poly([[x + 4 + s * 7, 72], [x + 11 + s * 7, 72], [x + 9 + s * 8, 82], [x + 1 + s * 8, 82]]));
    });
    // A street lamp
    p.shape(tone("#3b3f66"), (m) => {
      m.rect(150, 40, 3, FLOOR - 40);
      m.limb([[151, 42], [156, 36], [164, 36]], 1.2);
    }, { depth: 1 });
    p.shape(tone("#ffe9a0"), (m) => m.poly([[160, 36], [170, 36], [168, 41], [162, 41]]), { depth: 1, lit: 0 });
    wash(p, area((m) => m.poly([[162, 41], [168, 41], [196, FLOOR], [134, FLOOR]])), "#ffe9a0", 0.12);
    // Pavement, kerb, road
    p.shape(tone("#4a4a68"), (m) => m.rect(-2, FLOOR, W + 4, 12), { depth: 2, lit: 1 });
    for (let x = 0; x < W; x += 24) p.dot("#38385a", x, FLOOR + 1, 1, 11);
    gradient(p, ["#26263c", "#1c1c2e"], FLOOR + 13, H);
    for (let x = 6; x < W; x += 32) p.dot("#ffd400", x, 148, 16, 2);
  },

  farm(p) {
    gradient(p, ["#070c2c", "#132052", "#28407a", "#3d5a86"]);
    stars(p, 8, 60, 60);
    moon(p, 236, 24, 12);
    // Hills, far then near
    p.shape(flat("#1c2c4a"), (m) => {
      for (let x = 0; x < W; x++) m.rect(x, 76 + 8 * sin(x * 0.025 + 1) + 4 * sin(x * 0.07), 1, 60);
    }, { ink: "#141f38", lit: 0 });
    p.shape(tone("#2a4a3a"), (m) => {
      for (let x = 0; x < W; x++) m.rect(x, 92 + 6 * sin(x * 0.03 + 3) + 3 * sin(x * 0.09), 1, 60);
    }, { depth: 1, lit: 1 });
    // The barn
    const [bx, by] = [176, 64];
    p.shape(tone("#b02a2a"), (m) => m.poly([[bx, by + 16], [bx + 10, by], [bx + 46, by], [bx + 56, by + 16], [bx + 56, FLOOR], [bx, FLOOR]]), { depth: 4, lit: 2 });
    p.shape(tone("#5a3a4a"), (m) => m.poly([[bx - 3, by + 17], [bx + 9, by - 2], [bx + 47, by - 2], [bx + 59, by + 17], [bx + 55, by + 18], [bx + 45, by + 2], [bx + 11, by + 2], [bx + 1, by + 18]]), { depth: 1 });
    const door = p.shape(tone("#7a1c1c"), (m) => m.rect(bx + 16, by + 26, 24, FLOOR - by - 26), { depth: 2, lit: 0 });
    p.inside(door, "#f4e8d0", (m) => {
      m.limb([[bx + 16, by + 26], [bx + 40, FLOOR]], 0.8);
      m.limb([[bx + 40, by + 26], [bx + 16, FLOOR]], 0.8);
      m.rect(bx + 16, by + 26, 24, 2);
      m.rect(bx + 27, by + 26, 2, FLOOR - by - 26);
    });
    p.shape(tone("#ffd86b"), (m) => m.rect(bx + 23, by + 8, 10, 8), { depth: 1, lit: 0 });
    p.dot("#7a1c1c", bx + 27, by + 8, 2, 8);
    // Silo
    p.shape(tone("#9aa3b8"), (m) => m.rect(bx + 62, by - 4, 18, FLOOR - by + 4), { depth: 4, lit: 2 });
    p.shape(tone("#c3cad9"), (m) => m.oval(bx + 71, by - 4, 9, 8), { depth: 2 });
    for (let y = by + 4; y < FLOOR; y += 8) p.dot("#6a7390", bx + 63, y, 16, 1);
    // A fence
    p.shape(tone("#8a5a2b"), (m) => {
      m.rect(-2, 104, 170, 2);
      m.rect(-2, 110, 170, 2);
      for (let x = 4; x < 168; x += 16) m.rect(x, 100, 3, 16);
    }, { depth: 1 });
    // Corn in front, in rows
    gradient(p, ["#3a3212", "#2a240c"], FLOOR, H);
    for (let row = 0; row < 4; row++) {
      const y = FLOOR + 6 + row * 11;
      for (let x = (row % 2) * 7 - 4; x < W; x += 14) {
        p.shape(tone("#5a8a2a"), (m) => {
          m.rect(x, y - 10, 2, 12);
          m.limb([[x + 1, y - 4], [x + 5, y - 8], [x + 7, y - 6]], 0.8);
          m.limb([[x + 1, y - 7], [x - 4, y - 11], [x - 6, y - 9]], 0.8);
        }, { depth: 1, lit: 0 });
        p.shape(tone("#ffc928"), (m) => m.oval(x + 3, y - 9, 1.5, 3), { depth: 1, lit: 0 });
      }
    }
  },

  highway(p) {
    // Sunset
    gradient(p, ["#1a0a36", "#4a1452", "#9a2a5a", "#e0583c", "#ffa040"], 0, 88);
    const sun = area((m) => m.oval(144, 82, 30, 30));
    p.paint(sun, (x, y) => (y > 82 || (y > 66 && (y >> 1) % 3 === 0) ? null : y < 68 ? "#ffe14d" : "#ffb03a"));
    p.shape(flat("#3a1446"), (m) => {
      for (let x = 0; x < W; x++) m.rect(x, 70 + 10 * abs(sin(x * 0.02 + 0.5)) + 4 * sin(x * 0.11), 1, 40);
    }, { ink: "#28103a", lit: 0 });
    p.shape(tone("#26103a"), (m) => {
      for (let x = 0; x < W; x++) m.rect(x, 84 + 4 * sin(x * 0.05 + 2) + 2 * sin(x * 0.17), 1, 40);
    }, { depth: 1, lit: 1 });
    // A road sign
    p.shape(tone("#9aa3b8"), (m) => {
      m.rect(36, 56, 2, 46);
      m.rect(66, 56, 2, 46);
    }, { depth: 1 });
    p.shape(tone("#1f8a4c"), (m) => m.rect(28, 50, 48, 18), { depth: 2 });
    p.dot("#f4f1ff", 30, 52, 44, 1);
    write(p, "64", 44, 55, "#f4f1ff", 2);
    p.shape(tone("#f4f1ff"), (m) => m.poly([[62, 59], [68, 59], [68, 56], [73, 60], [68, 64], [68, 61], [62, 61]]), { depth: 1, lit: 0 });
    // Road
    p.shape(tone("#5a566e"), (m) => m.rect(-2, 100, W + 4, 6), { depth: 1 });
    gradient(p, ["#2c2a3c", "#3a3650"], 106, H);
    p.dot("#c3cad9", 0, 107, W, 1);
    p.dot("#c3cad9", 0, H - 4, W, 1);
  },

  lab(p) {
    // Tiled wall
    gradient(p, ["#0c2026", "#123036"]);
    for (let y = 6; y < FLOOR; y += 10) p.dot("#0a1a20", 0, y, W, 1);
    for (let y = 6; y < FLOOR; y += 10) for (let x = (y % 20 ? 0 : 10); x < W; x += 20) p.dot("#0a1a20", x, y, 1, 10);
    // Pipes along the ceiling
    p.shape(tone("#7f88a3"), (m) => {
      m.rect(-2, 4, W + 4, 5);
      m.rect(-2, 12, W + 4, 3);
    }, { depth: 2 });
    for (let x = 20; x < W; x += 60) p.shape(tone("#c3cad9"), (m) => m.rect(x, 3, 4, 7), { depth: 1 });
    // A bank of screens
    p.shape(tone("#3b3f66"), (m) => m.rect(112, 22, 64, 40), { depth: 3, lit: 1 });
    for (const [x, y] of [[116, 26], [146, 26], [116, 45], [146, 45]]) p.shape(["#1a4a3a", "#062018", "#062018"], (m) => m.rect(x, y, 26, 14), { depth: 1 });
    // Tanks of goo, each with something floating in it
    for (const [i, x] of [6, 60, 192, 246].entries()) {
      const top = 30;
      p.shape(tone("#7f88a3"), (m) => m.rect(x - 2, top - 6, 40, 6), { depth: 2 });
      p.shape(tone("#7f88a3"), (m) => m.rect(x - 2, FLOOR - 8, 40, 8), { depth: 2 });
      const glass = area((m) => m.rect(x, top, 36, FLOOR - 8 - top));
      const goo = ["#5cff8d", "#4fd8ff", "#ff6fb5", "#ffc928"][i];
      p.paint(glass, (gx, gy) => (gy < top + 6 ? "#1c3a44" : dither(gx, gy) < 0.65 ? mix(goo, "#0c2026", 0.45) : mix(goo, "#0c2026", 0.6)));
      p.shape(tone(mix(goo, "#ffffff", 0.2)), (m) => m.poly(pawn(x + 18, top + 40, 1.6)), { depth: 2 });
      p.paint(glass, (gx) => (gx === x + 4 || gx === x + 6 ? "#c9fff0" : null));
      p.paint(area((m) => m.rect(x - 1, top, 38, FLOOR - 8 - top)), (gx) => (gx === x - 1 || gx === x + 36 ? "#140a26" : null));
    }
    floor3d(p, "#1c3036", "#14262c", "#0e1c20", 24);
  },

  base(p) {
    gradient(p, ["#0a0c22", "#1c1a3c", "#4a3050", "#8a5040"], 0, 96);
    stars(p, 64, 60, 50);
    // Mesas
    p.shape(tone("#8a4a32"), (m) => {
      m.poly([[0, 96], [0, 64], [14, 60], [44, 60], [52, 70], [60, 96]]);
      m.poly([[204, 96], [214, 56], [262, 56], [270, 68], [292, 70], [292, 96]]);
    }, { depth: 3, lit: 2 });
    p.shape(tone("#a85a3a"), (m) => m.rect(-2, 92, W + 4, 26), { depth: 2, lit: 1 });
    // The hangar
    const hangar = p.shape(tone("#7f88a3"), (m) => {
      m.oval(144, FLOOR, 64, 50);
      m.rect(78, FLOOR, 132, 10, false);
    }, { depth: 4, lit: 2 });
    for (let x = 88; x < 200; x += 12) p.inside(hangar, "#6a7390", (m) => m.rect(x, 60, 1, 60));
    p.shape(["#2a2c48", "#12142a", "#12142a"], (m) => {
      m.oval(144, FLOOR, 30, 34);
      m.rect(110, FLOOR, 70, 10, false);
    }, { depth: 1 });
    write(p, "64", 130, 70, "#ffd400", 3);
    // Fence, with barbed wire
    for (let x = -2; x < W; x += 2) for (let y = 98; y < FLOOR; y += 2) if ((x + y) % 4 === 0) p.dot("#6a6080", x, y);
    p.shape(tone("#9aa3b8"), (m) => {
      for (let x = 2; x < W; x += 30) m.rect(x, 92, 2, 24);
      m.rect(-2, 96, W + 4, 1);
    }, { depth: 1 });
    for (let x = 0; x < W; x += 6) p.dot("#c3cad9", x, 93, 3, 1);
    // Sand
    gradient(p, ["#a85a3a", "#7a3a2a"], FLOOR, H);
    const { int } = seeded(2);
    for (let i = 0; i < 70; i++) p.dot("#c06a44", int(0, W), int(FLOOR + 2, H), 2, 1);
  },

  dock(p) {
    gradient(p, ["#040820", "#0a1a44", "#163a6a"], 0, 92);
    stars(p, 31, 50, 40);
    moon(p, 50, 30, 10);
    // A crane, and the far shore
    skyline(p, 17, 92, 4, 16, "#0c1a3a", "#081430", 0.2);
    p.shape(tone("#ffc928"), (m) => {
      m.rect(240, 30, 4, 62);
      m.rect(200, 30, 70, 3);
      m.limb([[242, 34], [214, 31]], 0.6);
    }, { depth: 1 });
    p.dot("#8087c8", 208, 33, 1, 20);
    p.shape(tone("#e3173a"), (m) => m.rect(205, 53, 7, 5), { depth: 1 });
    // Water
    gradient(p, ["#0c2a52", "#0a1e40"], 92, FLOOR + 8);
    // The pier
    p.shape(tone("#7a5232"), (m) => m.rect(-2, FLOOR + 4, W + 4, H - FLOOR), { depth: 2, lit: 1 });
    for (let x = 0; x < W; x += 18) p.dot("#5a3a22", x, FLOOR + 5, 1, H);
    for (let y = FLOOR + 12; y < H; y += 10) p.dot("#5a3a22", 0, y, W, 1);
  },

  ship(p) {
    // Inside the mothership: it's alive, sort of
    gradient(p, ["#04140e", "#0a2a1e", "#12402c"]);
    for (let i = 0; i < 6; i++) {
      const x = -10 + i * 62;
      p.shape(tone("#1c5a40"), (m) => {
        m.limb([[x, FLOOR], [x + 6, 50], [x + 30, 6], [x + 56, 50], [x + 62, FLOOR]], 4, 4);
      }, { depth: 2, lit: 1, ink: "#06180f" });
    }
    // A porthole, with Earth in it
    p.shape(tone("#7f88a3"), (m) => m.oval(144, 44, 30, 30), { depth: 3 });
    const glass = area((m) => m.oval(144, 44, 24, 24));
    p.paint(glass, () => "#04061a");
    p.paint(glass, (x, y) => (((x * 31 + y * 17) % 53) === 0 ? "#ffffff" : null));
    const earth = p.shape(tone("#2f6bff"), (m) => m.oval(152, 52, 12, 12), { depth: 3, lit: 2 });
    p.inside(earth, "#3fbf5a", (m) => {
      m.oval(148, 48, 5, 4);
      m.oval(156, 56, 4, 3);
    });
    for (let a = 0; a < 8; a++) p.shape(tone("#c3cad9"), (m) => m.oval(144 + cos((a * PI) / 4) * 27, 44 + sin((a * PI) / 4) * 27, 1.6, 1.6), { depth: 1, lit: 0 });
    // Hanging cables, like arms
    for (const [x, long] of [[34, 44], [92, 30], [206, 36], [258, 48]]) p.shape(tone("#2a7a54"), (m) => m.limb([[x, -2], [x + 4, long * 0.5], [x - 2, long]], 2.4, 1.4), { depth: 1, ink: "#06180f" });
    // Slimy floor
    floor3d(p, "#16402e", "#0e2c20", "#0a2016");
    for (const [x, y, r] of [[60, 138, 14], [210, 150, 18], [140, 126, 9]]) p.shape(tone("#3ad98a"), (m) => m.oval(x, y, r, r * 0.22), { depth: 1, lit: 1 });
  },

  throne(p) {
    gradient(p, ["#14062a", "#2c0c4a", "#44146a"]);
    // A great window onto space
    p.shape(tone("#5a2a8a"), (m) => {
      m.oval(144, 50, 50, 46);
      m.rect(94, 50, 101, 60);
    }, { depth: 3 });
    const window = area((m) => {
      m.oval(144, 50, 44, 40);
      m.rect(100, 50, 89, 60);
    });
    p.paint(window, (x, y) => (y < 50 ? "#08061e" : "#0c0a2a"));
    p.paint(window, (x, y) => (((x * 23 + y * 41) % 61) === 0 ? "#ffffff" : null));
    const planet = p.shape(tone("#ff8a3d"), (m) => m.oval(172, 34, 11, 11), { depth: 3, lit: 2 });
    p.inside(planet, "#e0583c", (m) => m.rect(160, 36, 24, 2));
    p.shape(tone("#5a2a8a"), (m) => {
      m.rect(142, 10, 4, 100);
      m.rect(100, 58, 89, 3);
    }, { depth: 1 });
    // Pillars
    for (const x of [20, 66, 222, 268]) {
      p.shape(tone("#6a3aa8"), (m) => m.rect(x - 8, 18, 16, FLOOR - 18), { depth: 3, lit: 2 });
      p.shape(tone("#8a5ac8"), (m) => {
        m.rect(x - 11, 14, 22, 5);
        m.rect(x - 11, FLOOR - 5, 22, 5);
      }, { depth: 1 });
    }
    // Banners with her crown
    for (const x of [43, 245]) {
      const banner = p.shape(tone("#5cff8d"), (m) => m.poly([[x - 9, 20], [x + 9, 20], [x + 9, 62], [x, 56], [x - 9, 62]]), { depth: 2 });
      p.inside(banner, "#1c8f46", (m) => m.poly([[x - 6, 40], [x - 6, 30], [x - 3, 35], [x, 28], [x + 3, 35], [x + 6, 30], [x + 6, 40]]));
    }
    // The throne, empty for once
    p.shape(tone("#8f2bd9"), (m) => {
      m.rect(124, 66, 40, 44);
      m.oval(144, 66, 20, 14);
    }, { depth: 4, lit: 2 });
    p.shape(tone("#c98bff"), (m) => m.rect(130, 72, 28, 30), { depth: 2 });
    p.shape(tone("#ffc81f"), (m) => {
      for (const i of [-1, -0.5, 0, 0.5, 1]) m.poly([[144 + i * 18 - 3, 56], [144 + i * 20, 56 - (i % 1 ? 6 : 10)], [144 + i * 18 + 3, 56]]);
      m.rect(124, 55, 41, 3);
    }, { depth: 1 });
    p.shape(tone("#8f2bd9"), (m) => m.rect(118, 98, 52, 12), { depth: 2 });
    // The carpet up to it
    floor3d(p, "#2a0d40", "#200a34", "#180828");
    p.shape(tone("#c3263f"), (m) => m.poly([[130, FLOOR - 6], [158, FLOOR - 6], [190, H], [98, H]]), { depth: 1, lit: 1 });
    p.shape(tone("#ffc81f"), (m) => {
      m.limb([[131, FLOOR - 6], [100, H]], 0.5);
      m.limb([[157, FLOOR - 6], [188, H]], 0.5);
    }, { depth: 1, lit: 0, line: false });
  },

  casino(p) {
    // Red velvet with gold diamonds
    gradient(p, ["#3a0614", "#5a0c22"]);
    for (let y = 0; y < FLOOR; y += 12) for (let x = (y % 24 ? 0 : 12); x < W; x += 24) {
      p.dot("#7a1a32", x, y + 3, 1, 1);
      p.dot("#7a1a32", x - 1, y + 4, 3, 1);
      p.dot("#7a1a32", x, y + 5, 1, 1);
    }
    // Chandeliers
    for (const x of [60, 228]) {
      p.dot("#ffc81f", x, 0, 1, 10);
      p.shape(tone("#ffc81f"), (m) => {
        m.oval(x, 14, 18, 3);
        for (const d of [-14, -7, 0, 7, 14]) m.rect(x + d, 8, 2, 6);
      }, { depth: 1 });
      for (const d of [-14, -7, 0, 7, 14]) p.shape(tone("#fff4c0"), (m) => m.oval(x + d + 1, 7, 1.5, 2), { depth: 1, lit: 0 });
      for (const d of [-12, -4, 4, 12]) p.shape(tone("#c9f0ff"), (m) => m.poly([[x + d - 1, 17], [x + d + 1, 17], [x + d, 22]]), { depth: 1, lit: 0 });
    }
    // Slot machines
    for (let i = 0; i < 5; i++) {
      const x = 8 + i * 56;
      p.shape(tone("#c3263f"), (m) => {
        m.rect(x, 48, 40, FLOOR - 48);
        m.oval(x + 20, 48, 20, 10);
      }, { depth: 4, lit: 2 });
      p.shape(tone("#ffc81f"), (m) => m.rect(x + 4, 42, 32, 8), { depth: 1 });
      p.shape(["#fff8e0", "#fff3d0", "#e0d0a8"], (m) => m.rect(x + 5, 56, 30, 18), { depth: 1 });
      p.shape(tone("#9aa3b8"), (m) => m.rect(x + 41, 58, 2, 18), { depth: 1 });
      p.shape(tone("#e3173a"), (m) => m.oval(x + 42, 56, 3, 3), { depth: 1 });
      p.shape(tone("#2c2c52"), (m) => m.rect(x + 6, 82, 28, 6), { depth: 1, lit: 0 });
      p.dot("#ffc81f", x + 14, 84, 12, 2);
    }
    // Patterned carpet
    floor3d(p, "#5a0c22", "#400818", "#300612");
    for (let y = FLOOR + 6; y < H; y += 10) for (let x = (y % 20 ? 0 : 10); x < W; x += 20) {
      p.dot("#ffc81f", x, y, 2, 2);
      p.dot("#1f8a4c", x + 5, y + 3, 1, 1);
    }
  },

  jail(p) {
    // Bricks
    gradient(p, ["#1c2232", "#262e40"]);
    for (let y = 0; y < FLOOR; y += 7) {
      p.dot("#141a28", 0, y, W, 1);
      for (let x = (y % 14 ? 0 : 9); x < W; x += 18) p.dot("#141a28", x, y, 1, 7);
    }
    // The window: too high and too small
    p.shape(tone("#4a5068"), (m) => m.rect(122, 12, 44, 30), { depth: 2 });
    const window = area((m) => m.rect(126, 16, 36, 22));
    p.paint(window, () => "#0a0c26");
    p.paint(window, (x, y) => (((x * 19 + y * 7) % 43) === 0 ? "#ffffff" : null));
    p.shape(tone("#fff1c9"), (m) => m.oval(152, 24, 5, 5), { depth: 2, lit: 0 });
    p.shape(tone("#9aa3b8"), (m) => {
      for (let x = 130; x < 162; x += 7) m.rect(x, 16, 2, 22);
    }, { depth: 1, lit: 0 });
    // Days counted on the wall
    for (let i = 0; i < 4; i++) {
      const x = 206 + i * 14;
      for (let n = 0; n < 4; n++) p.dot("#8a95ad", x + n * 2, 30, 1, 8);
      p.dot("#8a95ad", x - 1, 33, 9, 1);
    }
    // A bunk
    p.shape(tone("#7f88a3"), (m) => {
      m.rect(20, 92, 74, 4);
      m.rect(22, 96, 3, FLOOR - 94);
      m.rect(89, 96, 3, FLOOR - 94);
    }, { depth: 1 });
    p.shape(tone("#8a95c8"), (m) => m.rect(22, 86, 70, 7), { depth: 2 });
    p.shape(tone("#e8ecff"), (m) => m.rect(24, 82, 16, 6), { depth: 2 });
    // Bars down each side of the cell
    p.shape(tone("#7f88a3"), (m) => {
      for (const x of [0, 10, 268, 278]) m.rect(x, 0, 4, FLOOR + 2);
      m.rect(-2, 50, 18, 3);
      m.rect(266, 50, 24, 3);
    }, { depth: 1 });
    floor3d(p, "#2a3242", "#20283a", "#181e2c", 28);
  },

  vault(p) {
    // Walls of deposit boxes
    gradient(p, ["#3a2806", "#5a3e0a"]);
    for (let y = 4; y < FLOOR - 4; y += 14) for (let x = 2; x < W; x += 18) {
      if (x > 84 && x < 190) continue;
      const box = p.shape(tone("#c99a2a"), (m) => m.rect(x, y, 15, 11), { depth: 1, lit: 1 });
      p.inside(box, "#5a3e0a", (m) => m.rect(x + 6, y + 4, 3, 3));
    }
    // The big door, open
    p.shape(tone("#9aa3b8"), (m) => m.oval(138, 56, 44, 44), { depth: 4, lit: 2 });
    p.shape(["#1a1206", "#0c0802", "#0c0802"], (m) => m.oval(138, 56, 34, 34), { depth: 1 });
    p.shape(tone("#c3cad9"), (m) => m.poly([[176, 14], [204, 22], [204, 92], [176, 100]]), { depth: 3, lit: 2 });
    for (let a = 0; a < 6; a++) p.shape(tone("#7f88a3"), (m) => m.limb([[190, 57], [190 + cos(a * 1.05) * 10, 57 + sin(a * 1.05) * 12]], 1.2), { depth: 1 });
    p.shape(tone("#ffc81f"), (m) => m.oval(190, 57, 4, 5), { depth: 1 });
    for (let a = 0; a < 12; a++) p.shape(tone("#c3cad9"), (m) => m.oval(138 + cos((a * PI) / 6) * 39, 56 + sin((a * PI) / 6) * 39, 2, 2), { depth: 1, lit: 0 });
    // Treasure inside it, and spilling out
    coins(p, p.shape(tone("#ffc81f"), (m) => m.goop([[124, 80, 12], [144, 76, 14], [158, 82, 10], [138, 86, 12]]), { depth: 3, lit: 2 }), 1);
    floor3d(p, "#7a5610", "#5a3e0a", "#4a3208", 26);
    for (const [x, y, r] of [[40, 132, 18], [248, 140, 22], [150, 152, 12]]) {
      coins(p, p.shape(tone("#ffc81f"), (m) => m.goop([[x, y, r * 0.6], [x - r * 0.6, y + 4, r * 0.45], [x + r * 0.6, y + 4, r * 0.45]]), { depth: 3, lit: 2 }), x);
    }
    for (const [x, y] of [[96, 120], [200, 124]]) {
      p.shape(tone("#ffd84a"), (m) => m.poly([[x, y], [x + 18, y], [x + 22, y + 8], [x - 4, y + 8]]), { depth: 2 });
      p.shape(tone("#ffd84a"), (m) => m.poly([[x + 4, y - 8], [x + 16, y - 8], [x + 19, y], [x + 1, y]]), { depth: 2 });
    }
  },
};

/** Bollards and crates on the pier, in front of the water. */
function dockside(p: Pen) {
  for (const x of [140, 200]) {
    p.shape(tone("#2c2c52"), (m) => {
      m.rect(x - 4, FLOOR - 4, 9, 10);
      m.oval(x, FLOOR - 5, 6, 2.5);
    }, { depth: 2 });
  }
  for (const [x, y, w, c] of [[226, FLOOR - 18, 26, "#a5662f"], [252, FLOOR - 18, 26, "#3f8a8a"], [238, FLOOR - 38, 24, "#a5662f"]] as const) {
    const crate = p.shape(tone(c), (m) => m.rect(x, y, w, 20), { depth: 2, lit: 1 });
    p.inside(crate, mix(c, "#2a0a2c", 0.35), (m) => {
      m.limb([[x, y], [x + w, y + 20]], 0.6);
      m.rect(x, y + 9, w, 1);
    });
  }
}

/** Whatever moves, on top of the still picture. */
const LIVE: Partial<Record<Place, (p: Pen, tick: number, motion: boolean) => void>> = {
  arcade(p, tick) {
    for (let i = 0; i < 5; i++) {
      const x = 4 + i * 57 + 7;
      const game = (i + floor(tick / 40)) % 3;
      if (game === 0) {
        // Bat and ball
        const bx = 2 + abs(((tick * 1.3 + i * 9) % 64) - 32);
        const by = 2 + abs(((tick * 0.9 + i * 5) % 44) - 22);
        p.dot("#f4f1ff", x + bx, 54 + by, 2, 2);
        p.dot("#f4f1ff", x + 1, 56 + min(20, by), 1, 6);
        p.dot("#f4f1ff", x + 33, 56 + min(20, abs(by - 4)), 1, 6);
      } else if (game === 1) {
        // Invaders
        const shift = ((tick >> 2) % 8) - 4;
        for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) p.dot(["#5dff9a", "#ff5fa2", "#4fd8ff"][r], x + 6 + c * 7 + shift, 56 + r * 5, 4, 3);
        p.dot("#ffe14d", x + 15 + round(sin(tick * 0.2) * 10), 77, 5, 2);
      } else {
        // A goo bouncing across
        const gx = (tick * 1.5 + i * 11) % 32;
        const gy = abs(sin(tick * 0.3)) * 10;
        p.dot("#5dff9a", x + gx, 72 - gy, 4, 4);
        p.dot("#140a26", x + gx + 1, 73 - gy, 1, 1);
        p.dot("#140a26", x + gx + 3, 73 - gy, 1, 1);
        p.dot("#3a3a7a", x, 77, 36, 1);
      }
    }
    if ((tick % 37) < 2) for (let i = 0; i < 4; i++) p.dot("#1c0c34", 104 + i * 20, 10, 16, 18);
  },
  shop(p, tick) {
    for (let i = 0; i < 16; i++) if (twinkle(tick, i)) {
      const x = 16 + i * 17;
      p.dot("#ffffff", x, 99, 1, 3);
      p.dot("#ffffff", x - 1, 100, 3, 1);
    }
  },
  tower(p, tick, motion) {
    p.dot((tick >> 3) % 2 ? "#ff2d4d" : "#5a1020", 213, 3, 3, 3);
    if (motion) for (let r = 1; r < 4; r++) if ((tick >> 2) % 4 >= r) {
      const wave = area((m) => {
        m.oval(214, 6, r * 9, r * 7);
        m.oval(214, 6, r * 9 - 2, r * 7 - 2, false);
        m.rect(200 - r * 9, 6, r * 30, 40, false);
      });
      p.paint(wave, () => "#7df9ff");
    }
    saucer(p, 100 + sin(tick * 0.05) * 30, 30 + sin(tick * 0.08) * 4, 26, tick);
  },
  street(p, tick) {
    const red = (tick >> 2) % 2 === 0;
    // The police car
    const x = 110;
    wash(p, area((m) => m.oval(x + 35, 104, 60, 26)), red ? "#ff2d4d" : "#4d8dff", 0.1);
    p.shape(tone("#e8ecff"), (m) => {
      m.rect(x, 118, 70, 14);
      m.poly([[x + 14, 118], [x + 22, 106], [x + 50, 106], [x + 58, 118]]);
    }, { depth: 3, lit: 2 });
    p.shape(["#3a4a8a", "#1c2a5c", "#1c2a5c"], (m) => m.poly([[x + 18, 117], [x + 24, 109], [x + 48, 109], [x + 54, 117]]), { depth: 1 });
    p.dot("#e8ecff", x + 35, 109, 2, 8);
    p.shape(tone("#1f3a8a"), (m) => m.rect(x, 124, 70, 4), { depth: 1, lit: 0 });
    for (const wx of [x + 14, x + 56]) p.shape(tone("#2c2c40"), (m) => m.oval(wx, 133, 7, 7), { depth: 2 });
    for (const wx of [x + 14, x + 56]) p.dot("#9aa3b8", wx - 1, 132, 3, 3);
    p.shape(tone(red ? "#ff2d4d" : "#5a1020"), (m) => m.rect(x + 28, 102, 7, 4), { depth: 1 });
    p.shape(tone(red ? "#141a5a" : "#4d8dff"), (m) => m.rect(x + 36, 102, 7, 4), { depth: 1 });
  },
  farm(p, tick, motion) {
    const x = 92 + sin(tick * 0.04) * 8;
    const lift = motion ? (tick >> 1) % 40 : 20;
    saucer(p, x, 22, 40, tick, 92);
    // Someone's horse, on its way up
    const hy = 104 - lift * 1.6;
    p.shape(tone("#a8713a"), (m) => {
      m.oval(x, hy, 8, 4);
      m.limb([[x + 6, hy - 1], [x + 9, hy - 6], [x + 13, hy - 6]], 2, 1.6);
      for (const d of [-5, -2, 3, 6]) m.rect(x + d, hy + 2, 1.5, 5 + (d % 2));
    }, { depth: 2 });
    p.dot("#4a2c10", x - 9, hy - 2, 2, 5);
  },
  highway(p, tick, motion) {
    const roll = motion ? (tick * 6) % 40 : 0;
    for (let x = -roll; x < W; x += 40) p.dot("#ffd400", round(x), 134, 20, 2);
    for (let x = -((roll * 1.5) % 30); x < W; x += 30) p.shape(tone("#9aa3b8"), (m) => m.rect(x, 96, 2, 8), { depth: 1, lit: 0 });
    saucer(p, 60 + sin(tick * 0.07) * 20, 36 + sin(tick * 0.11) * 4, 22, tick);
    saucer(p, 230 - sin(tick * 0.05) * 16, 26 + cos(tick * 0.09) * 3, 18, tick);
  },
  lab(p, tick) {
    for (const [i, x] of [6, 60, 192, 246].entries()) for (let b = 0; b < 5; b++) {
      const y = FLOOR - 12 - ((tick * (1 + (b % 3) * 0.4) + b * 17 + i * 9) % 70);
      p.dot("#ffffff", x + 8 + b * 5 + round(sin(tick * 0.3 + b) * 1.5), y, b % 2 ? 1 : 2, b % 2 ? 1 : 2);
    }
    for (const [n, [x, y]] of [[116, 26], [146, 26], [116, 45], [146, 45]].entries()) for (let i = 0; i < 22; i++) {
      const at = round(sin((i + tick * 0.6 + n * 5) * (0.4 + n * 0.15)) * 4);
      p.dot("#5cff8d", x + 2 + i, y + 7 + at);
    }
  },
  base(p, tick, motion) {
    for (const [from, speed, phase] of [[40, 0.05, 0], [250, 0.04, 2]]) {
      const angle = motion ? sin(tick * speed + phase) * 0.5 : 0.3;
      const [tx, ty] = [from + sin(angle) * 140, 0];
      wash(p, area((m) => m.poly([[from - 2, FLOOR - 20], [from + 2, FLOOR - 20], [tx + 16, ty], [tx - 16, ty]])), "#fff4c0", 0.18);
      p.shape(tone("#3b3f66"), (m) => m.rect(from - 3, FLOOR - 20, 6, 20), { depth: 1 });
      p.shape(tone("#fff4c0"), (m) => m.oval(from, FLOOR - 21, 4, 2), { depth: 1, lit: 0 });
    }
  },
  dock(p, tick, motion) {
    for (let y = 95; y < FLOOR + 4; y += 3) for (let x = ((y * 5 + (motion ? tick >> 1 : 0)) % 11) - 11; x < W; x += 11) p.dot(y % 2 ? "#2a5a90" : "#1c4678", x, y, 4, 1);
    for (let y = 96; y < FLOOR + 4; y += 3) p.dot("#fff1c9", 48 + round(sin(y + tick * 0.3) * 2), y, 5 - ((y >> 2) % 3), 1);
    dockside(p);
    // The mothership, clamped by a chain of pawns
    const sway = motion ? sin(tick * 0.06) * 2 : 0;
    const x = 150 + sway;
    for (let i = 0; i < 10; i++) {
      const [cx, cy] = [x + (140 - x) * (i / 9), 36 + i * 8];
      p.shape(tone(i % 2 ? "#ffc81f" : "#c99a2a"), (m) => (i % 2 ? m.oval(cx, cy, 2, 4) : m.oval(cx, cy, 3, 3)), { depth: 1, lit: 0 });
    }
    saucer(p, x, 34, 100, tick);
  },
  ship(p, tick) {
    for (const [x, y] of [[24, 30], [116, 20], [176, 26], [264, 36]]) {
      const life = (tick * 0.05 + x * 0.013) % 1;
      p.shape(tone("#3ad98a"), (m) => {
        m.limb([[x, y - 8], [x, y - 8 + life * 10]], 1.6, 1.2);
        if (life > 0.6) m.oval(x, y + (life - 0.6) * 150, 1.4, 2);
      }, { depth: 1, ink: "#06180f" });
    }
    for (const [i, x] of [40, 248].entries()) {
      const glow = (sin(tick * 0.15 + i * 2) + 1) / 2;
      p.shape(tone(mix("#2a7a54", "#8dffc0", glow)), (m) => m.oval(x, 92, 10, 14), { depth: 3, lit: 2, ink: "#06180f" });
      p.dot("#d8ffe8", x - 4, 86, 2, 4);
    }
  },
  throne(p, tick) {
    for (const x of [20, 66, 222, 268]) {
      const flick = (tick + x) % 7 < 4;
      p.shape(tone(flick ? "#5cff8d" : "#3ad98a"), (m) => m.oval(x, 9 - (flick ? 1 : 0), 3, 4), { depth: 1, lit: 0 });
    }
  },
  casino(p, tick, motion) {
    const reels = ["#e3173a", "#ffc81f", "#1f8a4c", "#1f6bff", "#9a6bff"];
    for (let i = 0; i < 5; i++) {
      const x = 8 + i * 56;
      for (let r = 0; r < 3; r++) {
        const spin = motion ? floor(tick / (2 + r)) + i * 3 : i + r;
        const c = reels[(spin + r * 2) % reels.length];
        p.shape(tone(c), (m) => m.oval(x + 10 + r * 10, 65, 3, 3), { depth: 1, lit: 0 });
        p.dot(reels[(spin + r * 2 + 1) % reels.length], x + 8 + r * 10, 58, 4, 1);
      }
      for (let n = 0; n < 8; n++) p.dot((n + (tick >> 1)) % 2 ? "#ffe14d" : "#8a5a00", x + 6 + n * 4, 43, 2, 1);
    }
    for (const x of [60, 228]) for (const d of [-12, -4, 4, 12]) if (twinkle(tick, x + d)) p.dot("#ffffff", x + d, 23, 1, 2);
  },
  jail(p, tick) {
    const on = (tick % 41) > 2;
    p.dot("#2a2c40", 220, 0, 1, 52);
    wash(p, area((m) => m.poly([[214, 56], [226, 56], [262, FLOOR], [178, FLOOR]])), "#ffe9a0", on ? 0.1 : 0);
    p.shape(tone(on ? "#fff1a0" : "#5a5440"), (m) => m.oval(220, 55, 4, 4), { depth: 1, lit: 0 });
  },
  vault(p, tick, motion) {
    for (let i = 0; i < 18; i++) {
      const x = (i * 53 + 11) % W;
      const y = motion ? (i * 31 + tick * (1.2 + (i % 3) * 0.5)) % (H + 10) - 10 : (i * 31) % H;
      const side = abs(cos(tick * 0.3 + i)) * 3;
      p.shape(tone("#ffc81f"), (m) => m.oval(x, y, max(0.6, side), 3), { depth: 1, lit: 0 });
    }
  },
};

const stills = new Map<Place, Uint32Array>();
/** Draws one frame of a story backdrop. With `motion` false, nothing travels; lights still blink, gently. */
export function drawScene(ctx: CanvasRenderingContext2D, place: Place, tick: number, motion = true) {
  let still = stills.get(place);
  if (!still) {
    const pen = new Pen(W, H, 0, 0);
    STILL[place](pen);
    stills.set(place, (still = pen.pixels));
  }
  const pen = new Pen(W, H, 0, 0);
  pen.pixels.set(still);
  LIVE[place]?.(pen, tick, motion);
  pen.put(ctx);
}
