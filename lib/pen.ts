/** Pixel-art shapes that outline and shade themselves. Characters are drawn 72 wide, standing on y 64, with room above for hats. */
export const FRAME = 84;
const LEFT = 6;
export const ABOVE = 17;
export const INK = "#140a26";

export const { sin, cos, abs, max, min, PI, round, floor, ceil } = Math;
export type Point = readonly [x: number, y: number];
type Tone = readonly [light: string, base: string, shade: string];

const channels = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
export const mix = (a: string, b: string, t: number) => "#" + channels(a).map((v, i) => round(v + (channels(b)[i] - v) * t).toString(16).padStart(2, "0")).join("");

const tones = new Map<string, Tone>();
/** Light, base and shade from one colour. */
export function tone(color: string): Tone {
  let made = tones.get(color);
  if (!made) tones.set(color, (made = [mix(color, "#fff4e0", 0.45), color, mix(color, "#341060", 0.38)]));
  return made;
}

const packed = new Map<string, number>();
/** As a canvas stores it. */
export function pack(color: string): number {
  let value = packed.get(color);
  if (value === undefined) {
    const [r, g, b] = channels(color);
    packed.set(color, (value = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0));
  }
  return value;
}

/** Repeatable noise from 0 to 1. */
export function noise(x: number, y = 0, z = 0): number {
  const value = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return value - floor(value);
}

/** A point on the smooth curve through `points`, from 0 to 1. */
function along(points: Point[], at: number): Point {
  const spot = at * (points.length - 1);
  const i = min(points.length - 2, floor(spot));
  const t = spot - i;
  const [a, b, c, d] = [points[max(0, i - 1)], points[i], points[i + 1], points[min(points.length - 1, i + 2)]];
  const on = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
  return [on(0), on(1)];
}

/** Which pixels a shape covers. Pass `on` false to cut a piece out again. */
export class Mask {
  readonly on: Uint8Array;
  x0: number;
  y0: number;
  x1 = -1;
  y1 = -1;

  /** A character's frame by default. Anything bigger, like a backdrop, gives its size and starts at its corner. */
  constructor(readonly w = FRAME, readonly h = FRAME, readonly left = LEFT, readonly above = ABOVE) {
    this.on = new Uint8Array(w * h);
    this.x0 = w;
    this.y0 = h;
  }

  has = (x: number, y: number) => x >= 0 && y >= 0 && x < this.w && y < this.h && this.on[y * this.w + x] === 1;

  private set(x: number, y: number, on: boolean) {
    x += this.left;
    y += this.above;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.on[y * this.w + x] = on ? 1 : 0;
    if (x < this.x0) this.x0 = x;
    if (x > this.x1) this.x1 = x;
    if (y < this.y0) this.y0 = y;
    if (y > this.y1) this.y1 = y;
  }

  oval(cx: number, cy: number, rx: number, ry: number, on = true) {
    const edge = 1.06 + 0.25 / min(rx, ry);
    for (let y = ceil(cy - ry); y <= cy + ry; y++) for (let x = ceil(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= edge) this.set(x, y, on);
  }
  rect(x: number, y: number, w: number, h: number, on = true) {
    for (let j = 0; j < round(h); j++) for (let i = 0; i < round(w); i++) this.set(round(x) + i, round(y) + j, on);
  }
  poly(points: Point[], on = true) {
    const ys = points.map(([, y]) => y);
    for (let y = floor(min(...ys)); y <= max(...ys); y++) {
      const crossings: number[] = [];
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if (yi > y !== yj > y) crossings.push(((xj - xi) * (y - yi)) / (yj - yi) + xi);
      }
      crossings.sort((a, b) => a - b);
      for (let i = 0; i < crossings.length; i += 2) for (let x = ceil(crossings[i]); x < crossings[i + 1]; x++) this.set(x, y, on);
    }
  }
  /** Round blobs that stretch towards each other and join up when they're close. */
  goop(blobs: (readonly [x: number, y: number, r: number])[]) {
    const { w, h, left, above } = this;
    const field = new Float32Array(w * h);
    for (const [cx, cy, r] of blobs) {
      const reach = r * 1.8;
      for (let y = max(-above, ceil(cy - reach)); y <= min(h - above - 1, cy + reach); y++) for (let x = max(-left, ceil(cx - reach)); x <= min(w - left - 1, cx + reach); x++) {
        const near = 1 - ((x - cx) ** 2 + (y - cy) ** 2) / reach ** 2;
        if (near > 0) field[(y + above) * w + x + left] += near * near;
      }
    }
    // What one blob on its own comes to at its edge
    for (let at = 0; at < field.length; at++) if (field[at] >= 0.478) this.set((at % w) - left, floor(at / w) - above, true);
  }
  /** A curve that narrows from `from` to `to`. */
  limb(points: Point[], from: number, to = from) {
    for (let i = 0; i <= 40; i++) {
      const [x, y] = along(points, i / 40);
      const r = from + ((to - from) * i) / 40;
      this.oval(round(x), round(y), r, r);
    }
  }
  /** A silhouette from its edges at a few heights. */
  rows(edges: [y: number, left: number, right: number][]) {
    const lefts = edges.map(([y, left]): Point => [left, y]);
    const rights = edges.map(([y, , right]): Point => [right, y]);
    for (let i = 0; i <= 160; i++) {
      const [left, y] = along(lefts, i / 160);
      const [right] = along(rights, i / 160);
      for (let x = round(left); x < round(right); x++) this.set(x, round(y), true);
    }
  }
}

