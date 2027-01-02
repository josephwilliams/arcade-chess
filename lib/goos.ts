import { ABOVE, abs, ceil, cos, floor, FRAME, INK, max, min, mix, noise, pack, Pen, PI, round, sin, tone, type Mask, type Point } from "./pen";
import { OCTOPUS_SKIN } from "./octopus";
import { DANCE_POSES, streakColor, type Look, type Mood } from "./pixelbot";

/** Where hats and tears go. */
interface Head {
  /** The middle of the top of the head. */
  x: number;
  y: number;
  /** Half the head's width up there. */
  w: number;
  /** How far out the ears would be. */
  ears: number;
  eyes: [left: number, right: number, y: number];
}
interface Act {
  t: number;
  /** How worked up it is, from 0 to 1. */
  k: number;
  shut: boolean;
  hatted: boolean;
  /** What floats inside. */
  piece: Piece;
}
interface Goo {
  /** Each is a main colour and whatever else this goo needs. */
  skins: string[][];
  draw: (g: Pen, act: Act, skin: string[]) => Head;
}

const HUES = ["#ff5fa2", "#ff9a3d", "#ffe14d", "#5dff9a", "#4fd8ff", "#9a6bff"];
const RAINBOW = Array.from({ length: 48 }, (_, i) => mix(HUES[floor(i / 8)], HUES[(floor(i / 8) + 1) % 6], (i % 8) / 8));
/** Goes round the rainbow once every six. */
const hue = (at: number) => RAINBOW[((floor(at * 8) % 48) + 48) % 48];

/** How the standard lump is sitting right now. */
function settle({ t, k }: Act, calm = 1) {
  const s = sin(t * 3) * (1 + k * 3) * calm;
  return { s, top: 19 + s * 1.6, wide: -s * 1.1, eyes: 33 + s };
}
const lump = ({ s, wide }: ReturnType<typeof settle>, t: number) => (m: Mask) => {
  m.oval(36.5, 43 + s * 0.8, 24 + wide, 24.5 - s * 0.8);
  m.rows([[46, 12 - wide, 61 + wide], [54, 10 - wide, 63 + wide], [61, 7 - wide, 66 + wide], [64, 9, 64]]);
  for (const [x, r, phase] of [[14, 2, 0], [57, 3, 2]]) m.limb([[x, 60], [x + sin(t + phase), 64]], r);
};
const shine = (g: Pen, body: Mask, { wide, top }: ReturnType<typeof settle>, color: string) =>
  g.inside(body, color, (m) => {
    m.rect(25 - wide, top + 5, 7, 2);
    m.rect(21 - wide, top + 8, 3, 5);
    m.rect(34 - wide, top + 4, 2, 2);
  });
const headOf = ({ top, eyes }: ReturnType<typeof settle>): Head => ({ x: 36.5, y: top, w: 12, ears: 18, eyes: [25, 42, eyes + 6] });

const blinking = (t: number) => (t + 1.2) % 3.4 < 0.13;
/** The dead stare every goo shares, and a mouth that only opens when it's worked up, unless it's a `smile`. */
function face(g: Pen, { t, k, shut }: Act, y: number, { xs = [24, 41], ink = INK, glint = "#ffffff" as string | null, mouth = true, smile = false } = {}) {
  const closed = shut || blinking(t);
  for (const x of xs) {
    if (closed) g.dot(ink, x - 1, y + 4, 5);
    else {
      g.dot(ink, x, y, 3, 6);
      if (glint) g.dot(glint, x, y);
    }
  }
  if (!mouth) return;
  const middle = (xs[0] + xs[1]) / 2;
  if (k > 0.05) g.shape(["#2a0a2c", "#2a0a2c", "#2a0a2c"], (m) => m.oval(middle + 1, y + 11, 4, 2 + k * 4), { lit: 0, line: false });
  else if (smile) {
    // A little open grin: wide at the top, narrowing down.
    g.dot("#2a0a2c", middle - 4, y + 9, 11);
    g.dot("#2a0a2c", middle - 3, y + 10, 9);
    g.dot("#2a0a2c", middle - 1, y + 11, 5);
  } else g.dot(ink, middle - 4, y + 10, 11);
}

type Piece = "pawn" | "knight" | "bishop" | "rook" | "queen" | "king";
const PIECES: Record<Piece, (x: number, y: number, lean: number) => Point[]> = {
  king: (x, y, lean) => [[x - 6, y + 13], [x + 7, y + 13], [x + 5, y + 9], [x + 3 + lean * 0.4, y - 3], [x + 6 + lean * 0.5, y - 8], [x + 2 + lean * 0.6, y - 8], [x + 2 + lean * 0.7, y - 11], [x + 4 + lean * 0.7, y - 11], [x + 4 + lean * 0.7, y - 13], [x + 2 + lean * 0.7, y - 13], [x + 2 + lean * 0.7, y - 15], [x + lean * 0.7, y - 15], [x + lean * 0.7, y - 13], [x - 2 + lean * 0.7, y - 13], [x - 2 + lean * 0.7, y - 11], [x + lean * 0.7, y - 11], [x + lean * 0.6, y - 8], [x - 5 + lean * 0.5, y - 8], [x - 2 + lean * 0.4, y - 3], [x - 4, y + 9]],
  rook: (x, y, lean) => [[x - 6, y + 10], [x + 7, y + 10], [x + 5, y + 6], [x + 4 + lean * 0.4, y - 3], [x + 6 + lean * 0.5, y - 4], [x + 6 + lean * 0.6, y - 9], [x + 3 + lean * 0.6, y - 9], [x + 3 + lean * 0.6, y - 7], [x + 2 + lean * 0.6, y - 7], [x + 2 + lean * 0.6, y - 9], [x - 1 + lean * 0.6, y - 9], [x - 1 + lean * 0.6, y - 7], [x - 2 + lean * 0.6, y - 7], [x - 2 + lean * 0.6, y - 9], [x - 5 + lean * 0.6, y - 9], [x - 5 + lean * 0.5, y - 4], [x - 3 + lean * 0.4, y - 3], [x - 4, y + 6]],
  queen: (x, y, lean) => [[x - 6, y + 13], [x + 7, y + 13], [x + 5, y + 9], [x + 3 + lean * 0.4, y - 3], [x + 7 + lean * 0.6, y - 11], [x + 4 + lean * 0.6, y - 7], [x + 3 + lean * 0.7, y - 13], [x + 1 + lean * 0.65, y - 8], [x + lean * 0.7, y - 14], [x - 1 + lean * 0.65, y - 8], [x - 3 + lean * 0.7, y - 13], [x - 4 + lean * 0.6, y - 7], [x - 6 + lean * 0.6, y - 11], [x - 2 + lean * 0.4, y - 3], [x - 4, y + 9]],
  bishop: (x, y, lean) => [[x - 6, y + 10], [x + 7, y + 10], [x + 5, y + 6], [x + 3 + lean * 0.4, y + 2], [x + 5 + lean * 0.5, y - 3], [x + 4 + lean * 0.55, y - 5], [x + 1 + lean * 0.55, y - 4], [x + 3 + lean * 0.65, y - 7], [x + 1 + lean * 0.7, y - 10], [x + 2 + lean * 0.75, y - 11], [x + 1 + lean * 0.8, y - 13], [x + lean * 0.8, y - 13], [x - 1 + lean * 0.75, y - 11], [x + lean * 0.7, y - 10], [x - 4 + lean * 0.5, y - 3], [x - 2 + lean * 0.4, y + 2], [x - 4, y + 6]],
  knight: (x, y, lean) => [[x - 6, y + 10], [x + 7, y + 10], [x + 5, y + 6], [x + 5 + lean * 0.4, y - 2], [x + 4 + lean * 0.6, y - 7], [x + 1 + lean * 0.7, y - 10], [x - 1 + lean * 0.75, y - 13], [x - 2 + lean * 0.7, y - 9], [x - 6 + lean * 0.6, y - 5], [x - 7 + lean * 0.5, y - 2], [x - 4 + lean * 0.5, y - 1], [x - 1 + lean * 0.4, y - 3], [x - 3, y + 3], [x - 4, y + 6]],
  // Chunky, with a collar under its head: thin pawns read as something else.
  pawn: (x, y, lean) => [[x - 6, y + 8], [x + 7, y + 8], [x + 5, y + 5], [x + 3, y + 4], [x + 3, y + 1], [x + 5, y], [x + 5, y - 1], [x + 3 + lean * 0.3, y - 2], [x + 4 + lean * 0.4, y - 4], [x + 4 + lean * 0.4, y - 6], [x + 2 + lean * 0.4, y - 8], [x - 1 + lean * 0.4, y - 8], [x - 3 + lean * 0.4, y - 6], [x - 3 + lean * 0.4, y - 4], [x - 2 + lean * 0.3, y - 2], [x - 4, y - 1], [x - 4, y], [x - 2, y + 1], [x - 2, y + 4], [x - 4, y + 5]],
};
/** Something it swallowed, showing through, `size` times as big as usual. */
function swallowed(g: Pen, body: Mask, piece: keyof typeof PIECES, color: string, through: string, x: number, y: number, lean: number, size = 1) {
  const outline = PIECES[piece](x, y, lean).map(([px, py]): Point => [x + (px - x) * size, y + (py - y) * size]);
  const [light, base, shade] = tone(color).map((c) => mix(c, through, 0.28));
  g.inside(body, shade, (m) => m.poly(outline));
  g.inside(body, base, (m) => m.poly(outline.map(([px, py]): Point => [px > x ? px - 2 : px, py])));
  g.inside(body, light, (m) => m.poly(outline.map(([px, py]): Point => [px > x ? x - 2 : px, py])));
}
function bubbles(g: Pen, body: Mask, color: string, t: number) {
  for (let i = 0; i < 4; i++) {
    const r = i % 2 ? 1 : 1.6;
    g.inside(body, color, (m) => m.oval(20 + i * 6 + sin(t * 2 + i) * 1.5, 60 - ((t * 0.22 + i * 0.27) % 1) * 36, r, r));
  }
}

/** A string of goo between two points: thick where it's stuck on, thin in the middle. */
function strand(m: Mask, [ax, ay]: Point, [bx, by]: Point, thick: number, thin: number, sag = 0) {
  const steps = ceil(max(abs(bx - ax), abs(by - ay), 1)) * 2;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const r = thin + (thick - thin) * abs(2 * u - 1) ** 2.5;
    m.oval(round(ax + (bx - ax) * u), round(ay + (by - ay) * u + sag * 4 * u * (1 - u)), r, r);
  }
}
/** A run of goo that swells at the end, for `life` from 0 to 1. */
function run(m: Mask, x: number, y: number, long: number, r: number, life: number) {
  const end = y + long * life;
  m.limb([[x, y], [x, end]], r * 1.15, r * (1 - life * 0.45));
  m.oval(x, end, r * (0.9 + life * 0.35), r * (1 + life * 0.6));
}
const DARK = "#2a0a2c";
const dark = [DARK, DARK, DARK] as const;
/** Smooth from 0 to 1. */
const ease = (at: number) => {
  const u = max(0, min(1, at));
  return u * u * (3 - 2 * u);
};

const goo: Goo = {
  skins: [
    ["#35d6b4", "#ffcf33", "#eafff8"],
    ["#ff6fb5", "#f4f1ff", "#fff0f8"],
    ["#8c5bf0", "#8dff9a", "#f1eaff"],
    ["#ff5a2b", "#3b2a66", "#ffe9c9"],
    ["#4aa8ff", "#ffffff", "#eaf6ff"],
    ["#ffc928", "#d63d5c", "#fffbe0"],
    ["#8fdc3c", "#5a37d6", "#f6ffdf"],
    ["#6a68c4", "#ffb3d6", "#dfe2ff"],
    ["#f3ecff", "#ff8a5c", "#ffffff"],
    ["#e83e5c", "#ffe08a", "#ffe3e8"],
  ],
  draw(g, act, [main, piece, light]) {
    const { t } = act;
    const pose = settle(act);
    const body = g.shape(tone(main), lump(pose, t), { depth: 5, lit: 2 });
    // Its piece sits upright in the middle of its belly, big enough to read as a chess piece.
    swallowed(g, body, act.piece, piece, main, 37 + sin(t * 0.9), 54 + cos(t * 1.3), 0, 1.15);
    bubbles(g, body, tone(main)[0], t);
    shine(g, body, pose, light);
    face(g, act, pose.eyes, { smile: true });
    return headOf(pose);
  },
};

