/** 16-bit style drawing on a low-resolution canvas: hard pixels, flat palettes, no alpha blending. */

export interface Palette {
  ink: string;
  deep: string;
  main: string;
  hot: string;
  core: string;
}

export const BLUE: Palette = { ink: "#060a33", deep: "#0b3bd6", main: "#1f9bff", hot: "#8ef6ff", core: "#ffffff" };
export const RED: Palette = { ink: "#2b0414", deep: "#b80d2e", main: "#ff3b30", hot: "#ffb02e", core: "#fff6c2" };

export const GOLD: Palette = { ink: "#2a1a00", deep: "#b85c00", main: "#ff9d00", hot: "#ffd400", core: "#fffbd6" };

export type Point = [number, number];

export const random = (min: number, max: number) => min + Math.random() * (max - min);
export const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];

/** A hard-edged line of `size` pixel blocks. */
function line(ctx: CanvasRenderingContext2D, [x0, y0]: Point, [x1, y1]: Point, size: number) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  const half = (size - 1) / 2;
  for (let i = 0; i <= steps; i++) {
    ctx.fillRect(Math.round(x0 + ((x1 - x0) * i) / steps - half), Math.round(y0 + ((y1 - y0) * i) / steps - half), size, size);
  }
}

/** Jagged path between two points. `rough` is the sideways wander as a share of the length. */
export function jag([x0, y0]: Point, [x1, y1]: Point, rough = 0.22): Point[] {
  const length = Math.hypot(x1 - x0, y1 - y0);
  if (length < 5) return [[x0, y0], [x1, y1]];
  const offset = random(-rough, rough) * length;
  const middle: Point = [(x0 + x1) / 2 - ((y1 - y0) / length) * offset, (y0 + y1) / 2 + ((x1 - x0) / length) * offset];
  return [...jag([x0, y0], middle, rough), ...jag(middle, [x1, y1], rough).slice(1)];
}

/** Lightning: dark outline so it reads on any square, then colour, then a white-hot core. */
export function drawBolt(ctx: CanvasRenderingContext2D, path: Point[], palette: Palette, power: number) {
  const layers: [string, number][] = [[palette.ink, power + 2], [palette.main, power]];
  if (power >= 2) layers.push([palette.hot, power - 1]);
  if (power >= 3) layers.push([palette.core, power - 2]);
  for (const [color, size] of layers) {
    ctx.fillStyle = color;
    for (let i = 1; i < path.length; i++) line(ctx, path[i - 1], path[i], size);
  }
}

/** A bolt with a few forks coming off it. */
export function drawLightning(ctx: CanvasRenderingContext2D, from: Point, to: Point, palette: Palette, power: number) {
  const path = jag(from, to);
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  for (let fork = 0; fork < power - 1; fork++) {
    const [x, y] = pick(path);
    const angle = Math.atan2(to[1] - from[1], to[0] - from[0]) + random(-1, 1);
    const reach = random(0.12, 0.3) * length;
    drawBolt(ctx, jag([x, y], [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach]), palette, Math.max(1, power - 2));
  }
  drawBolt(ctx, path, palette, power);
}

export function drawDisc(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  ctx.fillStyle = color;
  for (let dy = -Math.floor(radius); dy <= radius; dy++) {
    const half = Math.floor(Math.sqrt(radius * radius - dy * dy));
    ctx.fillRect(Math.round(x) - half, Math.round(y) + dy, half * 2 + 1, 1);
  }
}

const dithers = new Map<string, HTMLCanvasElement>();

/** See-through colour the 16-bit way: a checkerboard of solid pixels. */
export function drawDither(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  let tile = dithers.get(color);
  if (!tile) {
    tile = document.createElement("canvas");
    tile.width = tile.height = 2;
    const tileCtx = tile.getContext("2d")!;
    tileCtx.fillStyle = color;
    tileCtx.fillRect(0, 0, 1, 1);
    tileCtx.fillRect(1, 1, 1, 1);
    dithers.set(color, tile);
  }
  ctx.fillStyle = ctx.createPattern(tile, "repeat")!;
  ctx.fillRect(x, y, size, size);
}

/** How many colour-cycling frames each piece of lettering has. */
export const SHINE_FRAMES = 6;
const sprites = new Map<string, HTMLCanvasElement>();

/**
 * Slanted chrome lettering as a hard-pixel sprite no wider than `maxWidth`.
 * Each `shine` frame shifts the gradient, which makes the metal shimmer.
 * `plain` leaves the chrome out, for sizes where stripes would eat the letters: upright, white, and exactly `maxHeight` in size.
 */
