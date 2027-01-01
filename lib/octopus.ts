/** The mascot, traced in pixels from a painting: teal headband, flat stare, three arms out each side. */
export const OCTOPUS_WIDTH = 154;
export const OCTOPUS_HEIGHT = 60;

const INK = "#1a0714";
const SKIN = "#e58aa4";
const LIGHT = "#f7b3c4";
const SHADE = "#c4668a";
const BAND = "#1fa08c";
const BAND_LIGHT = "#4fd0b8";
const BAND_SHADE = "#0f6b62";

export type Point = [number, number];

// Everything below is in the painting's own coordinates.
const SCALE = 0.125;
/** Room left all round him, so an arm can be pulled well past his sides. */
export const OCTOPUS_BLEED = 70;
const toPixel = ([x, y]: Point): Point => [(x - 10) * SCALE + 4, (y - 130) * SCALE + 6];

/** Each arm from the body out to its tip, in the order they overlap. */
const ARMS: Point[][] = [
  [[270, 478], [160, 470], [75, 435], [38, 370], [28, 275]],
  [[270, 470], [185, 455], [115, 410], [85, 350], [78, 260]],
  [[280, 455], [235, 445], [180, 410], [152, 340], [148, 252]],
  [[585, 478], [650, 430], [735, 382], [830, 410], [930, 480], [1000, 505], [1085, 460], [1155, 385]],
  [[500, 470], [565, 400], [645, 352], [720, 395], [785, 475], [850, 503], [945, 450], [1030, 358]],
  [[440, 480], [560, 492], [690, 490], [780, 450], [850, 385], [920, 320]],
];
/** Left and right edges of the body, from the top of the head down. */
const BODY: [y: number, left: number, right: number][] = [
  [132, 365, 440], [140, 335, 470], [155, 310, 493], [175, 294, 510], [200, 284, 520], [235, 276, 524], [290, 275, 522], [330, 278, 508],
  [370, 284, 488], [410, 284, 475], [435, 272, 476], [455, 245, 485], [478, 200, 505], [490, 200, 520],
];

/** A point along a smooth curve through `points`, with `at` from 0 to 1. */
function along(points: Point[], at: number): Point {
  const spot = at * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(spot));
  const t = spot - i;
  const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
  const mix = (k: 0 | 1) =>
    0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
  return [mix(0), mix(1)];
}

/**
 * Waves an arm can make. Each takes how far along the arm (0 at the body, 1 at the tip) and the time in seconds,
 * and says how far that spot moves sideways off the arm, in pixels.
 */
const WAVES: ((at: number, time: number) => number)[] = [
  // Swell: the whole arm leans slowly one way, then the other.
  (at, time) => Math.sin(time * 1.6 - at * 3) * 8 * at,
  // Ripple: small quick waves run out to the tip.
  (at, time) => Math.sin(time * 5 - at * 13) * 3.2 * at ** 0.5,
  // Whip: the tip cracks from side to side.
  (at, time) => Math.sin(time * 3.4 - at * 4) * 11 * at ** 2.5,
  // Wobble: bends back and forth on the spot, like a plucked string.
  (at, time) => Math.sin(at * 9) * Math.sin(time * 4) * 5,
  // Reel: big waves roll in from the tip.
  (at, time) => Math.sin(time * 2.6 + at * 9) * 6 * at ** 0.7,
  // Flutter: hangs almost still while the tip shivers.
  (at, time) => Math.sin(time) * 3 * at + Math.sin(time * 11 - at * 8) * 3.5 * at ** 4,
];
/** Where each arm comes in a wave that sweeps from his left to his right. */
const SWEEP = [0, 1, 2, 5, 4, 3];

/**
 * Routines for all the arms together, one per click. `up` turns a push upwards into a push sideways off that arm,
 * so both sides of him can mirror each other.
 */
const ROUTINES: ((i: number, at: number, time: number, up: number) => number)[] = [
  // Flap: both sides beat together, like wings.
  (i, at, time, up) => up * Math.sin(time * 4 - at * 1.5) * 15 * at,
  // Electric: tight ripples race down every arm in step.
  (i, at, time, up) => up * Math.sin(time * 9 - at * 15) * 5 * at ** 0.5,
  // Stadium: a big wave sweeps across him, one arm after another.
  (i, at, time) => Math.sin(time * 3.5 - SWEEP[i]) * 14 * at ** 1.2,
  // Panic: neighbours flail in opposite directions.
  (i, at, time) => Math.sin(time * 11 + i * Math.PI) * 9 * at ** 1.5,
  // Snakes: deep S-bends that swap over on the spot.
  (i, at, time) => Math.sin(at * 8) * Math.sin(time * 3 + i) * 10,
  // Underwater: slow, long and lazy.
  (i, at, time) => Math.sin(time * 1.1 - at * 5 + i * 0.7) * 11 * at ** 0.8,
];
export const ROUTINE_COUNT = ROUTINES.length;