/** Hit the wall at speed. */
const splat: Goo = {
  skins: [["#3f9bff", "#d8f0ff"], ["#ff6a4d", "#ffe9c9"], ["#b04dff", "#f4dcff"]],
  draw(g, act, [main, light]) {
    const { t, k } = act;
    const y = 29 + sin(t * 0.7) * 1.5;
    const arms = Array.from({ length: 10 }, (_, i) => {
      const angle = (i / 10) * 6.283 + 0.2 + noise(i) * 0.35;
      const long = (i % 2 ? 21 : 29) + noise(i, 2) * 5 + sin(t * 2.2 + i * 2) * (1 + k * 4);
      return { x: 36 + cos(angle) * long * 1.15, y: y + sin(angle) * long * 0.85, r: i % 2 ? 2.4 : 3.8, angle };
    });
    const drops = [[12, 34, 20, 2], [23, 44, 14, 3], [35, 46, 15, 2], [47, 44, 17, 3.2], [60, 34, 25, 2.2]] as const;
    const lives = drops.map((_, i) => (t * 0.22 + i * 0.37) % 1);
    // What has already reached the floor
    g.shape(tone(main), (m) => {
      for (const [x, , , r] of drops) m.oval(x, 63, r * 2.4 + sin(t + x), 1.6);
    }, { depth: 1 });
    for (const [i, [x, from, long]] of drops.entries()) if (lives[i] > 0.75) g.shape(tone(main), (m) => m.oval(x, from + long * 0.7 + (lives[i] - 0.75) * 30, 1.4, 2.2), { depth: 1 });
    // Bits that came off on impact
    for (const [i, { x, y: at, angle }] of arms.entries()) if (i % 3 === 0) g.shape(tone(main), (m) => m.oval(x + cos(angle) * 7, at + sin(angle) * 6, 1.4, 1.4), { depth: 1 });
    const body = g.shape(tone(main), (m) => {
      m.goop([[36, y, 18], [27, y + 3, 11], [46, y + 2, 11]]);
      for (const { x, y: at, r, angle } of arms) {
        m.limb([[36 + cos(angle) * 13, y + sin(angle) * 11], [36 + (x - 36) * 0.72, y + (at - y) * 0.72], [x, at]], 5.5, 1.3);
        m.oval(x, at, r, r);
      }
      for (const [i, [x, from, long, r]] of drops.entries()) run(m, x, from - 4, long, r, 0.4 + 0.6 * ease(lives[i] / 0.75) * (1 - ease((lives[i] - 0.75) / 0.25)));
    }, { depth: 3, lit: 2 });
    for (const { x, y: at } of arms) g.inside(body, light, (m) => m.rect(x - 1, at - 1, 2, 1));
    g.inside(body, light, (m) => {
      m.limb([[22, y - 4], [25, y - 9], [31, y - 12]], 1);
      m.rect(36, y - 13, 3, 2);
    });
    // Its face took most of it
    const closed = act.shut || blinking(t);
    for (const [x, at, w, h] of [[23, y - 3, 6, 4], [43, y - 5, 4, 8]]) {
      g.dot(INK, x, at + (closed ? h - 1 : 0), w, closed ? 1 : h);
      if (!closed) g.dot("#ffffff", x, at, 2, 1);
    }
    g.shape([...dark], (m) => m.limb([[27, y + 9], [32, y + 7 + sin(t * 2)], [39, y + 10], [45, y + 7]], 0.8 + k * 3), { lit: 0, line: false });
    return { x: 36, y: y - 15, w: 12, ears: 19, eyes: [26, 45, y + 2] };
  },
};

/** Hasn't finished. */
const leftovers: Goo = {
  skins: [["#6fb04a", "#fff0cf", "#ffcf33", "#3f6a2a"], ["#b0609a", "#f4f1ff", "#8dff9a", "#6a2f62"], ["#4f9aa0", "#ffe0c0", "#ff6a4d", "#23565e"]],
  draw(g, act, [main, bone, gold, deep]) {
    const { t, k } = act;
    const pose = settle(act);
    const top = 27 + pose.s;
    const stuck = [["king", 11, 22 + sin(t * 1.1) * 1.5 - k * 4, -7, gold], ["rook", 62, 24 + sin(t * 1.4 + 2) * 1.5 - k * 4, 7, bone]] as const;
    // Still trying to get out, strings and all
    for (const [i, [piece, x, y, lean, color]] of stuck.entries()) {
      const d = i ? 1 : -1;
      const from: Point = [x - d * 14, top + 4];
      for (const [dy, sag] of [[-6, 3], [1, 2]]) g.shape(tone(main), (m) => strand(m, [x + lean * 0.4, y + dy], [from[0], from[1] + dy * 0.6], 2.6, 0.8, sag), { depth: 1 });
      const part = g.shape(tone(color), (m) => m.poly(PIECES[piece](x, y, lean)), { depth: 2 });
      g.inside(part, main, (m) => {
        for (const [dx, long] of [[-4, 7], [0, 11], [4, 5]]) m.limb([[x + lean * 0.5 + dx, y - 3], [x + lean * 0.4 + dx, y - 3 + long + sin(t + dx)]], 1);
      });
    }
    const body = g.shape(tone(main), (m) => {
      m.goop([[36, 40 + pose.s, 18], [24, 50, 16], [49, 50, 16], [13, 47, 10], [60, 47, 10], [11, 36, 5.5], [62, 37, 5.5]]);
      m.oval(36, 61, 33 + pose.wide, 4);
    }, { depth: 5, lit: 2 });
    swallowed(g, body, act.piece, bone, main, 51 + sin(t * 0.8) * 2, 54 + cos(t) * 1.5, 7);
    swallowed(g, body, "pawn", gold, main, 18 + cos(t * 0.7) * 2, 54 + sin(t * 1.2) * 1.5, -7);
    swallowed(g, body, "rook", deep, main, 34 + sin(t * 0.6) * 2, 59, 4);
    for (const [x, y, r] of [[27, 57, 1.6], [59, 45, 1.4], [43, 59, 1.4]]) g.inside(body, deep, (m) => m.oval(x, y + sin(t * 2 + x), r, r));
    bubbles(g, body, tone(main)[0], t);
    g.inside(body, mix(main, "#ffffff", 0.8), (m) => {
      m.limb([[23, top + 4], [26, top], [31, top - 3]], 1);
      m.rect(35, top - 4, 3, 2);
    });
    face(g, act, pose.eyes - 1);
    return { x: 36.5, y: 22 + pose.s, w: 11, ears: 16, eyes: [25, 42, pose.eyes + 5] };
  },
};

/** Somebody poured another goo over it. */
const drip: Goo = {
  skins: [["#ffe08a", "#e83e6c", "#ffd3de"], ["#8ff0d8", "#7a4bf0", "#e4d8ff"], ["#ffb3d6", "#2fa8c8", "#d8f8ff"]],
  draw(g, act, [under, over, light]) {
    const { t, k } = act;
    const pose = settle(act, 0.8);
    const body = g.shape(tone(under), lump(pose, t), { depth: 5, lit: 2 });
    const tongues = [[12, 45, 15, 2.6], [20, 47, 12, 3.2], [29, 46, 8, 2.2], [37, 46, 15, 3.4], [46, 46, 9, 2.4], [54, 47, 14, 3.2], [62, 45, 13, 2.2]] as const;
    const lives = tongues.map((_, i) => (t * (0.16 + k * 0.4) + i * 0.39) % 1);
    g.shape(tone(over), (m) => {
      m.oval(15, 63.5, 10 + sin(t), 1.8);
      m.oval(48, 63.5, 15 + sin(t + 2), 2);
    }, { depth: 1 });
    const coat = g.shape(tone(over), (m) => {
      m.oval(36.5, 42 + pose.s, 27 + pose.wide, 27 - pose.s);
      // It hangs in scallops where it hasn't got to yet
      for (let x = 4; x <= 69; x++) m.rect(x, 48 + pose.s + sin(x * 0.72 + t * 0.6) * 1.8, 1, 60, false);
      for (const [i, [x, y, long, r]] of tongues.entries()) run(m, x, y + pose.s - 3, long + 3, r, 0.3 + 0.7 * ease(lives[i] / 0.8) * (1 - ease((lives[i] - 0.8) / 0.2)));
      m.rect(-6, 65, 84, 10, false);
    }, { depth: 3, lit: 2 });
    for (const [i, [x, y, long]] of tongues.entries()) if (lives[i] > 0.8) g.shape(tone(over), (m) => m.oval(x, min(62, y + long * 0.8 + (lives[i] - 0.8) * 50), 1.6, 2.2), { depth: 1 });
    swallowed(g, coat, act.piece, under, over, 49 + sin(t * 0.9) * 2, 47 + cos(t * 1.3) * 2, sin(t * 0.7) * 3);
    g.inside(coat, light, (m) => {
      m.limb([[17, 30 + pose.s], [21, 24 + pose.s], [29, 19 + pose.s]], 1.1);
      m.rect(33, 18 + pose.s, 3, 2);
      for (const [x, y] of tongues) m.rect(x - 1, y + 1, 1, 4);
    });
    g.inside(body, mix(under, "#ffffff", 0.7), (m) => m.rect(25, 58, 2, 2));
    face(g, act, pose.eyes - 1);
    return { x: 36.5, y: 16 + pose.s, w: 13, ears: 21, eyes: [25, 42, pose.eyes + 5] };
  },
};

/** Under every desk. */
const gum: Goo = {
  skins: [["#ff6fb8", "#ffe3f2"], ["#57dcc0", "#e6fff8"], ["#6f8cff", "#e6ecff"]],
  draw(g, act, [main, light]) {
    const { t, k } = act;
    const beat = (t * (0.2 + k * 0.25)) % 1;
    const lift = 4 + sin(t * 1.8) * 2.5 + k * 4;
    const y = 36 - lift * 0.6;
    const base = 58 - lift;
    const sway = sin(t * 0.9) * 2;
    const roots = [[7, 16], [19, 25], [33, 35], [47, 46], [58, 55], [68, 61]];
    g.shape(tone(main), (m) => {
      // Stuck to the floor, and not coming off
      for (const [x, at] of roots) {
        m.oval(x, 63, 5, 2);
        strand(m, [x, 63], [at + sway * 0.4, base - 3], 3.6, max(0.5, 2.2 - lift * 0.2));
      }
    }, { depth: 2 });
    const body = g.shape(tone(main), (m) => {
      m.goop([[26 + sway, y - 1, 15], [45 + sway, y + 1, 16], [35 + sway, y - 6, 14], [20 + sway * 0.6, base - 10, 13], [51 + sway * 0.6, base - 9, 13], [36, base - 9, 14]]);
      for (const [, at] of roots) m.oval(at + sway * 0.4, base - 3, 4, 4);
    }, { depth: 5, lit: 2 });
    const [left, right, top] = [24 + sway, 43 + sway, y - 21];
    // Chewed
    for (const [x, at] of [[16, base - 10], [53, y - 6], [49, base - 6]]) g.inside(body, tone(main)[2], (m) => m.limb([[x, at], [x + 3, at + 2], [x + 6, at]], 0.5));
    g.inside(body, light, (m) => {
      m.limb([[19 + sway, y - 5], [23 + sway, y - 11], [29 + sway, y - 15]], 1.1);
      m.rect(33 + sway, y - 17, 3, 2);
    });
    const eyes = y - 6;
    face(g, act, eyes, { xs: [round(left), round(right) - 1], mouth: false });
    const [mx, my] = [35 + sway, eyes + 13];
    const popped = beat > 0.74;
    if (!popped) {
      const r = 2 + ease(beat / 0.7) * 13 + sin(t * 7) * 0.5;
      const bubble = g.shape([light, mix(main, light, 0.45), mix(main, light, 0.12)], (m) => m.oval(mx, my + r * 0.35, r * 1.06, r), { depth: 2, lit: 2 });
      g.inside(bubble, "#ffffff", (m) => m.oval(mx - r * 0.45, my - r * 0.1, r * 0.16, r * 0.26));
    } else {
      // All over its face
      const peel = (beat - 0.74) / 0.26;
      const wide = 17 * (1 - ease(peel)) + 2;
      const skin = [light, mix(main, light, 0.45), mix(main, light, 0.12)] as const;
      g.shape(skin, (m) => {
        m.goop([[mx, my + 1, wide * 0.55 + 2]]);
        for (let i = 0; i < 9; i++) {
          const angle = i * 0.698 + 0.3;
          const long = wide * (0.8 + noise(i, 8) * 0.45);
          strand(m, [mx, my + 1], [mx + cos(angle) * long, my + 1 + sin(angle) * long * 0.75], 2.4, 1);
        }
      }, { depth: 1 });
      if (peel < 0.25) for (let i = 0; i < 8; i++) g.dot(light, mx + cos(i * 0.785) * (20 + peel * 50), my + sin(i * 0.785) * (14 + peel * 40), 2, 2);
    }
    return { x: 36 + sway, y: top + 2, w: 12, ears: 18, eyes: [left + 1, right, eyes + 6] };
  },
};