export function lettering(text: string, font: string, maxWidth: number, maxHeight: number, palette: Palette, shine: number, plain = false): HTMLCanvasElement {
  // Sprites drawn before the font arrives must not be reused after it does.
  const loaded = document.fonts.check(`40px ${font}`);
  const key = [text, font, loaded, maxWidth, maxHeight, palette.main, shine, plain].join("|");
  const cached = sprites.get(key);
  if (cached) return cached;

  const slant = plain ? 0 : 0.2;
  const border = 3;
  const depth = plain ? 1 : 3;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.font = `100px ${font}`;
  const inner = maxWidth - border * 2;
  const size = plain ? maxHeight : Math.max(6, Math.floor(Math.min(maxHeight, (inner * 100) / (ctx.measureText(text).width + slant * 100))));
  ctx.font = `${size}px ${font}`;
  const width = Math.min(maxWidth, Math.ceil(ctx.measureText(text).width + slant * size) + border * 2);
  const height = Math.ceil(size * (plain ? 0.72 : 1.05)) + border * 2 + depth;
  canvas.width = width;
  canvas.height = height;

  ctx.font = `${size}px ${font}`;
  ctx.textBaseline = "alphabetic";
  const baseline = Math.round(border + size * (plain ? 0.6 : 0.9));
  ctx.setTransform(1, 0, -slant, 1, border + slant * baseline, 0);
  ctx.fillText(text, 0, baseline);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const source = ctx.getImageData(0, 0, width, height).data;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && source[(y * width + x) * 4 + 3] > 110;

  // Sky above, ground below, with a hard horizon: the classic chrome look.
  const bands = [palette.deep, palette.main, palette.hot, palette.core, palette.core, palette.deep, palette.main, palette.hot];
  ctx.clearRect(0, 0, width, height);
  const edges: Point[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (solid(x, y) && !(solid(x - 1, y) && solid(x + 1, y) && solid(x, y - 1) && solid(x, y + 1))) edges.push([x, y]);
    }
  }
  const stamp = (color: string, reach: number, dx: number, dy: number) => {
    ctx.fillStyle = color;
    for (const [x, y] of edges) ctx.fillRect(x - reach + dx, y - reach + dy, reach * 2 + 1, reach * 2 + 1);
  };
  stamp(palette.ink, 2, 0, depth);
  stamp(palette.ink, 2, 0, 0);
  for (let d = depth; d > 0; d--) stamp(palette.deep, 1, 0, d);
  stamp(plain ? palette.deep : palette.core, 1, 0, 0);
  for (let y = 0; y < height; y++) {
    const band = Math.floor(((y - border) / size) * bands.length + (shine / SHINE_FRAMES) * bands.length);
    ctx.fillStyle = plain ? "#ffffff" : bands[((band % bands.length) + bands.length) % bands.length];
    // Whole runs at a time, not pixel by pixel.
    for (let x = 0; x < width; x++) {
      const from = x;
      while (solid(x, y)) x++;
      if (x > from) ctx.fillRect(from, y, x - from, 1);
    }
  }
  if (sprites.size > 200) sprites.clear();
  sprites.set(key, canvas);
  return canvas;
}

/** Every way to break `words` into at most `most` lines. */
function breaks(words: string[], most: number): string[][] {
  if (most === 1 || words.length === 1) return [[words.join(" ")]];
  return [
    [words.join(" ")],
    ...words.slice(1).flatMap((_, i) => breaks(words.slice(i + 1), most - 1).map((rest) => [words.slice(0, i + 1).join(" "), ...rest])),
  ];
}

/** Chrome smaller than this is a blur. */
const CHROME_FROM = 24;
/** The size at which one dot of the small font (Jersey 10) is one pixel. Only whole multiples of it stay crisp. */
const SMALL_FONT = 56 / 3;

/**
 * Lettering that breaks into lines wherever that makes it biggest, up to 1.6 times `maxHeight` in all.
 * Too small for chrome, it comes out plain in the `small` font instead, which never shrinks below its natural size.
 */
export function letteringBlock(text: string, font: string, small: string, maxWidth: number, maxHeight: number, palette: Palette, shine: number): HTMLCanvasElement {
  const loaded = document.fonts.check(`40px ${font}`);
  const key = ["block", text, font, loaded, maxWidth, maxHeight, palette.main, shine].join("|");
  const cached = sprites.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const fit = (face: string, tallest: number, sizeOfLine: (width: number) => number) => {
    ctx.font = `100px ${face}`;
    const sized = breaks(text.split(" "), 3).map((lines) => ({
      lines,
      size: Math.min(tallest, (tallest * 1.6) / lines.length, ...lines.map((line) => sizeOfLine(ctx.measureText(line).width))),
    }));
    return sized.reduce((best, next) => (next.size > best.size ? next : best));
  };
  const inner = (maxWidth - 6) * 100;
  let { lines, size } = fit(font, maxHeight, (width) => inner / (width + 20));
  const plain = size < CHROME_FROM;
  if (plain) {
    // Its letters are only about half as tall as the size says.
    ({ lines, size } = fit(small, maxHeight * 1.6, (width) => inner / width));
    size = SMALL_FONT * Math.max(1, Math.floor(size / SMALL_FONT));
    // At its final size, break only where it has to.
    lines = breaks(text.split(" "), 3)
      .sort((a, b) => a.length - b.length)
      .find((choice) => choice.every((line) => ctx.measureText(line).width * size <= inner)) ?? lines;
  } else size = Math.floor(size);
  const rows = lines.map((line) => lettering(line, plain ? small : font, plain ? Infinity : maxWidth, size, palette, shine, plain));
  const step = Math.round(size * (plain ? 0.75 : 1));
  canvas.width = Math.max(...rows.map(({ width }) => width));
  canvas.height = step * (rows.length - 1) + rows[0].height;
  rows.forEach((row, i) => ctx.drawImage(row, Math.round((canvas.width - row.width) / 2), step * i));
  sprites.set(key, canvas);
  return canvas;
}

/** Draws a sprite row by row, each shifted by `offset(row)`: the scanline wobble of 16-bit consoles. */
export function drawWobbled(ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, x: number, y: number, offset: (row: number) => number) {
  for (let row = 0; row < sprite.height; row++) {
    ctx.drawImage(sprite, 0, row, sprite.width, 1, Math.round(x + offset(row)), Math.round(y + row), sprite.width, 1);
  }
}

/** Resolves a next/font CSS variable and makes sure the face is ready for canvas use. */
export function canvasFont(variable: string): string {
  const family = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  // A face that fails to download (blocked, offline, a crawler) leaves the canvas on its fallback: nothing to report.
  document.fonts.load(`40px ${family}`, "ARCADE").catch(() => {});
  return family;
}