const TICKS_PER_SECOND = 1000 / 60;
const BLEND_TICKS = 10;
const EXCITED_TICKS = 40;

/** What the arms are up to: a routine together, or each making its own wave, handed out by `shuffle`. */
export interface Moves {
  routine: number | null;
  shuffle: number;
}

export interface Dance {
  from: Moves;
  to: Moves;
  /** When it changed. */
  since: number;
  /** When someone last clicked him. */
  poked: number;
}

/** How far a spot on arm `i` has moved sideways. */
function swing(i: number, at: number, tick: number, { from, to, since, poked }: Dance): number {
  const seconds = tick / TICKS_PER_SECOND;
  const push = ({ routine, shuffle }: Moves) =>
    routine === null
      ? // Left to themselves, each arm keeps its own time and no two make the same wave.
        WAVES[(i + shuffle) % WAVES.length](at, seconds * (0.85 + i * 0.07) + i * 2)
      : ROUTINES[routine](i, at, seconds, i < 3 ? 1 : -1);
  const blend = Math.min(1, (tick - since) / BLEND_TICKS);
  const excited = 1 + 0.35 * Math.max(0, 1 - (tick - poked) / EXCITED_TICKS);
  return (push(from) * (1 - blend) + push(to) * blend) * excited;
}

/** An arm someone has hold of, or has just let go of. */
export interface Pull {
  arm: number;
  /** How far along the arm they grabbed it. */
  at: number;
  /** How far that spot has been dragged. */
  by: Point;
  held: boolean;
}

/** Where every arm is right now, from the body out. Without a dance he holds still, exactly as painted. */
export function armPaths(tick: number, dance: Dance | null, pull: Pull | null): Point[][] {
  return ARMS.map((points, i) => {
    const pulled = pull?.arm === i ? pull : null;
    const steps = pulled ? 480 : 240;
    return Array.from({ length: steps + 1 }, (_, step): Point => {
      const at = step / steps;
      let [x, y] = toPixel(along(points, at));
      if (dance) {
        const [x0, y0] = toPixel(along(points, Math.max(0, at - 0.08)));
        const [x1, y1] = toPixel(along(points, Math.min(1, at + 0.08)));
        // An arm can't wave much while it's being held.
        const off = (swing(i, at, tick, dance) / Math.hypot(x1 - x0, y1 - y0)) * (pulled?.held ? 0.25 : 1);
        x -= (y1 - y0) * off;
        y += (x1 - x0) * off;
      }
      if (pulled) {
        // Stretches from the body to the hand. Past the hand, the rest of the arm comes along.
        const share = Math.min(1, at / pulled.at) ** 1.3;
        x += pulled.by[0] * share;
        y += pulled.by[1] * share;
      }
      return [Math.round(x), Math.round(y)];
    });
  });
}

/** A rounded, shaded tentacle along a run of pixels. */
function drawArm(ctx: CanvasRenderingContext2D, path: Point[]) {
  const stamp = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color;
    for (const [px, py] of path) ctx.fillRect(px + x, py + y, w, h);
  };
  stamp(INK, -2, -1, 5, 3);
  stamp(INK, -1, -2, 3, 5);
  stamp(SHADE, -1, -1, 3, 3);
  stamp(SKIN, -1, -1, 2, 2);
  stamp(LIGHT, -1, -1, 1, 1);
}