/** Takes about an hour to warm up. */
const lava: Goo = {
  skins: [["#4a2fa8", "#ff5a2b", "#ffd23e"], ["#1f5f8f", "#ff4fa8", "#ffc4f0"], ["#8f2f5e", "#5dff9a", "#f4ff8a"]],
  draw(g, act, [main, hot, core]) {
    const { t, k, hatted } = act;
    const s = sin(t * 1.4);
    const warm = t * (0.12 + k * 0.15);
    // One bud at a time stretches off the top and lets go
    const bud = (t * (0.17 + k * 0.2)) % 1;
    const top = 17 + s;
    if (!hatted && bud > 0.45) {
      const up = (bud - 0.45) / 0.55;
      g.shape(tone(hot), (m) => m.oval(38 + sin(t * 2) * 2, top - 7 - up * 24, 4.6 - up * 2.6 + sin(t * 8) * 0.4, 5 - up * 2.8), { depth: 2 });
    }
    const body = g.shape(tone(main), (m) => {
      m.rows([[top, 28, 45], [top + 4, 20 - s, 53 + s], [30, 15 - s, 58 + s], [41, 17, 56], [49, 18 + s, 55 - s], [57, 9, 64], [62, 4, 69], [64, 7, 66]]);
      if (!hatted) m.goop([[38, top + 4, 9], [38 + sin(t * 2), top + 3 - ease(bud / 0.45) * 10 * (1 - ease((bud - 0.45) / 0.2)), 6]]);
    }, { depth: 4, lit: 2 });
    const glow = mix(main, hot, 0.35);
    const blobs = Array.from({ length: 7 }, (_, i): [number, number, number] => {
      const at = (warm + i * 0.1429) % 1;
      const r = (3.4 + noise(i, 2) * 4.4) * min(1, at * 6, (1 - at) * 6);
      return [36 + sin(i * 2.4 + t * 0.5) * (9 + noise(i) * 5), 66 - at * 48, r + 0.5];
    });
    const pool: [number, number, number][] = [[22, 64, 8], [37, 65, 10 + s], [51, 64, 8]];
    const wax = [...blobs, ...pool];
    g.inside(body, glow, (m) => m.goop(wax.map(([x, y, r]) => [x, y, r + 2.6])));
    g.inside(body, hot, (m) => m.goop(wax));
    g.inside(body, core, (m) => m.goop(wax.map(([x, y, r]) => [x - 0.5, y - 0.5, max(0.4, r - 2.6)])));
    g.inside(body, mix(main, "#ffffff", 0.75), (m) => {
      m.limb([[19, 32], [21, 26], [26, 22]], 1);
      m.rect(12, 57, 4, 1);
    });
    // Dark eyes get lost in the dark parts
    const closed = act.shut || blinking(t);
    for (const x of [24, 42]) {
      g.shape(["#ffffff", "#ffffff", "#e4dcf4"], (m) => m.oval(x + 1, 33 + s, 4, closed ? 1 : 5), { depth: 1 });
      if (!closed) g.dot(INK, x + round(sin(t * 0.7)), 31 + s, 3, 5);
    }
    g.shape([...dark], (m) => m.oval(34, 44 + s, 5, 1 + k * 5), { lit: 0, line: false });
    return { x: 36.5, y: top + 1, w: 12, ears: 20, eyes: [25, 43, 38 + s] };
  },
};

/** Smelled a pawn. */
const drool: Goo = {
  skins: [["#8f6bf5", "#ff7aa8", "#d8fff4"], ["#f08a3c", "#e8476a", "#fff6d8"], ["#4fb85e", "#ff8fc0", "#e8f4ff"]],
  draw(g, act, [main, tongue, spit]) {
    const { t, k } = act;
    const pose = settle(act, 0.8);
    const gape = 11 + sin(t * 1.3) * 2.5 + k * 5;
    const body = g.shape(tone(main), (m) => {
      lump(pose, t)(m);
      // Lips too heavy to lift
      m.goop([[17, 46, 11], [56, 46, 11], [36, 44, 20], [23, 57, 11], [50, 57, 11]]);
    }, { depth: 5, lit: 2 });
    const y = 39 + pose.s;
    const mouth = g.shape(["#3a0c34", "#3a0c34", "#3a0c34"], (m) => {
      m.oval(36.5, y + gape * 0.5, 19, gape * 0.62 + 1);
      for (let x = 16; x < 58; x++) m.rect(x, y - 12, 1, 10 + sin(x * 0.5) * 1.2, false);
    }, { lit: 0 });
    g.inside(mouth, "#6a1848", (m) => m.oval(37, y + gape + 1, 13, gape * 0.5));
    // All the way to the floor
    const sway = sin(t * 1.1) * 3;
    const lick = g.shape(tone(tongue), (m) => m.limb([[35, y + gape * 0.6], [40 + sway * 0.3, y + gape * 0.9], [44 + sway * 0.6, 57], [50 + sway, 62], [58 + sway, 62]], 6.5, 3.6), { depth: 3, lit: 1 });
    g.inside(lick, tone(tongue)[2], (m) => m.limb([[37, y + gape * 0.8], [41 + sway * 0.3, y + gape + 3], [45 + sway * 0.6, 58]], 0.6));
    const wet = [spit, mix(spit, main, 0.18), mix(spit, main, 0.4)] as const;
    for (const [i, x] of [22, 29, 49].entries()) {
      const lean = sin(t * 0.9 + i) * 1.5;
      const bottom = y + gape * (i === 1 ? 1 : 0.84);
      g.shape(wet, (m) => strand(m, [x, y - 2], [x + lean, bottom], 2.2, max(0.4, 1.7 - gape * 0.07)), { depth: 1, line: false });
    }
    for (const [i, [x, from, long]] of [[20, 49, 13], [30, 52, 10], [56, 44, 18]].entries()) {
      const life = (t * 0.25 + i * 0.4) % 1;
      g.shape(wet, (m) => run(m, x, from + pose.s, long, 1.6, ease(life / 0.8)), { depth: 1, line: false });
    }
    g.shape(wet, (m) => m.oval(27, 64, 9 + sin(t * 1.5), 1.4), { depth: 1 });
    // Looking at two different pawns
    const closed = act.shut || blinking(t);
    for (const [x, up, r, gaze] of [[25, 0, 6, -1], [45, 2, 5, 2]]) {
      const at = 28 + pose.s + up;
      g.shape(["#ffffff", "#ffffff", "#ddd6ee"], (m) => m.oval(x, at, r, closed ? 1 : r), { depth: 1 });
      if (!closed) g.dot(INK, x + gaze + round(sin(t * 0.6 + x)), at - 1, 3, 4);
    }
    g.inside(body, mix(main, "#ffffff", 0.75), (m) => {
      m.rect(33, pose.top + 2, 5, 2);
      m.rect(14, 41, 2, 5);
    });
    return { ...headOf(pose), eyes: [25, 45, 33 + pose.s] };
  },
};

/** Never goes off. Neither does the bee. */
const honey: Goo = {
  skins: [["#f5a21f", "#fff3b0", "#b8560e"], ["#f0607a", "#ffe3e0", "#a01f4a"], ["#b4d63c", "#fbffd0", "#5f8a1a"]],
  draw(g, act, [main, light, deep]) {
    const { t, k, hatted } = act;
    const pose = settle(act, 0.7);
    const { top, s } = pose;
    const honeyed = [light, mix(main, light, 0.25), main] as const;
    const pour = 36 + sin(t * 2.6) * 4;
    const sides = [[10, 46, 16, 2.6], [63, 43, 19, 3]] as const;
    const body = g.shape(tone(main), (m) => {
      m.goop([[36.5, 38 + s, 22], [27, 42 + s, 17], [46, 42 + s, 17], [20, 55, 13], [53, 55, 13], [36, 56, 14]]);
      m.oval(36, 61, 34 + s, 4);
      for (const [i, [x, y, long, r]] of sides.entries()) run(m, x, y, long, r, 0.5 + 0.5 * sin(t * 0.6 + i * 2));
    }, { depth: 3, lit: 2 });
    // Light gets in at the top and collects at the bottom
    g.paint(body, (x, y) => {
      const edge = Math.hypot((x - 34) / 29, (y - 38 - s) / 27);
      const depth = edge + sin(x * 0.2 + t * 0.7) * 0.04 + sin(y * 0.3 - t * 0.5) * 0.04;
      if (depth > 0.9) return null;
      return depth < 0.42 ? mix(main, deep, 0.5) : depth < 0.66 ? mix(main, deep, 0.28) : null;
    });
    swallowed(g, body, act.piece, deep, main, 25 + sin(t * 0.5) * 1.5, 49 + cos(t * 0.6), sin(t * 0.4) * 2);
    g.inside(body, mix(main, light, 0.55), (m) => m.limb([[16, 58], [30, 61], [46, 60], [58, 57]], 1.3));
    for (let i = 0; i < 5; i++) g.inside(body, light, (m) => m.oval(17 + i * 9 + sin(t + i), 59 - ((t * 0.07 + i * 0.23) % 1) * 34, 1.2, 1.2));
    // Busy
    const [bx, by] = [48 + sin(t * 0.5) * 2, 52 + cos(t * 0.6) * 1.5];
    for (const d of [-1, 1]) g.inside(body, mix(light, main, 0.2), (m) => m.oval(bx + d * 2 - 1, by - 6, 2, 3 + sin(t * 1.5 + d) * 0.8));
    g.inside(body, INK, (m) => m.oval(bx, by, 7, 4.4));
    g.inside(body, "#ffd21f", (m) => {
      m.oval(bx, by, 6, 3.4);
      m.rect(bx - 2, by - 5, 2, 10, false);
      m.rect(bx + 2, by - 5, 2, 10, false);
    });
    g.inside(body, INK, (m) => m.rect(bx - 5, by - 1, 1, 2));
    if (!hatted) {
      const land = top - 1;
      g.shape(honeyed, (m) => {
        m.limb([[36, -17], [36 + sin(t * 2.6 - 1) * 1.5, land - 12], [pour, land - 1]], 3, 1.6);
        // It folds over itself as it lands
        for (let i = 0; i < 3; i++) m.oval(36 + sin(t * 2.6 - i * 1.5) * 2.5, land + 4 - i * 2.4, 11 - i * 3, 2);
      }, { depth: 1 });
    }
    g.inside(body, light, (m) => {
      m.limb([[17, 35 + s], [20, 28 + s], [25, 24 + s]], 1.2);
      m.rect(16, 39 + s, 2, 3);
    });
    const eyes = pose.eyes - 1 + k;
    face(g, act, eyes);
    return { x: 36.5, y: top - 1, w: 13, ears: 20, eyes: [25, 42, eyes + 6] };
  },
};

/** Don't count them until they've hatched. */
const spawn: Goo = {
  skins: [["#8fe0c0", "#2c3a6a", "#f0fff8"], ["#ffb0c0", "#6a1f4a", "#fff0f2"], ["#c0b0ff", "#2a1c5e", "#f6f2ff"]],
  draw(g, act, [main, young, light]) {
    const { t } = act;
    const pose = settle(act);
    const body = g.shape(tone(main), lump(pose, t), { depth: 5, lit: 2 });
    swallowed(g, body, act.piece, young, main, 49 + sin(t * 0.9) * 2, 47 + cos(t * 1.3) * 2, sin(t * 0.7) * 3);
    // A few eggs drifting about in it, each with a wriggler
    for (const [i, [x, y]] of [[19, 52], [29, 58], [24, 44], [37, 53], [14, 58]].entries()) {
      const [ex, ey] = [x + sin(t * 0.5 + i * 2) * 1.5, y + cos(t * 0.6 + i) * 1.2];
      g.inside(body, mix(main, light, 0.6), (m) => m.oval(ex, ey, 2.6, 2.6));
      g.inside(body, young, (m) => m.oval(ex + round(sin(t * 2 + i)), ey, 1, 1));
    }
    shine(g, body, pose, light);
    face(g, act, pose.eyes);
    return headOf(pose);
  },
};

/** Keeps the castle. */
const moat: Goo = {
  skins: [["#6fc8e8", "#2f6fb0", "#eafaff", "#ffcf33"], ["#8fd8a8", "#2f7a6a", "#f0fff4", "#ff8a5c"], ["#a8b8f0", "#4a4fa8", "#f2f4ff", "#ffe14d"]],
  draw(g, act, [main, deep, light, piece]) {
    const { t, k } = act;
    const pose = settle(act);
    const body = g.shape(tone(main), lump(pose, t), { depth: 5, lit: 2 });
    // Water halfway up, sloshing more when it's worked up
    const level = (x: number) => 50 + pose.s * 0.5 + sin(x * 0.35 + t * 2) * (1 + k * 2);
    g.paint(body, (x, y) => (y > level(x) ? mix(main, deep, y > level(x) + 7 ? 0.55 : 0.35) : null));
    swallowed(g, body, act.piece, piece, mix(main, deep, 0.4), 49 + sin(t * 0.9) * 2, 49 + cos(t * 1.3) * 1.2, sin(t * 0.7) * 3);
    for (let x = 14; x < 60; x += 9) g.inside(body, light, (m) => m.rect(x + round(sin(t + x) * 2), round(level(x)), 3, 1));
    shine(g, body, pose, light);
    face(g, act, pose.eyes);
    return headOf(pose);
  },
};