type Draw = (mask: Mask) => void;

export class Pen {
  readonly pixels: Uint32Array;

  /** A character's frame by default. Anything bigger, like a backdrop, gives its size and starts at its corner. */
  constructor(readonly w = FRAME, readonly h = FRAME, readonly left = LEFT, readonly above = ABOVE) {
    this.pixels = new Uint32Array(w * h);
  }

  private maskOf(draw: Draw) {
    const mask = new Mask(this.w, this.h, this.left, this.above);
    draw(mask);
    return mask;
  }

  /** One solid part: outlined, lit from the top left, shaded `depth` deep on the bottom right. */
  shape([light, base, shade]: Tone, draw: Draw, { depth = 3, lit = 1, line = true, ink = INK } = {}): Mask {
    const { w, h } = this;
    const mask = this.maskOf(draw);
    const { has, x0, y0, x1, y1 } = mask;
    const [edge, l, b, s] = [ink, light, base, shade].map(pack);
    for (let y = max(0, y0 - 1); y <= min(h - 1, y1 + 1); y++) for (let x = max(0, x0 - 1); x <= min(w - 1, x1 + 1); x++) {
      const at = y * w + x;
      if (!has(x, y)) {
        if (line && (has(x - 1, y) || has(x + 1, y) || has(x, y - 1) || has(x, y + 1))) this.pixels[at] = edge;
        continue;
      }
      const dark = !has(x + depth, y + (depth >> 1)) || !has(x, y + (depth > 2 ? 2 : 1));
      const bright = lit > 0 && (!has(x - lit, y - 1) || !has(x - 1, y - lit));
      this.pixels[at] = bright && !(dark && depth < 2) ? l : dark ? s : b;
    }
    return mask;
  }
  /** Colours only what `mask` already covers. */
  inside(mask: Mask, color: string, draw: Draw) {
    const part = this.maskOf(draw);
    const value = pack(color);
    for (let y = part.y0; y <= part.y1; y++) for (let x = part.x0; x <= part.x1; x++) if (part.has(x, y) && mask.has(x, y)) this.pixels[y * this.w + x] = value;
  }
  /** Colours what `mask` covers pixel by pixel. Null leaves a pixel as it was. */
  paint(mask: Mask, color: (x: number, y: number) => string | null) {
    for (let y = mask.y0; y <= mask.y1; y++) for (let x = mask.x0; x <= mask.x1; x++) {
      const value = mask.has(x, y) && color(x - this.left, y - this.above);
      if (value) this.pixels[y * this.w + x] = pack(value);
    }
  }
  /** Colours an area flat, with no outline. */
  fill(color: string, draw: Draw) {
    this.paint(this.maskOf(draw), () => color);
  }
  at = (x: number, y: number) => this.pixels[(y + this.above) * this.w + x + this.left];
  /** Slides each row sideways. */
  shear(by: (y: number) => number) {
    const { w, h } = this;
    for (let y = 0; y < h; y++) {
      const shift = by(y - this.above);
      if (!shift) continue;
      const row = this.pixels.slice(y * w, (y + 1) * w);
      for (let x = 0; x < w; x++) this.pixels[y * w + x] = row[x - shift] ?? 0;
    }
  }
  /** Flat copies of the whole drawing showing to either side of it. */
  ghost(left: string, right: string, by: number) {
    const { w, h } = this;
    const before = this.pixels.slice();
    const [l, r] = [pack(left), pack(right)];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const at = y * w + x;
      if (before[at]) continue;
      if (x + by < w && before[at + by]) this.pixels[at] = l;
      else if (x - by >= 0 && before[at - by]) this.pixels[at] = r;
    }
  }
  dot(color: string, x: number, y: number, w = 1, h = 1) {
    const value = pack(color);
    x = round(x) + this.left;
    y = round(y) + this.above;
    for (let j = max(0, y); j < min(this.h, y + h); j++) for (let i = max(0, x); i < min(this.w, x + w); i++) this.pixels[j * this.w + i] = value;
  }
  /** Onto a canvas the same size. */
  put(ctx: CanvasRenderingContext2D) {
    const image = ctx.createImageData(this.w, this.h);
    new Uint32Array(image.data.buffer).set(this.pixels);
    ctx.putImageData(image, 0, 0);
  }
}