/** Draws one frame, with his top left corner `OCTOPUS_BLEED` in from the canvas's. He winces while an arm is pulled. */
export function drawOctopus(ctx: CanvasRenderingContext2D, tick: number, arms: Point[][], wince: boolean) {
  const put = (color: string, x: number, y: number, w = 1, h = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.translate(OCTOPUS_BLEED, OCTOPUS_BLEED);
  for (const path of arms) drawArm(ctx, path);

  // The head bobs; the base stays put.
  const bob = Math.sin(tick * 0.1) > 0.4 ? 1 : 0;
  const rows: { y: number; left: number; right: number }[] = [];
  for (let i = 1; i < BODY.length; i++) {
    const [[y0, left0, right0], [y1, left1, right1]] = [BODY[i - 1], BODY[i]];
    const [from, to] = [Math.round(toPixel([0, y0])[1]), Math.round(toPixel([0, y1])[1])];
    for (let y = from; y < to; y++) {
      const t = (y - from) / (to - from);
      const [left] = toPixel([left0 + (left1 - left0) * t, 0]);
      const [right] = toPixel([right0 + (right1 - right0) * t, 0]);
      rows.push({ y: y + (y < 34 ? bob : 0), left: Math.round(left), right: Math.round(right) });
    }
  }
  for (const { left, right, y } of rows) put(INK, left - 1, y - (y < 12 ? 1 : 0), right - left + 2);
  for (const { left, right, y } of rows) {
    put(SKIN, left, y, right - left);
    put(SHADE, right - 3, y, 3);
    put(LIGHT, left + 1, y, y < 12 ? 6 : 2);
  }

  const [bandLeft, bandTop] = toPixel([272, 206]).map(Math.round);
  const bandY = bandTop + bob;
  const bandWidth = 33;
  put(INK, bandLeft - 1, bandY - 1, bandWidth + 2, 6);
  put(BAND, bandLeft, bandY, bandWidth, 4);
  put(BAND_LIGHT, bandLeft, bandY, bandWidth);
  put(BAND_SHADE, bandLeft, bandY + 3, bandWidth);
  // The knot
  put(INK, bandLeft - 4, bandY - 1, 5, 5);
  put(BAND, bandLeft - 3, bandY, 3, 3);
  put(BAND_SHADE, bandLeft - 1, bandY + 1, 1, 2);

  const faceY = bandY + 6;
  const eyes = [bandLeft + 3, bandLeft + 28];
  if (tick % 50 < 47 && !wince) for (const x of eyes) put(INK, x, faceY, 1, 3);
  else for (const x of eyes) put(INK, x - 1, faceY + 1, 3);
  put(INK, bandLeft + 2, faceY + 5, 27);
}

/** The square an avatar shows of him, in his own pixels: the goos' frame, with his head and nearest arms in it. */
const AVATAR = 84;
const AVATAR_LEFT = 6;
const AVATAR_TOP = -18;
/** All of him, arms at full reach included, for a frame twice as wide as it is tall. */
const WHOLE = { left: -10, top: -12, width: 172, height: 86 };
/** His head, for a close-up when the avatar is smaller than its frame. */
const HEAD: Point = [53, 6];
let sheet: HTMLCanvasElement | null = null;

/**
 * Him as a player's picture, at the goos' own pixel size: `size` across shows a close-up of his head, like the goos'.
 * He waves on his own, and winces when things go badly.
 */
export function drawOctopusAvatar(ctx: CanvasRenderingContext2D, tick: number, mood: "float" | "dance" | "panic" | "laugh" | "cry" | "sleep", size: number, seed: number, whole = false) {
  sheet ??= Object.assign(document.createElement("canvas"), { width: OCTOPUS_WIDTH + OCTOPUS_BLEED * 2, height: OCTOPUS_HEIGHT + OCTOPUS_BLEED * 2 });
  // His own loop runs every 60ms; avatars every 90ms. Dancing doubles it, sleep nearly stops it.
  const at = Math.round(seed % 1000 + tick * 1.5 * { float: 1, dance: 2, panic: 2, laugh: 1.5, cry: 0.6, sleep: 0.2 }[mood]);
  const moves = { routine: null, shuffle: seed };
  const dance: Dance = { from: moves, to: moves, since: 0, poked: mood === "dance" || mood === "laugh" ? at : -Infinity };
  const sheetCtx = sheet.getContext("2d")!;
  drawOctopus(sheetCtx, at, armPaths(at, dance, null), mood === "panic" || mood === "cry");
  if (whole) {
    const { left, top, width, height } = WHOLE;
    if (ctx.canvas.width !== width) Object.assign(ctx.canvas, { width, height });
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(sheet, left + OCTOPUS_BLEED, top + OCTOPUS_BLEED, width, height, 0, 0, width, height);
    return;
  }
  const n = size < AVATAR ? Math.round(size) : AVATAR;
  const [left, top] = size < AVATAR ? [HEAD[0] - n / 2, HEAD[1] - n * 0.2] : [AVATAR_LEFT, AVATAR_TOP];
  if (ctx.canvas.width !== n) ctx.canvas.width = ctx.canvas.height = n;
  ctx.clearRect(0, 0, n, n);
  ctx.drawImage(sheet, Math.round(left + OCTOPUS_BLEED), Math.round(top + OCTOPUS_BLEED), n, n, 0, 0, n, n);
}

/** What he's made of, so what he splatters. */
export const OCTOPUS_SKIN = SKIN;