/** Hasn't moved since the last ice age. */
const ice: Goo = {
  skins: [["#8fdcff", "#ffcf33"], ["#c9b8ff", "#ff6fb5"], ["#8ff0d0", "#e83e5c"]],
  draw(g, act, [main, piece]) {
    const { t, k } = act;
    const shake = k ? round(sin(t * 60) * k * 1.5) : 0;
    const points: Point[] = [[26, 20], [44, 17], [56, 28], [62, 45], [68, 64], [5, 64], [10, 46], [15, 29]];
    const body = g.shape(tone(main), (m) => {
      m.poly(points.map(([x, y]): Point => [x + shake, y]));
      for (const [x, h] of [[8, 9], [16, 6], [62, 11], [55, 7]]) m.poly([[x - 4 + shake, 65], [x + shake, 64 - h], [x + 5 + shake, 65]]);
    }, { depth: 5, lit: 2 });
    const facets: [Point[], string][] = [
      [[[26, 20], [44, 17], [38, 29], [24, 31]], mix(main, "#ffffff", 0.7)],
      [[[44, 17], [56, 28], [50, 40], [38, 29]], mix(main, "#ffffff", 0.35)],
      [[[15, 29], [26, 20], [24, 31], [13, 50], [10, 46]], mix(main, "#ffffff", 0.5)],
      [[[50, 40], [56, 28], [62, 45], [68, 64], [55, 64]], mix(main, "#2b3f9c", 0.4)],
      [[[13, 50], [24, 58], [20, 64], [5, 64]], mix(main, "#2b3f9c", 0.2)],
    ];
    for (const [facet, color] of facets) g.inside(body, color, (m) => m.poly(facet.map(([x, y]): Point => [x + shake, y])));
    swallowed(g, body, act.piece, piece, main, 45 + shake, 49, -6);
    for (const [from, to] of [[[38, 18], [34, 27]], [[34, 27], [40, 33]], [[34, 27], [27, 25]], [[58, 40], [52, 47]], [[12, 44], [19, 49]]] as const) g.inside(body, "#ffffff", (m) => m.limb([[from[0] + shake, from[1]], [to[0] + shake, to[1]]], 0.4));
    face(g, act, 34, { xs: [23 + shake, 37 + shake], mouth: false });
    g.dot(INK, 26 + shake, 45, 10);
    for (let i = 0; i < 4; i++) if ((t * 1.3 + i * 0.7) % 3 < 0.35) {
      const [x, y] = [[20, 24], [57, 35], [12, 55], [47, 21]][i];
      g.dot("#ffffff", x - 2, y, 5);
      g.dot("#ffffff", x, y - 2, 1, 5);
    }
    return { x: 35 + shake, y: 19, w: 11, ears: 19, eyes: [24, 38, 40] };
  },
};

/** Is eating through the floor. */
const acid: Goo = {
  skins: [["#a8f02c", "#f4f1ff", "#3f7a12"], ["#ff4fd8", "#ffe98a", "#7a1a78"], ["#ffb31f", "#d0f4ff", "#8a3a10"]],
  draw(g, act, [main, piece, deep]) {
    const { t, k } = act;
    const pose = settle(act, 0.7);
    const boil = [0, 1, 2, 3, 4, 5].map((i) => ({ x: 17 + i * 7.6, life: (t * (0.7 + k) + i * 0.37) % 1 }));
    for (let i = 0; i < 6; i++) {
      const rise = (t * 0.35 + i * 0.17) % 1;
      g.dot(rise < 0.5 ? main : mix(main, "#1c2050", 0.55), 16 + i * 8 + sin(t * 2 + i) * 3, 18 - rise * 30, rise < 0.4 ? 2 : 1, rise < 0.4 ? 2 : 1);
    }
    const body = g.shape(tone(main), (m) => {
      lump(pose, t)(m);
      for (const { x, life } of boil) if (life < 0.85) m.oval(x, pose.top + 5 + ((x - 36) / 10) ** 2 * 1.7 - life * 3, 1 + life * 4.5, 1 + life * 4.5);
    }, { depth: 5, lit: 2 });
    for (const { x, life } of boil) if (life >= 0.85) for (const d of [-1, 1]) g.dot(main, x + d * 5, pose.top - 3 + ((x - 36) / 10) ** 2 * 1.7, 2, 2);
    // What's left of it
    swallowed(g, body, act.piece, piece, main, 47, 51, sin(t) * 3);
    g.paint(body, (x, y) => (x > 38 && x < 58 && y > 39 && noise(floor(x / 2), floor(y / 2), floor(t * 0.5)) > 0.72 ? mix(main, deep, 0.25) : null));
    for (const [x, y, r] of [[17, 53, 3], [29, 58, 2], [57, 42, 2]]) g.inside(body, deep, (m) => m.oval(x, y + sin(t * 2 + x), r, r));
    shine(g, body, pose, "#ffffff");
    const [left, right] = [26, 43];
    const closed = act.shut || blinking(t);
    g.shape(["#ffffff", "#ffffff", "#d8e6b8"], (m) => m.oval(left, pose.eyes + 2, 6, 6), { depth: 2 });
    if (closed) g.dot(INK, left - 6, pose.eyes + 2, 13);
    else g.dot(INK, left - 1 + round(sin(t * 5) * 2), pose.eyes + 1 + round(cos(t * 3.7) * 2), 2, 2);
    g.dot(INK, right - 1, pose.eyes + (closed ? 4 : 0), 3, closed ? 1 : 5);
    for (let i = 0; i < 13; i++) g.dot(INK, 27 + i, pose.eyes + 12 + round(sin(i * 1.3 + t * 6) * 1.2), 1, 1 + round(k * 4));
    return { ...headOf(pose), eyes: [left, right, pose.eyes + 8] };
  },
};

/** No signal. */
const snow: Goo = {
  skins: [["#9aa0b8"], ["#7fb8a0"], ["#c08ab0"]],
  draw(g, act, [main]) {
    const { t, k } = act;
    const pose = settle(act);
    const shades = [mix(main, INK, 0.75), mix(main, INK, 0.45), main, mix(main, "#ffffff", 0.6), "#ffffff"];
    const tick = floor(t * 14);
    const body = g.shape(tone(main), lump(pose, t), { depth: 5 });
    const band = (t * 22) % 70;
    const bars = k > 0.2 || t % 7 < 0.5;
    g.paint(body, (x, y) => {
      if (bars && y > 24) return y > 54 ? (noise(floor(x / 5), 1) > 0.5 ? "#ffffff" : INK) : ["#f4f1ff", "#ffe14d", "#4fd8ff", "#5dff9a", "#ff5fd2", "#ff4d4d", "#4a5cff"][floor((x - 8) / 8.2)] ?? null;
      const value = noise(floor(x / 2), y, tick);
      return shades[min(4, floor(value * 4 + (abs(y - band) < 4 ? 1.4 : 0)))];
    });
    g.shear((y) => (abs(y - band) < 2 ? 3 : noise(y, tick) > 0.96 ? 2 : 0));
    for (const x of [24, 41]) g.dot(INK, x - 2, pose.eyes - 2, 7, 10);
    if (!act.shut && !blinking(t)) for (const x of [24, 41]) g.dot("#ffffff", x, pose.eyes, 3, 6);
    else for (const x of [24, 41]) g.dot("#ffffff", x - 1, pose.eyes + 4, 5);
    g.dot(INK, 26, pose.eyes + 11, 15, 3 + round(k * 4));
    g.dot("#ffffff", 28, pose.eyes + 12, 11);
    return headOf(pose);
  },
};

const CRACKS = Array.from({ length: 15 }, (_, i): Point => [10 + noise(i, 3) * 54, 20 + noise(i, 7) * 44]);
/** Warm to the touch. */
const magma: Goo = {
  skins: [["#2e2238", "#ff5a1f", "#ffe14d"], ["#1c2a3c", "#1f8bff", "#b8f6ff"], ["#2a1c3c", "#c03bff", "#ffc4f5"]],
  draw(g, act, [rock, hot, core]) {
    const { t, k } = act;
    const pose = settle(act, 0.5);
    for (let i = 0; i < 7; i++) {
      const rise = (t * 0.4 + i * 0.143) % 1;
      if (rise < 0.8) g.dot(rise < 0.35 ? core : hot, 14 + i * 7 + sin(t * 3 + i * 2) * 4, 26 - rise * 40, rise < 0.3 ? 2 : 1, rise < 0.3 ? 2 : 1);
    }
    const body = g.shape(tone(rock), lump(pose, t), { depth: 5, lit: 2 });
    const pulse = 0.5 + 0.5 * sin(t * 2) + k * 2;
    g.paint(body, (x, y) => {
      let [a, b] = [99, 99];
      for (const [cx, cy] of CRACKS) {
        const d = Math.hypot(x - cx, (y - cy) * 1.15);
        if (d < a) [a, b] = [d, a];
        else if (d < b) b = d;
      }
      const gap = b - a;
      // It cools round the face
      const heat = (1 + pulse * 0.7 + (y - 30) * 0.035) * min(1, Math.hypot((x - 33) / 16, (y - pose.eyes - 5) / 11) ** 4);
      if (heat < 0.25) return null;
      return gap < heat * 0.45 ? core : gap < heat ? hot : gap < heat + 0.9 ? mix(rock, hot, 0.45) : null;
    });
    const closed = act.shut || blinking(t);
    for (const x of [23, 40]) {
      g.dot(INK, x, pose.eyes - 1, 5, 8);
      g.dot(core, x + (closed ? 0 : 1), pose.eyes + (closed ? 4 : 0), closed ? 5 : 3, closed ? 1 : 6);
    }
    g.dot(INK, 26, pose.eyes + 9, 15, 4 + round(k * 4));
    g.dot(k > 0.1 ? core : hot, 28, pose.eyes + 10, 11, 1 + round(k * 4));
    return headOf(pose);
  },
};

/** Oil. Drips upwards. */
const slick: Goo = {
  skins: [["#100c20", "0"], ["#1c0a16", "2"], ["#06141c", "4"]],
  draw(g, act, [main, start]) {
    const { t, k } = act;
    const pose = settle(act, 0.8);
    for (let i = 0; i < 5; i++) {
      const rise = (t * 0.2 + i * 0.2) % 1;
      const x = 18 + i * 9 + sin(i * 4) * 3;
      const y = 22 + ((x - 36) / 10) ** 2 * 1.6 - rise * 34;
      g.shape([hue(t + i), main, main], (m) => {
        m.oval(x, y, 2.6 - rise * 1.6, 3.4 - rise * 2);
        if (rise < 0.3) m.limb([[x, y], [x, 27 + ((x - 36) / 10) ** 2 * 1.6]], 1.2);
      }, { depth: 1 });
    }
    const body = g.shape([main, main, main], lump(pose, t), { lit: 0 });
    g.paint(body, (x, y) => {
      const r = Math.hypot((x - 36.5) / 27, (y - 45) / 25);
      const swirl = r * 9 + sin(x * 0.16 + t * 0.9) * 0.9 + sin(y * 0.21 - t * 0.7) * 0.9;
      const film = r - 0.62 + sin(x * 0.12 + y * 0.09 + t * 0.6) * 0.16 + k * 0.3;
      if (film < 0) return null;
      const color = hue(Number(start) + swirl + t * 0.5);
      return film > 0.22 ? color : mix(color, main, film > 0.11 ? 0.45 : 0.78);
    });
    g.inside(body, "#ffffff", (m) => {
      m.rect(22, pose.top + 7, 6, 1);
      m.rect(19, pose.top + 10, 1, 4);
    });
    face(g, act, pose.eyes, { ink: "#ffffff", glint: null });
    return headOf(pose);
  },
};

/** Ate the weather. */
const storm: Goo = {
  skins: [["#4a5f9c", "#c9d6f4", "#ffe14d"], ["#6a4a8a", "#f0c9f4", "#8ff0ff"], ["#3f6a5e", "#d0f0d8", "#ff8ad8"]],
  draw(g, act, [main, cloud, bolt]) {
    const { t, k } = act;
    const pose = settle(act);
    const beat = floor(t * (1.4 + k * 4));
    const into = t * (1.4 + k * 4) - beat;
    const strike = noise(beat) > 0.45 && into < 0.35;
    const body = g.shape(tone(strike ? mix(main, "#ffffff", 0.35) : main), lump(pose, t), { depth: 5, lit: 2 });
    const colors = [cloud, mix(cloud, main, 0.35), mix(cloud, main, 0.7)];
    const puffs = [0, 1, 2, 3, 4, 5].map((i) => [8 + ((i * 11 + t * 4) % 62), 26 + noise(i) * 5 + pose.s, 6 + noise(i, 4) * 4]);
    swallowed(g, body, act.piece, bolt, main, 49 + sin(t * 0.9) * 2, 49 + cos(t * 1.3) * 2, sin(t * 0.7) * 3);
    for (const [i, dy] of [[2, 5], [1, 2], [0, 0]]) for (const [x, y, r] of puffs) g.inside(body, colors[i], (m) => m.oval(x, y + dy - 3, r, r * 0.62));
    for (let i = 0; i < 14; i++) {
      const fall = (t * 1.5 + noise(i, 2)) % 1;
      g.inside(body, colors[1], (m) => m.rect(14 + noise(i) * 46 - fall * 4, 36 + fall * 26, 1, 3));
    }
    if (strike) {
      let x = 20 + noise(beat, 1) * 32;
      for (let y = 33; y < 62; y += 6) {
        const next = x + (noise(beat, y) - 0.5) * 16;
        g.inside(body, "#ffffff", (m) => m.limb([[x, y], [next, y + 6]], 1.5));
        g.inside(body, bolt, (m) => m.limb([[x, y], [next, y + 6]], 0.6));
        x = next;
      }
    }
    const eyes = pose.eyes + 3;
    for (const at of [24, 41]) g.dot(INK, at - 1, eyes - 1, 5, 8);
    const closed = act.shut || blinking(t);
    for (const at of [24, 41]) g.dot(strike ? "#ffffff" : bolt, at - (closed ? 1 : 0), eyes + (closed ? 4 : 0), closed ? 5 : 3, closed ? 1 : 6);
    g.dot(INK, 28, eyes + 10, 11, 1 + round(k * 4));
    return { ...headOf(pose), eyes: [25, 42, eyes + 6] };
  },
};

/** Works on my machine. */
const glitch: Goo = {
  skins: [["#35d6b4", "#ffcf33", "#eafff8"], ["#ff5fa2", "#4fd8ff", "#fff0f8"], ["#4a5cff", "#5dff9a", "#e0e6ff"]],
  draw(g, act, skin) {
    const { t, k } = act;
    const head = goo.draw(g, act, skin);
    const tick = floor(t * 9);
    const bad = k > 0.1 || noise(floor(t * 1.7), 5) > 0.45;
    g.ghost("#ff2d6a", "#2de0ff", bad ? 3 + round(noise(tick) * 3) : 1);
    g.shear((y) => {
      const slice = floor((y + noise(tick) * 9) / 7);
      return bad && noise(slice, tick) > 0.6 ? round((noise(slice, tick, 1) - 0.5) * 22) : 0;
    });
    // Parts of it have been saved over
    const blocks = bad ? 6 : 2;
    for (let i = 0; i < blocks; i++) {
      const [x, y] = [8 + floor(noise(i, floor(tick / 2)) * 13) * 4, 22 + floor(noise(i, floor(tick / 2), 1) * 10) * 4];
      const color = ["#ff2d6a", "#2de0ff", "#ffe14d", INK, "#ffffff"][i % 5];
      for (let j = 0; j < 4; j++) for (let n = 0; n < 8; n++) if (noise(i, j, n) > 0.45) g.dot(color, x + n, y + j);
    }
    return head;
  },
};

/** Lives in eleven dimensions. */
const om: Goo = {
  skins: [["#1b1145", "#ffffff", "#9a6bff"], ["#08060f", "#ffe14d", "#ff5fa2"], ["#fff4ff", "#7a5cff", "#ffd23e"], ["#ff6fd0", "#e8fbff", "#35e0ff"]],
  draw(g, { t, k, shut }, [main, light, edge]) {
    const s = sin(t * 1.5);
    const y = 33 + s * 2;
    // A cube inside a cube, turning through itself
    const turn = t * 0.5 + k * 5;
    const spin = t * 0.35;
    const corners = Array.from({ length: 16 }, (_, i): Point => {
      let [x, up, z, w] = [0, 1, 2, 3].map((axis): number => ((i >> axis) & 1 ? 1 : -1));
      [x, w] = [x * cos(turn) - w * sin(turn), x * sin(turn) + w * cos(turn)];
      [x, z] = [x * cos(spin) - z * sin(spin), x * sin(spin) + z * cos(spin)];
      up -= z * 0.22;
      const scale = 52 / (3.4 - w * 0.9);
      return [36 + (x + z * 0.28) * scale, y + up * scale];
    });
    const faint = mix(edge, "#1c2050", 0.45);
    for (let i = 0; i < 16; i++) for (let axis = 0; axis < 4; axis++) {
      const j = i ^ (1 << axis);
      if (j < i) continue;
      const [[ax, ay], [bx, by]] = [corners[i], corners[j]];
      const steps = ceil(max(abs(bx - ax), abs(by - ay))) + 1;
      for (let n = 0; n <= steps; n++) g.dot(axis === 3 ? edge : faint, ax + ((bx - ax) * n) / steps, ay + ((by - ay) * n) / steps);
    }
    const form = (dx: number) => (m: Mask) => {
      m.oval(36 + dx, y - 1, 17, 17);
      m.rect(19 + dx, y - 1, 35, 18);
      for (let i = 0; i < 4; i++) m.oval(23.3 + dx + i * 8.5, y + 17 + sin(t * 3 + i * 1.4) * 1.5, 4.2, 5);
    };
    // The same goo, a little to either side of now
    const far = 5 + s + k * 9;
    for (const d of [-1, 1]) for (const [share, shift, line] of [[1, 1.5, true], [0.5, 0.8, false]] as const) {
      const color = hue(t + d * shift + 1);
      g.shape([color, color, color], form(d * far * share), { lit: 0, line });
    }
    const body = g.shape([hue(t + 1), main, mix(main, edge, 0.5)], form(0), { depth: 4, lit: 2 });
    for (let i = 0; i < 16; i++) if ((i * 7 + floor(t * 3)) % 5) g.inside(body, i % 3 ? mix(light, edge, 0.3) : hue(i + t), (m) => m.rect(21 + ((i * 23) % 31), y - 14 + ((i * 17 + t * 3) % 34), 1, 1));
    g.shape(["#ffffff", "#ffffff", "#cfd2ee"], (m) => m.oval(36, y - 9, 4, 3 + k), { depth: 1 });
    g.dot(hue(t * 2), 35, y - 10, 3, 3);
    g.dot(INK, 36, y - 9);
    const closed = shut || blinking(t);
    for (const x of [25, 44]) g.dot(light, x, y + (closed ? 1 : -3), 3, closed ? 1 : 6);
    if (k > 0.1) g.dot(light, 35, y + 4, 3, 2 + round(k * 3));
    else {
      for (const x of [33, 39]) g.dot(light, x, y + 4);
      g.dot(light, 34, y + 5, 5);
    }
    return { x: 36, y: y - 17, w: 11, ears: 18, eyes: [26, 45, y + 3] };
  },
};

/* The story's cast. Nobody can wear these: the wardrobe only offers the goos above. */

type Pose = ReturnType<typeof settle>;
/** An ordinary goo with one thing that gives it away. */
const townie = (skin: string[], extra: (g: Pen, act: Act, pose: Pose, body: Mask, skin: string[]) => void): Goo => ({
  skins: [skin],
  draw(g, act, colors) {
    const [main, light] = colors;
    const pose = settle(act);
    const body = g.shape(tone(main), lump(pose, act.t), { depth: 5, lit: 2 });
    swallowed(g, body, act.piece, light, main, 49 + sin(act.t * 0.9) * 2, 49 + cos(act.t * 1.3) * 2, sin(act.t * 0.7) * 3);
    bubbles(g, body, tone(main)[0], act.t);
    shine(g, body, pose, light);
    face(g, act, pose.eyes);
    extra(g, act, pose, body, colors);
    return headOf(pose);
  },
});
const star = (x: number, y: number, r: number): Point[] =>
  Array.from({ length: 10 }, (_, i) => [x + sin((i * PI) / 5) * (i % 2 ? r * 0.45 : r), y - cos((i * PI) / 5) * (i % 2 ? r * 0.45 : r)]);

/** Reading glasses on a chain, and rosy cheeks. */
const auntie = townie(["#c98bff", "#f2e6ff", "#ffd86b"], (g, act, { eyes: y }, body, [, , gold]) => {
  for (const x of [18, 47]) g.inside(body, "#ff8fc0", (m) => m.rect(x, y + 8, 4, 2));
  g.shape(tone(gold), (m) => {
    for (const x of [25.5, 42.5]) {
      m.oval(x, y + 3, 6, 5.5);
      m.oval(x, y + 3, 4.5, 4, false);
    }
    m.rect(30, y + 2, 8, 1);
    m.limb([[19, y + 5], [16, y + 14], [20, y + 22]], 0.5);
  }, { depth: 1 });
});
/** Shades, at midnight. */
const dj = townie(["#3fd6ff", "#e0fbff"], (g, act, { eyes: y }) => {
  g.shape(["#4a3f80", "#1c1430", "#1c1430"], (m) => {
    m.rect(17, y - 1, 15, 9);
    m.rect(36, y - 1, 15, 9);
    m.rect(31, y + 1, 6, 2);
  }, { depth: 1 });
  for (const x of [19, 38]) {
    g.dot("#ff5fa2", x, y + 1, 4, 1);
    g.dot("#ffffff", x, y, 2, 1);
  }
});
/** A badge and a moustache. */
const cop = townie(["#4a6cff", "#e2e8ff", "#ffd400"], (g, act, { eyes: y, s }, body, [, , gold]) => {
  g.shape(tone(gold), (m) => m.poly(star(21, 51 + s, 5.5)), { depth: 1 });
  g.shape(tone("#4a2c10"), (m) => m.limb([[24, y + 12], [29, y + 8], [33.5, y + 10], [38, y + 8], [43, y + 12]], 2.2, 1.6), { depth: 1 });
});
/** A clipboard, with your name on it. */
const kevin = townie(["#a8e05a", "#f2ffe0"], (g, { t }, { s }, body, [main]) => {
  const up = s + sin(t * 2) * 1.5;
  g.shape(tone(main), (m) => m.limb([[56, 52], [62, 48 + up], [63, 44 + up]], 3, 2.4), { depth: 2 });
  const board = g.shape(tone("#a5662f"), (m) => m.poly([[56, 30 + up], [71, 31 + up], [70, 50 + up], [55, 49 + up]]), { depth: 2 });
  g.inside(board, "#f4f1ff", (m) => m.poly([[58, 33 + up], [69, 34 + up], [68, 47 + up], [57, 46 + up]]));
  for (const y of [37, 40, 43]) g.inside(board, "#8087c8", (m) => m.rect(59, y + up, 8, 1));
  g.shape(tone("#c3cad9"), (m) => m.rect(60, 28 + up, 7, 3), { depth: 1 });
});
/** A bandana and a toothpick. */
const rex = townie(["#ff8a3d", "#ffe9d0", "#e3173a"], (g, act, { eyes: y }, body, [, , red]) => {
  g.dot("#e8c48a", 42, y + 9, 6, 1);
  const cloth = g.shape(tone(red), (m) => m.poly([[17, y + 15], [56, y + 15], [36.5, y + 27]]), { depth: 2 });
  for (const [x, at] of [[24, 17], [32, 19], [40, 17], [48, 17], [36, 23]]) g.inside(cloth, "#ffffff", (m) => m.rect(x, y + at, 1, 1));
});
/** Bow tie, and a card up the sleeve. */
const dealer = townie(["#e3173a", "#ffe0e6"], (g, { t }, { eyes: y }) => {
  g.shape(tone("#2c2c52"), (m) => {
    m.poly([[28, y + 12], [36.5, y + 16], [28, y + 20]]);
    m.poly([[45, y + 12], [36.5, y + 16], [45, y + 20]]);
    m.oval(36.5, y + 16, 2.5, 2.5);
  }, { depth: 1 });
  const flip = abs(cos(t * 1.6));
  const card = g.shape(["#ffffff", "#f4f1ff", "#c3c6e6"], (m) => m.rect(58 - 4 * flip, 44, max(1, 9 * flip), 12), { depth: 1 });
  if (flip > 0.4) g.inside(card, "#e3173a", (m) => m.poly([[58, 47], [60, 50], [58, 53], [56, 50]]));
});

/** A goo living in a can, wearing the lid. */
const tincan: Goo = {
  skins: [["#57e0c8", "#c3cad9", "#e3173a", "#ffd400"], ["#5cff8d", "#7f88a3", "#2a0a2c", "#5cff8d"]],
  draw(g, act, [main, metal, label, print]) {
    const { t, k } = act;
    const s = sin(t * 3) * (1 + k * 3);
    const top = 17 + s * 1.4;
    for (const d of [-1, 1]) g.shape(tone(main), (m) => m.limb([[36.5 + d * 18, 47], [36.5 + d * 25, 43 - sin(t * 2 + d) * 3], [36.5 + d * 27, 35 + sin(t * 2 + d) * 4]], 3.2, 2.2), { depth: 2 });
    const body = g.shape(tone(main), (m) => {
      m.oval(36.5, top + 15, 18 - s * 0.4, 16 + s * 0.4);
      m.rect(19, top + 15, 36, 26);
    }, { depth: 4, lit: 2 });
    g.inside(body, tone(main)[0], (m) => {
      m.rect(26, top + 4, 6, 2);
      m.rect(23, top + 7, 2, 4);
    });
    face(g, act, top + 7);
    const [shiny, , dull] = tone(metal);
    const can = g.shape(tone(metal), (m) => {
      m.rect(15, 41, 44, 21);
      m.oval(37, 61, 22, 3);
    }, { depth: 5, lit: 2 });
    g.inside(can, label, (m) => m.rect(15, 46, 44, 11));
    g.inside(can, print, (m) => {
      m.rect(15, 48, 44, 1);
      m.rect(15, 54, 44, 1);
      m.poly(star(37, 51, 3));
    });
    for (const y of [43, 59]) g.inside(can, dull, (m) => m.rect(15, y, 44, 1));
    g.inside(can, shiny, (m) => m.rect(20, 41, 3, 21));
    g.inside(can, "#ffffff", (m) => m.rect(21, 42, 1, 3));
    // The front of the rim, in front of the goo
    g.shape(tone(metal), (m) => {
      m.oval(37, 41, 23, 3.5);
      m.rect(14, 41, 47, 10, false);
    }, { depth: 1 });
    const life = (t * 0.25) % 1;
    g.shape(tone(main), (m) => run(m, 24, 41, 10, 2, 0.3 + 0.7 * ease(life / 0.8) * (1 - ease((life - 0.8) / 0.2))), { depth: 1 });
    if (!act.hatted) {
      const tilt = -0.22 + sin(t * 1.5) * 0.06;
      const lid = Array.from({ length: 24 }, (_, i): Point => {
        const a = (i / 24) * 2 * PI;
        const [x, y] = [cos(a) * 15, sin(a) * 3.5];
        return [41 + x * cos(tilt) - y * sin(tilt), top - 1 + x * sin(tilt) + y * cos(tilt)];
      });
      g.shape(tone(metal), (m) => m.poly(lid), { depth: 1 });
      g.shape(tone(metal), (m) => {
        m.oval(48, top - 6, 3, 2.5);
        m.oval(48, top - 6, 1.5, 1, false);
      }, { depth: 1, lit: 0 });
    }
    return { x: 36.5, y: top - 1, w: 12, ears: 18, eyes: [25, 42, top + 13] };
  },
};

/** A snack machine something has climbed inside. */
const vending: Goo = {
  skins: [["#ff4d6d", "#5cff8d", "#ffd400"], ["#ffc81f", "#5cff8d", "#ff4d6d"]],
  draw(g, act, [main, ooze, accent]) {
    const { t, k } = act;
    const top = 4;
    g.shape(tone(main), (m) => {
      m.rect(8, top, 56, 59);
      m.rect(10, top + 59, 6, 3);
      m.rect(56, top + 59, 6, 3);
    }, { depth: 5, lit: 2 });
    // Its face is the sign on top
    const screen = g.shape(["#3a2f6a", "#140f2a", "#140f2a"], (m) => m.rect(13, top + 4, 46, 14), { depth: 1 });
    const closed = act.shut || blinking(t);
    for (const x of [25, 44]) g.inside(screen, ooze, (m) => (closed ? m.rect(x - 1, top + 11, 5, 1) : m.rect(x, top + 6, 3, 6)));
    if (!closed) for (const x of [25, 44]) g.inside(screen, "#eafff0", (m) => m.rect(x, top + 6, 1, 1));
    g.inside(screen, ooze, (m) => (k > 0.05 ? m.rect(33, top + 13, 7, 1 + round(k * 3)) : m.rect(31, top + 14, 11, 1)));
    // Snacks behind the glass
    const glass = g.shape(["#3d3478", "#241c4a", "#1a1438"], (m) => m.rect(12, top + 21, 34, 32), { depth: 1 });
    const snacks = ["#ffd400", "#ff5fa2", "#4fd8ff", "#ff9a3d", "#5dff9a", "#9a6bff", "#f4f1ff"];
    for (let row = 0; row < 4; row++) {
      const y = top + 22 + row * 8;
      for (let col = 0; col < 4; col++) {
        const x = 14 + col * 8;
        const color = snacks[(row * 5 + col * 3) % snacks.length];
        if (row === 2 && col === 1) g.shape(tone("#f4f1ff"), (m) => m.poly(PIECES.pawn(x + 3, y + 3, 0).map(([px, py]): Point => [px, py * 0.7 + (y + 3) * 0.3])), { depth: 1 });
        else g.shape(tone(color), (m) => m.rect(x, y + 1, 6, 5), { depth: 1 });
      }
      g.inside(glass, "#8087c8", (m) => m.rect(12, y + 7, 34, 1));
    }
    g.inside(glass, "#4a4290", (m) => m.poly([[13, top + 34], [13, top + 30], [22, top + 22], [26, top + 22]]));
    g.inside(glass, "#6a62b0", (m) => m.rect(13, top + 22, 1, 6));
    // Buttons and the coin slot
    g.shape(tone("#c3cad9"), (m) => m.rect(49, top + 21, 11, 32), { depth: 1 });
    for (let i = 0; i < 6; i++) g.dot((floor(t * 4) + i) % 6 ? "#5a6080" : accent, 51 + (i % 2) * 4, top + 31 + (i >> 1) * 4, 3, 2);
    g.dot("#140f2a", 53, top + 24, 3, 4);
    g.dot(accent, 51, top + 46, 7, 2);
    // Something is coming out of the tray
    g.shape(["#3a2f6a", "#140f2a", "#140f2a"], (m) => m.rect(13, top + 55, 33, 5), { depth: 1, lit: 0 });
    const lives = [0, 0.55].map((offset) => (t * 0.2 + offset) % 1);
    g.shape(tone(ooze), (m) => {
      m.oval(26, 64.5, 16 + sin(t), 2);
      m.oval(27, top + 57, 9, 2.5);
      for (const [i, x] of [21, 33].entries()) run(m, x, top + 57, 3 + i * 2, 2.2, 0.3 + 0.7 * ease(lives[i] / 0.8) * (1 - ease((lives[i] - 0.8) / 0.2)));
    }, { depth: 2, lit: 2 });
    // Worked up, it rattles
    if (k > 0.05) g.shear((y) => (y < 60 ? round(sin(t * 20 + y * 0.1) * k * 2) : 0));
    return { x: 36, y: top, w: 22, ears: 28, eyes: [26, 45, top + 12] };
  },
};

/** From the ship: a dome on six arms, like the octopus's cousin. */
const alien = (skins: string[][], band = false): Goo => ({
  skins,
  draw(g, act, [main, light, spot]) {
    const { t, k } = act;
    const s = sin(t * 2.4) * (1 + k * 2);
    const cy = 27 + s;
    for (const i of [-3, 3, -2, 2, -1, 1]) {
      const d = i > 0 ? 1 : -1;
      const reach = 6 + abs(i) * 8;
      const wave = (at: number) => sin(t * (1.8 + abs(i) * 0.25) + i * 1.7 - at) * (1 + at * 1.4);
      g.shape(tone(main), (m) => m.limb([
        [36.5 + i * 3, cy + 12],
        [36.5 + d * reach * 0.45, 57 + wave(0) * 0.4],
        [36.5 + d * reach * 0.85, 62],
        [36.5 + d * (reach + 3) + wave(1), 57 - abs(i) + wave(2) * 0.6],
        [36.5 + d * (reach + 1) + wave(2), 52 - abs(i) * 1.5 + wave(2)],
      ], 5.2, 1.5), { depth: 2 });
    }
    const dome = g.shape(tone(main), (m) => {
      m.oval(36.5, cy, 18 - s * 0.4, 18 + s * 0.4);
      m.oval(36.5, cy + 13, 14, 6);
    }, { depth: 5, lit: 2 });
    for (const [x, y, r] of [[23, -6, 2.2], [49, -2, 3], [45, -11, 1.6], [27, 9, 1.6]]) g.inside(dome, spot, (m) => m.oval(x, cy + y, r, r));
    g.inside(dome, light, (m) => {
      m.rect(27, cy - 14, 6, 2);
      m.rect(23, cy - 11, 2, 5);
    });
    if (band) {
      g.inside(dome, "#1fa08c", (m) => m.rect(18, cy - 5, 38, 4));
      g.inside(dome, "#4fd0b8", (m) => m.rect(18, cy - 5, 38, 1));
      g.shape(tone("#1fa08c"), (m) => m.limb([[55, cy - 3], [60, cy - 1 + sin(t * 4)], [64, cy + 2 + sin(t * 4 + 1)]], 1.4), { depth: 1 });
    }
    face(g, act, cy + 2, { xs: [28, 42] });
    if (!act.hatted) for (const d of [-1, 1]) {
      const tip: Point = [36.5 + d * 10 + sin(t * 2 + d) * 2, cy - 27];
      g.shape(tone(spot), (m) => m.limb([[36.5 + d * 5, cy - 15], [36.5 + d * 8, cy - 21], tip], 1), { depth: 1 });
      g.shape(tone(light), (m) => m.oval(tip[0], tip[1], 2.5, 2.5), { depth: 1 });
    }
    return { x: 36.5, y: cy - 17, w: 11, ears: 17, eyes: [28, 42, cy + 8] };
  },
});
const zorp = alien([["#5cff8d", "#d9ffe6", "#27b85a"]]);
const trooper = alien([["#39c7d9", "#d8fbff", "#17696e"]], true);
const zug = alien([["#a34dff", "#ecdcff", "#6a1fb0"]]);

/** All of them at once, watching. */
const hive: Goo = {
  skins: [["#9a6bff", "#e4d8ff", "#4a2a9a"]],
  draw(g, act, [main, light, deep]) {
    const { t, k } = act;
    const s = sin(t * 2) * (1 + k * 2);
    const body = g.shape(tone(main), (m) => {
      m.goop([[36, 40 + s, 20], [19, 50, 14], [54, 50, 14], [27, 27 + s, 12], [47, 29 + s, 12], [37, 17 + s, 10]]);
      m.oval(36, 61, 33, 4);
    }, { depth: 5, lit: 2 });
    g.inside(body, deep, (m) => {
      m.limb([[10, 60], [18, 50], [27, 47], [33, 40]], 0.6);
      m.limb([[64, 59], [56, 49], [47, 46]], 0.6);
    });
    g.inside(body, light, (m) => {
      m.rect(31, 11 + s, 5, 2);
      m.rect(28, 14 + s, 2, 3);
    });
    const eyes = [[37, 20, 1.1], [26, 31, 1], [47, 33, 1], [17, 47, 0.8], [56, 46, 0.8], [36, 43, 1.4], [26, 55, 0.7], [46, 56, 0.7]];
    for (const [i, [x, y, size]] of eyes.entries()) {
      const at = y + (y < 40 ? s : 0);
      const shut = act.shut || (t * 0.8 + i * 0.37) % 2.6 < 0.12;
      const look = round(sin(t * 0.7 + i) * size);
      g.shape(["#ffffff", "#f4f1ff", "#c9c3e6"], (m) => m.oval(x, at, 4.5 * size, (shut ? 1 : 4) * size), { depth: 1 });
      if (!shut) g.dot(INK, x - 1 + look, at - 2 * size, 2 + round(size), round(5 * size));
    }
    return { x: 37, y: 7 + s, w: 10, ears: 20, eyes: [26, 47, 37] };
  },
};

/** Gerald. Neigh. */
const gerald: Goo = {
  skins: [["#a8713a", "#4a2c10", "#e0b486"]],
  draw(g, act, [coat, mane, muzzle]) {
    const { t, k } = act;
    const s = sin(t * 2.6) * (1 + k * 2);
    g.shape(tone(coat), (m) => m.oval(36.5, 59, 27 + s * 0.5, 6), { depth: 3 });
    for (const d of [-1, 1]) g.shape(tone(coat), (m) => m.poly([[36.5 + d * 6, 12 + s], [36.5 + d * 15, -1 + s + sin(t * 3 + d) * 1.5], [36.5 + d * 15, 13 + s]]), { depth: 2 });
    const head = g.shape(tone(coat), (m) => m.rows([[5 + s, 30, 43], [12 + s, 21, 52], [26 + s, 20, 53], [40 + s, 25, 48], [50 + s, 24, 49], [58, 20, 53]]), { depth: 5, lit: 2 });
    g.inside(head, tone(coat)[0], (m) => m.rect(24, 14 + s, 2, 8));
    g.shape(tone(muzzle), (m) => m.oval(36.5, 47 + s, 13, 8.5), { depth: 3 });
    for (const x of [30, 41]) g.dot(INK, x, 47 + s, 2, 3);
    g.dot(INK, 33, 53 + s, 7, 1);
    g.shape(tone(mane), (m) => {
      m.limb([[36.5, 3 + s], [33, 10 + s], [36, 17 + s]], 4, 1.5);
      m.limb([[41, 4 + s], [43, 10 + s]], 2.5, 1);
    }, { depth: 2 });
    face(g, act, 22 + s, { xs: [25, 46], mouth: false });
    return { x: 36.5, y: 4 + s, w: 10, ears: 16, eyes: [25, 46, 28 + s] };
  },
};

const GOOS: Record<string, Goo> = { goo, splat, leftovers, snow, glitch, storm, drip, ice, acid, gum, lava, drool, honey, magma, slick, spawn, moat, om,
  auntie, dj, cop, kevin, rex, dealer, tincan, vending, zorp, trooper, zug, hive, gerald };

/** The wardrobe, cut to fit any head. */
const HATS: Record<string, (g: Pen, head: Head, t: number) => void> = {
  /** Auntie Fork's, with a fork in it. */
  bun(g, { x, y, w }) {
    g.shape(tone("#c3cad9"), (m) => m.limb([[x + 2, y - 4], [x + 11, y - 17]], 1), { depth: 1 });
    g.shape(tone("#c3cad9"), (m) => {
      for (const i of [-2, 0, 2]) m.rect(x + 10 + i, y - 23 + i * 0.6, 1, 6);
      m.rect(x + 7, y - 18, 7, 2);
    }, { depth: 1 });
    g.shape(tone("#e8e2f4"), (m) => {
      m.oval(x, y - 4, 8, 7);
      m.oval(x, y + 2, w + 1, 4);
    }, { depth: 2 });
    g.dot("#c98bff", x - 7, y - 3, 14, 2);
  },
  /** Kevin's. Says HOA on it. */
  cap(g, { x, y, w }) {
    const crown = g.shape(tone("#3fa34d"), (m) => {
      m.oval(x, y + 1, w + 2, 8);
      m.rect(x - w - 4, y + 2, w * 2 + 9, 9, false);
    });
    g.inside(crown, "#f4f1ff", (m) => m.rect(x - 4, y - 3, 8, 2));
    g.shape(tone("#3fa34d"), (m) => m.rect(x + 3, y - 1, w + 9, 3), { depth: 1 });
    g.dot("#f4f1ff", x - 1, y - 7, 3, 1);
  },
  /** For a tin can with company. */
  eyestalks(g, { x, y }, t) {
    for (const d of [-1, 1]) {
      const tip: Point = [x + d * 9 + sin(t * 2.5 + d) * 2, y - 13];
      g.shape(tone("#5cff8d"), (m) => m.limb([[x + d * 4, y + 3], [x + d * 6, y - 5], tip], 1.4), { depth: 1 });
      g.shape(["#ffffff", "#f4f1ff", "#c9c3e6"], (m) => m.oval(tip[0], tip[1], 4, 4), { depth: 1 });
      g.dot(INK, tip[0] - 1 + d, tip[1] - 2, 2, 4);
    }
  },
  party(g, { x, y }, t) {
    const cone = g.shape(tone("#ff5fa2"), (m) => m.poly([[x - 8, y + 2], [x + 9, y + 2], [x + 1, y - 17]]));
    for (const i of [0, 7, 14]) g.inside(cone, "#ffd400", (m) => m.poly([[x - 12, y - 1 - i], [x + 12, y - 5 - i], [x + 12, y - 3 - i], [x - 12, y + 1 - i]]));
    g.shape(tone("#57e0ff"), (m) => m.oval(x + 1, y - 17 + (sin(t * 9) > 0 ? 1 : 0), 2.5, 2.5), { depth: 1 });
  },
  headphones(g, { x, y, ears }) {
    g.shape(tone("#3b3f66"), (m) => {
      m.oval(x, y + 10, ears + 1, 15);
      m.oval(x, y + 12, ears - 2, 14, false);
      m.rect(x - ears - 4, y + 10, ears * 2 + 9, 20, false);
    }, { depth: 1 });
    for (const d of [-1, 1]) g.shape(tone("#ff4d6d"), (m) => m.oval(x + d * ears, y + 12, 3.5, 5.5), { depth: 2 });
  },
  chef(g, { x, y, w }) {
    g.shape(tone("#f4f1ff"), (m) => {
      for (const [dx, dy, r] of [[-0.75, -10, 6], [0.75, -10, 6], [0, -14, 7]]) m.oval(x + dx * w, y + dy, r, r);
      m.rect(x - w * 0.8, y - 10, w * 1.6 + 1, 9);
    }, { lit: 2 });
    g.shape(tone("#f4f1ff"), (m) => m.rect(x - w * 0.85, y - 4, w * 1.7 + 1, 6), { depth: 2 });
  },
  cowboy(g, { x, y, w }) {
    g.shape(tone("#a5662f"), (m) => {
      m.rect(x - w * 0.8, y - 9, w * 1.6 + 1, 10);
      for (const d of [-1, 1]) m.oval(x + d * w * 0.4, y - 9, w * 0.45, 3);
    });
    g.shape(tone("#a5662f"), (m) => m.limb([[x - w - 7, y - 3], [x - w, y + 1], [x, y + 2], [x + w, y + 1], [x + w + 7, y - 3]], 1.7), { depth: 1 });
    g.dot("#e3173a", x - w * 0.8, y - 3, round(w * 1.6 + 1), 2);
  },
  flatcap(g, { x, y, w }, t) {
    const crown = g.shape(tone("#5e5548"), (m) => {
      m.oval(x + 1, y - 3, w + 4, 6);
      m.rect(x - w - 3, y - 3, w * 2 + 8, 5);
    }, { lit: 2 });
    // Tweed
    g.inside(crown, "#4c443a", (m) => {
      for (let i = -w - 4; i < w + 8; i += 3) m.rect(x + i, y - 8 + (i & 1) * 2, 1, 1);
      for (let i = -w - 2; i < w + 6; i += 4) m.rect(x + i, y - 3, 2, 1);
    });
    g.dot("#3f382f", x, y - 9, 3, 1);
    g.shape(tone("#3f382f"), (m) => m.oval(x + 2, y + 2, w + 3, 2), { depth: 1 });
    // Something sharp sewn into the peak
    if ((t * 0.5) % 2 < 0.25) g.dot("#f4f8ff", x + w - 2, y + 2, 3, 1);
  },
  pirate(g, { x, y, w }) {
    g.shape(tone("#2c2c52"), (m) => m.poly([[x - w - 9, y + 3], [x - w - 4, y - 6], [x - 6, y - 14], [x + 7, y - 14], [x + w + 5, y - 6], [x + w + 10, y + 3]]), { lit: 2 });
    g.shape(tone("#ffd400"), (m) => m.limb([[x - w - 7, y + 2], [x, y + 1], [x + w + 7, y + 2]], 0.8), { depth: 1, line: false });
    g.dot("#ffffff", x - 3, y - 10, 7, 4);
    g.dot("#ffffff", x - 2, y - 6, 5, 2);
    for (const dx of [-2, 1]) g.dot(INK, x + dx, y - 9, 2, 2);
  },
  wizard(g, { x, y, w }, t) {
    const flop = sin(t * 2) * 2;
    g.shape(tone("#5a37d6"), (m) => {
      m.limb([[x, y], [x + 1, y - 7], [x + 4 + flop * 0.4, y - 14], [x + 10 + flop, y - 16]], w * 0.72, 1.5);
      m.rect(x - 30, y + 1, 60, 30, false);
    });
    g.shape(tone("#5a37d6"), (m) => m.oval(x, y + 1, w + 6, 3), { depth: 2 });
    g.shape(tone("#ffd400"), (m) => m.rect(x - w * 0.75, y - 4, w * 1.5 + 1, 3), { depth: 1 });
    for (const [dx, dy] of [[-3, -9], [3, -12]]) {
      g.dot("#ffe98a", x + dx, y + dy, 3);
      g.dot("#ffe98a", x + dx + 1, y + dy - 1, 1, 3);
    }
  },
  viking(g, { x, y, w }) {
    for (const d of [-1, 1]) g.shape(tone("#fff0cf"), (m) => m.limb([[x + d * w, y - 2], [x + d * (w + 7), y - 5], [x + d * (w + 8), y - 15]], 3.4, 0.8), { depth: 1 });
    g.shape(tone("#a9b2cc"), (m) => {
      m.oval(x, y, w + 1, 11);
      m.rect(x - 30, y + 2, 60, 20, false);
    }, { depth: 4, lit: 2 });
    g.shape(tone("#d9a03f"), (m) => {
      m.rect(x - w - 1, y - 1, w * 2 + 3, 3);
      m.rect(x - 1, y - 11, 3, 10);
    }, { depth: 1 });
  },
  duck(g, { x, y }, t) {
    const bob = round(sin(t * 4));
    g.shape(tone("#ffd21f"), (m) => {
      m.oval(x - 1, y - 3, 9, 5);
      m.poly([[x - 7, y - 4], [x - 13, y - 9], [x - 5, y - 1]]);
    });
    g.shape(tone("#ffd21f"), (m) => m.oval(x + 4, y - 12 + bob, 6, 6));
    g.shape(tone("#ff8a1f"), (m) => m.oval(x + 11, y - 11 + bob, 3, 1.6), { depth: 1 });
    g.dot(INK, x + 5, y - 14 + bob, 2, 3);
  },
  clown(g, { x, y, w, ears, eyes: [left, right, eyeY] }) {
    for (const d of [-1, 1]) for (const [dx, dy, r] of [[0, 8, 5], [1, 1, 6], [-3, -4, 5]]) g.shape(tone("#ff6a2b"), (m) => m.oval(x + d * (ears - 3 + dx), y + dy, r, r), { depth: 2 });
    g.shape(tone("#3fc06b"), (m) => {
      m.rect(x - 5, y - 8, 11, 8);
      m.rect(x - w * 0.8, y - 1, w * 1.6 + 1, 2);
    }, { depth: 2 });
    g.shape(tone("#ff2d4a"), (m) => m.oval((left + right) / 2, eyeY + 1, 3.4, 3.4), { depth: 2 });
  },
  jester(g, { x, y, w }, t) {
    for (const [d, color] of [[-1, "#ffd400"], [1, "#2bd98f"], [0, "#b04dff"]] as const) {
      const tip: Point = d ? [x + d * (w + 8), y - 5 + sin(t * 5 + d) * 1.5] : [x + sin(t * 4) * 2, y - 19];
      g.shape(tone(color), (m) => m.limb([[x + d * w * 0.5, y - 1], [x + d * w * 0.9, y - 12], tip], 5.5, 1.6), { depth: 2 });
      g.shape(tone("#fff0a8"), (m) => m.oval(tip[0], tip[1] + 2, 2.2, 2.2), { depth: 1 });
    }
    g.shape(tone("#8f2bd9"), (m) => m.rect(x - w, y - 2, w * 2 + 1, 4), { depth: 1 });
  },
  flames(g, { x, y, w }, t) {
    for (const [scale, color] of [[1, "#ff5a1f"], [0.65, "#ff9a2d"], [0.35, "#ffe14d"]] as const) {
      g.shape([color, color, color], (m) => {
        for (let dx = -w; dx <= w; dx++) {
          const edge = 1 - (dx / (w + 1)) ** 2;
          m.rect(x + dx, y + 3 - scale * (18 * edge ** 0.8 + (6 * sin(dx * 0.9 + t * 9) + 4 * sin(dx * 1.7 - t * 13)) * edge), 1, 30);
        }
        m.rect(x - 30, y + 3, 60, 60, false);
      }, { lit: 0, line: scale === 1 });
    }
  },
  tinfoil(g, { x, y, w }, t) {
    const foil = g.shape(tone("#b9c2d8"), (m) => m.poly([[x - w - 2, y + 3], [x - w * 0.5, y - 8], [x + 2, y - 17], [x + w * 0.6, y - 7], [x + w + 3, y + 3]]), { depth: 4, lit: 2 });
    for (let i = 0; i < 7; i++) g.inside(foil, (i + round(t * 4)) % 4 ? "#8f99b5" : "#ffffff", (m) => m.limb([[x - 10 + i * 3, y + 2 - ((i * 5) % 9)], [x - 6 + i * 2, y - 4 - ((i * 7) % 8)]], 0.4));
  },
  siren(g, { x, y }, t) {
    const red = sin(t * 8) > 0;
    const glow = red ? "#ff2d4a" : "#3f8dff";
    g.shape(tone(glow), (m) => {
      m.oval(x, y - 4, 8, 10);
      m.rect(x - 12, y - 2, 25, 12, false);
    }, { depth: 2, lit: 2 });
    g.shape(tone("#3b3f66"), (m) => m.rect(x - 10, y - 2, 21, 4), { depth: 1 });
    for (const [dx, dy] of red ? [[-14, -9], [-9, -17]] : [[12, -9], [8, -17]]) g.dot(glow, x + dx, y + dy, 3, 2);
  },
  ufo(g, { x, y }, t) {
    const hover = y - 13 + round(sin(t * 3) * 1.5);
    if (sin(t * 5) > -0.3) for (let dy = 3; dy < y - hover; dy += 2) g.dot("#d8ffb0", x - 2 - dy / 3, hover + dy, round(5 + (dy * 2) / 3));
    g.shape(tone("#9ff0ff"), (m) => m.oval(x, hover - 4, 6, 6));
    g.shape(tone("#a9b2cc"), (m) => m.oval(x, hover, 14, 3.6), { depth: 2 });
    for (let i = 0; i < 4; i++) g.dot((i + round(t * 6)) % 2 ? "#ffd400" : "#5cff8d", x - 9 + i * 5, hover, 2, 2);
  },
  cube(g, { x, y }, t) {
    const at = y - 12 + round(sin(t * 2.5) * 1.5);
    const turn = cos(t * 1.4) * 4;
    const faces: [string, Point[]][] = [
      ["#c9ffda", [[x - 8, at - 3], [x + turn, at - 8], [x + 8, at - 3], [x + turn, at + 1]]],
      ["#5cff8d", [[x - 8, at - 3], [x + turn, at + 1], [x + turn, at + 10], [x - 8, at + 5]]],
      ["#27b85a", [[x + turn, at + 1], [x + 8, at - 3], [x + 8, at + 5], [x + turn, at + 10]]],
    ];
    for (const [color, face] of faces) g.shape([color, color, color], (m) => m.poly(face), { lit: 0 });
  },
  zugcrown(g, { x, y, w }) {
    g.shape(tone("#a34dff"), (m) => {
      m.rect(x - w, y - 3, w * 2 + 1, 5);
      for (const i of [-1, -0.5, 0, 0.5, 1]) m.poly([[x + i * w - 4, y - 2], [x + i * (w + 3), y - (i % 1 ? 9 : 15)], [x + i * w + 4, y - 2]]);
    }, { depth: 2 });
    for (const i of [-0.6, 0, 0.6]) g.dot("#5cff8d", x + i * w - 1, y - 2, 3, 2);
  },
  dealer(g, { x, y, w }) {
    g.shape(tone("#2fd98f"), (m) => {
      m.oval(x, y + 3, w + 7, 5);
      m.rect(x - 40, y - 3, 80, 5, false);
    }, { depth: 2 });
    g.shape(tone("#2c2c52"), (m) => m.rect(x - w, y - 2, w * 2 + 1, 5), { depth: 1 });
  },
  horse(g, { x, y }, t) {
    const nod = sin(t * 3);
    const coat = tone("#a8713a");
    g.shape(tone("#4a2c10"), (m) => m.limb([[x - 2, y - 17 + nod], [x - 8, y - 11], [x - 8, y]], 3), { depth: 1 });
    g.shape(coat, (m) => m.poly([[x - 3, y - 19 + nod], [x - 1, y - 23 + nod], [x + 2, y - 18 + nod]]), { depth: 1 });
    g.shape(coat, (m) => {
      m.limb([[x - 3, y], [x - 2, y - 8], [x, y - 14 + nod]], 5, 4.5);
      m.limb([[x, y - 14 + nod], [x + 6, y - 12 + nod], [x + 11, y - 9 + nod]], 4.8, 3.4);
    });
    g.dot(INK, x + 2, y - 17 + nod, 2, 3);
    g.dot(INK, x + 12, y - 10 + nod);
  },
  jackpot(g, { x, y }, t) {
    const wide = max(1, abs(cos(t * 3)) * 8);
    const coin = g.shape(tone("#ffc81f"), (m) => m.oval(x, y - 10, wide, 8), { depth: 2 });
    if (wide > 4) g.inside(coin, "#a86a00", (m) => m.rect(x - wide * 0.15, y - 14, max(1, wide * 0.3), 9));
  },
};

const STEEL = "#c9d3e6";
const WOOD = "#9a5a2c";
const GOLD = "#ffc928";
/** Held in the right hand, or worn on the left arm for the shield. They bob with the goo. */
/** How each weapon is drawn, held beside the goo. */
export const WEAPON_DRAWINGS: Record<string, (g: Pen, t: number) => void> = {
  shield(g, t) {
    const y = 38 + round(sin(t * 2));
    const face = g.shape(tone("#2f62ff"), (m) => m.poly([[-3, y], [14, y], [14, y + 12], [5.5, y + 21], [-3, y + 12]]), { depth: 2 });
    g.inside(face, GOLD, (m) => {
      m.rect(4, y + 2, 3, 15);
      m.rect(-1, y + 7, 13, 3);
    });
  },
  sword(g, t) {
    const y = round(sin(t * 2));
    g.shape(tone(STEEL), (m) => m.poly([[68, 48 + y], [68, 14 + y], [70, 10 + y], [72, 14 + y], [72, 48 + y]]), { depth: 1, lit: 2 });
    g.shape(tone(GOLD), (m) => m.rect(63, 48 + y, 14, 3), { depth: 1 });
    g.shape(tone(WOOD), (m) => m.rect(69, 51 + y, 2, 8), { depth: 1 });
    g.shape(tone(GOLD), (m) => m.oval(70, 60 + y, 2, 2), { depth: 1 });
  },
  axe(g, t) {
    const y = round(sin(t * 2));
    g.shape(tone(WOOD), (m) => m.limb([[68, 64 + y], [69, 16 + y]], 1.3), { depth: 1 });
    g.shape(tone(STEEL), (m) => m.poly([[69, 18 + y], [76, 12 + y], [79, 24 + y], [76, 36 + y], [69, 30 + y]]), { depth: 2, lit: 2 });
    g.shape(tone(STEEL), (m) => m.poly([[69, 20 + y], [63, 17 + y], [63, 29 + y], [69, 27 + y]]), { depth: 1 });
  },
  hammer(g, t) {
    const y = round(sin(t * 2));
    g.shape(tone(WOOD), (m) => m.limb([[69, 64 + y], [69, 24 + y]], 1.3), { depth: 1 });
    const head = g.shape(tone("#8a93a8"), (m) => m.rect(60, 12 + y, 19, 12), { depth: 2, lit: 2 });
    g.inside(head, GOLD, (m) => m.rect(60, 17 + y, 19, 2));
  },
  trident(g, t) {
    const y = round(sin(t * 2));
    g.shape(tone(GOLD), (m) => {
      m.limb([[70, 64 + y], [70, 18 + y]], 1.2);
      m.rect(63, 16 + y, 15, 3);
      for (const [x, top] of [[63, 7], [69, 3], [76, 7]]) m.rect(x, top + y, 2, 12 - (top - 3));
    }, { depth: 1, lit: 2 });
  },
  bow(g, t) {
    const y = round(sin(t * 2));
    g.shape(["#ffffff", "#f4f1ff", "#c9c3e6"], (m) => m.rect(70, 13 + y, 1, 50), { depth: 0, line: false });
    g.shape(tone(WOOD), (m) => m.limb([[70, 12 + y], [75, 22 + y], [77, 38 + y], [75, 54 + y], [70, 63 + y]], 1.5), { depth: 1 });
    g.shape(tone(GOLD), (m) => m.rect(75, 36 + y, 3, 5), { depth: 1 });
  },
  mace(g, t) {
    const y = round(sin(t * 2));
    g.shape(tone(WOOD), (m) => m.limb([[69, 64 + y], [69, 30 + y]], 1.3), { depth: 1 });
    g.shape(tone("#8a93a8"), (m) => {
      m.oval(69, 22 + y, 7, 7);
      for (const [dx, dy] of [[0, -9], [9, 0], [-9, 0], [6, -6], [-6, -6], [6, 6], [-6, 6]]) m.rect(68 + dx, 21 + dy + y, 2, 2);
    }, { depth: 2, lit: 2 });
  },
  scythe(g, t) {
    const y = round(sin(t * 2));
    g.shape(tone("#5b4a3a"), (m) => m.limb([[71, 64 + y], [69, 8 + y]], 1.2), { depth: 1 });
    g.shape(tone(STEEL), (m) => m.poly([[69, 8 + y], [56, 9 + y], [46, 14 + y], [40, 21 + y], [50, 16 + y], [60, 13 + y], [69, 13 + y]]), { depth: 2, lit: 2 });
  },
  "short-sword"(g, t) {
    const y = round(sin(t * 2));
    g.shape(tone(STEEL), (m) => m.poly([[68, 50 + y], [68, 30 + y], [70, 26 + y], [72, 30 + y], [72, 50 + y]]), { depth: 1, lit: 2 });
    g.shape(tone(WOOD), (m) => m.rect(64, 50 + y, 12, 3), { depth: 1 });
    g.shape(tone(WOOD), (m) => m.rect(69, 53 + y, 2, 7), { depth: 1 });
  },
  spear(g, t) {
    const y = round(sin(t * 2));
    g.shape(tone(WOOD), (m) => m.limb([[70, 64 + y], [70, 14 + y]], 1.2), { depth: 1 });
    g.shape(tone(STEEL), (m) => m.poly([[67, 16 + y], [70, 4 + y], [73, 16 + y], [70, 19 + y]]), { depth: 2, lit: 2 });
    g.shape(tone("#d23c3c"), (m) => m.rect(68, 19 + y, 5, 3), { depth: 1 });
  },
  staff(g, t) {
    const y = round(sin(t * 2));
    g.shape(tone(WOOD), (m) => m.limb([[70, 64 + y], [70, 16 + y], [67, 11 + y]], 1.3), { depth: 1 });
    g.shape(tone(HUES[floor(t * 2) % HUES.length]), (m) => m.oval(70, 9 + y, 4, 4), { depth: 2, lit: 2 });
    if (sin(t * 5) > 0.3) g.dot("#ffffff", 75, 4 + y);
  },
};

/** What a player's goo is mostly made of, so what it splatters. Bots have no goo: they're the octopus. */
export function gooColor({ bot, goo: id }: Pick<Look, "bot" | "goo">): string {
  const kind = id ? GOOS[id] : undefined;
  return kind ? kind.skins[bot % kind.skins.length][0] : OCTOPUS_SKIN;
}

/** How many colourways a goo comes in. A player's `bot` number picks one of them. */
export function skinCount(id: string | null | undefined): number {
  return (GOOS[id ?? ""] ?? goo).skins.length;
}

/** Draws one frame: all of it at `FRAME` pixels square, or a close-up of the head for anything smaller. */
export function drawGoo(ctx: CanvasRenderingContext2D, look: Look, tick: number, mood: Mood, size: number) {
  const { bot, hat, dance, streak = 0 } = look;
  const { skins, draw } = GOOS[look.goo ?? ""] ?? goo;
  const dancing = mood === "dance";
  // Everyone starts at a different point, but never mid-blink, for the ones that stand still.
  const t = 2.4 + (bot % 20) / 10 + tick * { float: 0.09, dance: 0.19, panic: 0.2, laugh: 0.16, cry: 0.05, sleep: 0.04 }[mood];
  const k = { float: 0, dance: 0, panic: 0.6 + 0.3 * sin(tick), laugh: 0.3 + 0.25 * sin(tick * 1.4), cry: 0, sleep: 0 }[mood];
  const [main, ...others] = skins[bot % skins.length];
  const g = new Pen();
  const piece = (look.piece && look.piece in PIECES ? look.piece : "pawn") as Piece;
  const head = draw(g, { t, k, shut: mood === "sleep" || mood === "laugh", hatted: Boolean(hat), piece }, [dancing && dance === "disco" ? HUES[(tick >> 1) % HUES.length] : main, ...others]);
  if (hat) HATS[hat]?.(g, head, t);
  if (look.weapon) WEAPON_DRAWINGS[look.weapon]?.(g, t);

  const { eyes: [left, right, eyeY] } = head;
  if (mood === "cry") for (const [x, d] of [[left, -1], [right, 1]]) for (let i = 0; i < 3; i++) {
    const fall = (tick + i * 5) % 15;
    g.shape(tone("#6fd3ff"), (m) => m.oval(x + d * fall * 0.5, eyeY + fall * 1.6, 1.5, 2), { depth: 1, line: false });
  }
  if (mood === "sleep") {
    const rise = (tick >> 1) % 12;
    const [x, y] = [head.x + head.w + 4 + rise / 2, head.y + 2 - rise];
    for (const [dx, dy, w] of [[0, 0, 5], [3, 1, 1], [2, 2, 1], [1, 3, 1], [0, 4, 5]]) g.dot("#ffffff", x + dx, y + dy, w);
  }

  // Dances move the finished drawing about. Steps are measured on the robots' smaller grid.
  let pixels = g.pixels;
  const pose = dancing ? DANCE_POSES[dance ?? ""] : undefined;
  if (pose || mood !== "float") {
    const step = dancing && !pose ? [-3, 0, 3, 0][(tick >> 1) % 4] : mood === "panic" ? (tick % 2) * 3 - 1 : 0;
    const hop = (dancing && !pose) || mood === "laugh" ? (tick >> 1) % 2 * 3 : 0;
    const ground = ABOVE + 65;
    pixels = new Uint32Array(FRAME * FRAME);
    for (let at = 0; at < pixels.length; at++) {
      if (!g.pixels[at]) continue;
      let x = at % FRAME;
      let y = floor(at / FRAME);
      if (pose) {
        const [px, py] = pose((x - FRAME / 2) / 3, (y - ground) / 3 + 22, tick);
        x = round(px * 3 + FRAME / 2);
        y = round((py - 22) * 3 + ground);
      } else {
        x += step;
        y -= hop;
      }
      if (x >= 0 && y >= 0 && x < FRAME && y < FRAME) pixels[y * FRAME + x] = g.pixels[at];
    }
    // A stretch leaves gaps one pixel wide.
    if (pose) for (let at = 1; at < pixels.length - 1; at++) if (!pixels[at] && pixels[at - 1] && pixels[at + 1]) pixels[at] = pixels[at - 1];
  }

  const near = size < FRAME;
  const n = near ? round(size) : FRAME;
  const fromX = near ? round(6 + head.x - n / 2) : 0;
  const fromY = near ? round(ABOVE + head.y - n * (hat ? 0.36 : 0.2)) : 0;
  if (ctx.canvas.width !== n) ctx.canvas.width = ctx.canvas.height = n;
  const image = ctx.createImageData(n, n);
  const out = new Uint32Array(image.data.buffer);

  const fire = streakColor(streak);
  if (fire) {
    // Flames lick up behind it, taller with every win.
    const [outer, inner] = fire.map(pack);
    const block = max(2, round(n / 28));
    for (let x = 0; x < n; x++) {
      const spot = (floor(x / block) * block * 24) / n;
      const edge = 1 - abs(spot - 12) / 13;
      const lick = ((min(17, 7 + streak) * edge * (0.75 + 0.35 * sin(spot * 1.9 + tick * 0.9) * cos(spot * 0.7 - tick * 0.5)) + 3) * n) / 24;
      for (let y = max(0, round((n - lick) / block) * block); y < n; y++) out[y * n + x] = n - y < lick * 0.55 ? inner : outer;
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const [fx, fy] = [x + fromX, y + fromY];
    const color = fx >= 0 && fy >= 0 && fx < FRAME && fy < FRAME ? pixels[fy * FRAME + fx] : 0;
    if (color) out[y * n + x] = color;
  }
  ctx.putImageData(image, 0, 0);
}
