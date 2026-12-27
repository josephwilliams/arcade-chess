import { WHOLE_BOARD } from "@/lib/framing";
import { blunderComboFor, comboWord, critterLine, quietFor, shoutFor, type Critter, type Quiet } from "@/lib/phrases";
import type { Color, EffectName } from "@/shared/protocol";
import { FX_DELAY_MS, PUZZLE } from "@/shared/tuning";
import {
  BLUE,
  canvasFont,
  drawBolt,
  drawDisc,
  drawDither,
  drawLightning,
  drawWobbled,
  GOLD,
  jag,
  lettering,
  letteringBlock,
  pick,
  random,
  RED,
  SHINE_FRAMES,
  type Palette,
  type Point,
} from "./pixel";
import { drawOctopusHead, drawPig, OCTOPUS_COLORS, PINK, VIOLET } from "./critters";

/** Pale lettering for opening names, so they don't read as anyone's colour. */
const CHALK: Palette = { ink: "#14142a", deep: "#5d6283", main: "#c4c9e2", hot: "#eceffa", core: "#ffffff" };

/** The canvas extends past the board on every side by this share of its width. */
export const BLEED = 0.2;
const STEP_MS = 1000 / 30;
/** Keeps full-board flashes under three a second, for photosensitive players. */
const MIN_FLASH_GAP_MS = 450;
/** How long the current keeps crackling after an effect, before it settles back to a hum. */
const SETTLE_MS = 2_200;

const other = (color: Color): Color => (color === "white" ? "black" : "white");
/** Share of a pig's time spent sitting on the rook's square before it charges off. */
const PIG_DASH = 0.6;
const PIG_MS = 1_000;
const OCTOPUS_MS = 1_200;
const KNIGHT_JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
/** Pops in a bit too big, then settles. */
const pop = (t: number) => (t < 0.08 ? (t / 0.08) * 1.25 : t < 0.15 ? 1.25 - ((t - 0.08) / 0.07) * 0.25 : 1);

interface Entity {
  startsAt: number;
  lifeMs: number;
  /** `t` runs from 0 to 1. */
  draw(t: number): void;
}

/** Everything electric: the live frame around the board, and the effects fired into it. */
export class Arena {
  private ctx: CanvasRenderingContext2D;
  private rimCtx: CanvasRenderingContext2D;
  private observer: ResizeObserver;
  private font = canvasFont("--font-dela");
  private smallFont = canvasFont("--font-hud");
  private calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private request = 0;
  private now = 0;
  private tick = 0;
  /** Canvas pixels per square, per board, and from the canvas edge to the board. */
  private unit = 0;
  private board = 0;
  private margin = 0;
  private entities: Entity[] = [];
  private banner: Entity | null = null;
  /** The opening waiting for the middle of the board to be clear. */
  private pendingOpening: { name: string; readyAt: number } | null = null;
  /** The part of the board on screen, as shares of its width. Smaller while the killcam is zoomed in. */
  view = WHOLE_BOARD;
  private lastFlash = -Infinity;
  private stirredAt = -Infinity;
  private currents: { path: Point[]; palette: Palette; power: number }[] = [];
  private bottomShare = 0.5;
  private combo = { count: 0, hitAt: 0 };
  private headlines: Entity | null = null;
  private waiting: (() => Entity)[] = [];
  /** Clear space left of the board, in canvas pixels. The combo counter lives there if it fits. */
  private room = 0;
  private wasRoomy: boolean | null = null;
  /** Told when the combo counter stops or starts fitting beside the board. Without room, someone else shows it. */
  onRoomy: ((roomy: boolean) => void) | null = null;

  bottom: Color = "white";
  /** Whose eyes this is seen through, or null for someone watching. */
  viewer: Color | null = null;
  advantage: Color | null = null;
  level: 0 | 1 | 2 = 0;
  /** The viewer is hunting for the move that punishes a blunder. */
  hunting = false;
  /** A king with a forced mate against it stays caged in lightning. */
  doomed: { square: string; by: Color } | null = null;
  /** A piece that was just blundered. Stays marked until the next move. */
  blundered: string | null = null;

  /** `rim` lies under the pieces and holds the current round the edge. Everything else goes on `canvas`, over them. */
  constructor(private canvas: HTMLCanvasElement, private rim: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    this.rimCtx = rim.getContext("2d")!;
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
    this.request = requestAnimationFrame(this.frame);
  }

  /** The current around the board turns gold while the viewer hunts for a punishing move. */
  private framePalette = (color: Color) => (this.hunting ? GOLD : this.palette(color));

  /** Blue for whoever is at the bottom of the board, red for their enemy. */
  private palette(color: Color): Palette {
    return color === this.bottom ? BLUE : RED;
  }

  destroy() {
    cancelAnimationFrame(this.request);
    this.observer.disconnect();
  }

  /** A move: current jumps from one square to the other, into the king if it's check. */
  move(from: string, to: string, color: Color, capture: boolean, checkedKing: string | null, chain: number) {
    this.blundered = null;
    const palette = this.palette(color);
    const start = this.centre(from);
    const end = this.centre(to);
    this.bolt(start, end, palette, capture ? 3 : 2, 170);
    this.sparks(end, palette, capture ? 16 : 5, capture ? 1.3 : 0.7);
    if (capture) this.ring(end, palette, 0.9);
    this.setCombo(chain, end);
    if (checkedKing) {
      const king = this.centre(checkedKing);
      this.bolt(end, king, palette, 3, 260, 120);
      this.cage(checkedKing, palette, 500, 120);
    }
  }

  quiet(kind: Quiet, square: string, side: Color) {
    this.shout(quietFor(kind, side, this.viewer), this.palette(side), this.centre(square), 0.5);
  }

  /** A rook turns into a pig, or a knight into an octopus, for a moment. Returns how long to hide the pieces it covers. */
  critter(critter: Critter, squares: string[], side: Color): number {
    const octopus = critter === "octopus";
    const palette = octopus ? VIOLET : PINK;
    for (const square of squares) {
      const at = this.centre(square);
      this.ring(at, palette, 0.8);
      this.sparks(at, palette, 10, 0.8);
      if (octopus) this.octopus(square);
      else this.pig(at);
    }
    // After the animals, so it draws over their arms.
    this.shout(critterLine(critter, side, this.viewer), palette, this.centre(squares[0]), critter === "pigs" ? 0.9 : 0.8);
    return octopus ? OCTOPUS_MS : PIG_MS * PIG_DASH + 60;
  }

  /** Trots on the spot, then charges off the long way along the rank. */
  private pig([x, y]: Point) {
    const dir = x < this.margin + this.board / 2 ? 1 : -1;
    const size = this.unit * 1.1;
    this.add(PIG_MS, (t) => {
      if (t < PIG_DASH) {
        const trot = !this.calm && Math.floor(this.tick / 3) % 2 ? -this.unit * 0.05 : 0;
        return drawPig(this.ctx, x, y + trot, size * (this.calm ? 1 : pop(t)), dir < 0);
      }
      if (this.calm) return;
      const d = (t - PIG_DASH) / (1 - PIG_DASH);
      const ahead = x + dir * d * d * (this.board + this.unit * 2);
      // Speed lines behind, and dust where it stood.
      this.ctx.fillStyle = d < 0.5 ? PINK.core : PINK.hot;
      for (const row of [-0.25, 0, 0.2]) {
        const length = this.unit * (0.6 + d * 1.6);
        this.ctx.fillRect(Math.round(dir > 0 ? ahead - size / 2 - length : ahead + size / 2), Math.round(y + row * this.unit), Math.round(length), Math.max(2, Math.round(this.unit / 16)));
      }
      this.ctx.fillStyle = "#c9b8a6";
      for (let i = 0; i < 5; i++) {
        const puff = Math.round(this.unit * 0.12 * (1 - d));
        this.ctx.fillRect(Math.round(x - dir * this.unit * (0.2 + i * 0.12 + d * 0.3)), Math.round(y + this.unit * (0.32 - (i % 2) * 0.12 - d * 0.2)), puff, puff);
      }
      drawPig(this.ctx, ahead, y, size, dir < 0);
    });
  }

  /** Throws an arm at every square the knight hits, then pulls them back in. */
  private octopus(square: string) {
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]) - 1;
    const from = this.centre(square);
    const reaches = KNIGHT_JUMPS.filter(([f, r]) => file + f >= 0 && file + f < 8 && rank + r >= 0 && rank + r < 8)
      .map(([f, r]) => this.centre(String.fromCharCode(97 + file + f) + (rank + r + 1)));
    const px = Math.max(2, Math.round(this.unit / 16));
    this.add(OCTOPUS_MS, (t) => {
      const reach = this.calm ? (t < 0.9 ? 1 : 0) : t < 0.12 ? 0 : t < 0.32 ? 1 - (1 - (t - 0.12) / 0.2) ** 3 : t < 0.75 ? 1 : t < 0.9 ? 1 - (t - 0.75) / 0.15 : 0;
      reaches.forEach((to, i) => {
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const [nx, ny] = [-(to[1] - from[1]) / length, (to[0] - from[0]) / length];
        const steps = Math.ceil((length * reach) / px);
        for (const [color, grow] of [[OCTOPUS_COLORS.ink, px], [OCTOPUS_COLORS.arm, 0]] as const) {
          this.ctx.fillStyle = color;
          for (let step = 0; step <= steps; step++) {
            const s = (step * px) / length;
            const wave = this.calm ? 0 : Math.sin(s * Math.PI * 3 - this.tick * 0.5 + i) * this.unit * 0.14 * s;
            const width = Math.max(px, Math.round(this.unit * 0.2 * (1 - s * 0.6) / px) * px) + grow * 2;
            const x = from[0] + (to[0] - from[0]) * s + nx * wave;
            const y = from[1] + (to[1] - from[1]) * s + ny * wave;
            this.ctx.fillRect(Math.round(x - width / 2), Math.round(y - width / 2), width, width);
          }
        }
        this.ctx.fillStyle = OCTOPUS_COLORS.sucker;
        for (let step = 3; step < steps; step += 4) {
          const s = (step * px) / length;
          const wave = this.calm ? 0 : Math.sin(s * Math.PI * 3 - this.tick * 0.5 + i) * this.unit * 0.14 * s;
          this.ctx.fillRect(Math.round(from[0] + (to[0] - from[0]) * s + nx * wave - px / 2), Math.round(from[1] + (to[1] - from[1]) * s + ny * wave - px / 2), px, px);
        }
      });
      const shrink = t > 0.9 ? 1 - (t - 0.9) / 0.1 : 1;
      drawOctopusHead(this.ctx, from[0], from[1], this.unit * 0.9 * (this.calm ? 1 : pop(t)) * shrink);
    });
  }

  /** Puts everything back to a quiet board, mid-game. */
  reset(chain: number) {
    this.doomed = this.blundered = null;
    this.combo = { count: chain, hitAt: -Infinity };
  }

  /** Calls out a rare find just inside the finder's edge of the board. Several wait their turn. */
  headline(text: string, side: Color) {
    this.waiting.push(() => ({
      startsAt: this.now,
      lifeMs: 1_500,
      draw: (t) => {
        const sprite = letteringBlock(text.toUpperCase(), this.font, this.smallFont, this.board, Math.round(this.unit * 0.85), GOLD, this.shine());
        const left = this.margin + (this.board - sprite.width) / 2;
        const gap = this.unit * 0.3;
        const top = side === this.bottom ? this.margin + this.board - sprite.height - gap : this.margin + gap;
        const slide = this.calm ? 0 : (Math.max(0, 1 - t * 6) + Math.max(0, (t - 0.88) / 0.12)) ** 2 * this.board;
        drawWobbled(this.ctx, sprite, left, top, (row) => (row % 2 ? slide : -slide));
      },
    }));
    if (this.waiting.length > 3) this.waiting.shift();
  }

  /** Names the opening across the middle of the board once it's settled, after that move's effect and any banner. */
  opening(name: string) {
    this.pendingOpening = { name, readyAt: performance.now() + FX_DELAY_MS + 100 };
  }

  /** The family big, the variation under it. Steps aside for any banner. */
  private openingTitle(name: string): Entity {
    const [family, variation] = name.split(": ");
    return {
      startsAt: this.now,
      lifeMs: 2_400,
      draw: (t) => {
        if (this.banner) return;
        const width = Math.round(this.board * 0.92);
        const shine = this.shine();
        const big = letteringBlock(family.toUpperCase(), this.font, this.smallFont, width, Math.round(this.unit * 1.2), CHALK, shine);
        const small = variation && letteringBlock(variation.toUpperCase(), this.font, this.smallFont, width, Math.round(this.unit * 0.7), GOLD, shine);
        const gap = this.unit * 0.15;
        let top = this.margin + (this.board - big.height - (small ? small.height + gap : 0)) / 2;
        const slide = this.calm ? 0 : (Math.max(0, 1 - t * 6) + Math.max(0, (t - 0.9) / 0.1)) ** 2 * this.board;
        for (const sprite of small ? [big, small] : [big]) {
          drawWobbled(this.ctx, sprite, this.margin + (this.board - sprite.width) / 2, top, (row) => (row % 2 ? slide : -slide));
          top += sprite.height + gap;
        }
      },
    };
  }

  /** A nod to a famous chess moment, full-size in the colours of whoever made it. */
  nod(text: string, side: Color) {
    this.stirredAt = performance.now();
    this.showBanner(text, this.palette(side), false, 1_400);
  }

  /** A nod shouted over the square. C4 goes off with a small bang. */
  callOut(text: string, square: string, side: Color, bang: boolean) {
    const at = this.centre(square);
    const palette = this.palette(side);
    if (bang) {
      this.ring(at, GOLD, 1.4);
      this.sparks(at, GOLD, 26, 1.6);
      this.sparks(at, palette, 14, 1);
      this.flash(palette.hot);
    }
    this.shout(text, bang ? GOLD : palette, at, bang ? 1 : 0.8);
  }

  /** Returns how hard the board should shake, 0 to 5. */
  play(effect: EffectName, side: Color, intensity: number, square: string, banner: string | null, blunders = 1): number {
    const palette = this.palette(side);
    const at = this.centre(square);
    this.stirredAt = performance.now();
    const theirBlunder = effect === "crack" && side === this.bottom;
    const puzzle = theirBlunder && intensity === PUZZLE && side === this.viewer;
    // Blundering again and again gets louder each time. Otherwise a puzzle gets its banner instead of a shout.
    const combo = effect === "crack" && blunders >= 2;
    const shout = combo ? blunderComboFor(blunders, side, this.viewer) : puzzle ? null : shoutFor(effect, side, this.viewer);
    const scale = combo ? 1.5 + Math.min(3, blunders - 1) * 0.2 : theirBlunder ? 1.5 : effect === "escaped" ? 1.2 : effect === "explosion" ? 1
      : effect === "sacrifice" ? 0.6 + intensity * 0.16 : 0.7;
    if (shout) this.shout(shout, theirBlunder ? GOLD : effect === "crack" ? this.palette(other(side)) : palette, at, scale);
    if (banner) this.showBanner(banner, puzzle ? GOLD : palette, effect === "fatality", puzzle ? 1_600 : 1_000);

    switch (effect) {
      case "crack":
        this.fissure(at, palette);
        this.blundered = square;
        this.sparks(at, palette, theirBlunder ? 40 : 14, theirBlunder ? 2 : 1);
        if (theirBlunder) {
          this.flash(GOLD.hot);
          this.ring(at, GOLD, 2.5);
          this.ring(at, GOLD, 4, 120);
        }
        return Math.min(5, (theirBlunder ? 3 : 1) + blunders - 1);
      case "escaped":
        this.ring(at, palette, 2);
        this.sparks(at, palette, 18, 1.4);
        return 1;
      case "pulse":
        this.strike(at, palette, 3);
        this.ring(at, palette, 2);
        this.sparks(at, palette, 20, 1.6);
        return 1;
      case "explosion":
        this.flash(palette.hot);
        for (let i = 0; i < 1 + Math.ceil(intensity / 2); i++) this.strike(at, palette, 4, i * 110);
        this.fireball(at, palette, intensity);
        this.forks(at, palette, 3 + intensity, 100);
        return Math.min(5, 1 + intensity);
      case "brutality":
        this.flash(palette.core);
        for (const corner of this.corners()) this.bolt(corner, at, palette, 5, 420);
        this.fireball(at, palette, 5);
        this.chain(at, palette, 6, 130);
        return 5;
      case "sacrifice":
        this.ascend(at, intensity);
        if (intensity >= 5) {
          this.flash(GOLD.core);
          this.ring(at, GOLD, 2.5);
          this.ring(at, GOLD, 4, 140);
        } else this.ring(at, GOLD, 1 + intensity * 0.3);
        return intensity - 1;
      case "finish_him":
        this.add(900, (t) => t < 0.8 && drawDither(this.ctx, this.margin, this.margin, this.board, palette.ink));
        this.forks(at, palette, 8);
        for (const corner of this.corners()) this.bolt(corner, at, palette, 3, 600, 150);
        return 3;
      case "fatality":
        this.flash(palette.core);
        for (let i = 0; i < 3; i++) {
          this.strike(at, palette, 6, i * 380);
          this.fireball(at, palette, 3 + i, i * 380);
        }
        this.chain(at, palette, 10, 140, 300);
        return 5;
    }
  }

  // ——— Loop ———

  private resize() {
    const { clientWidth } = this.canvas;
    if (!clientWidth) return;
    const pixel = clientWidth < 650 ? 2 : 3;
    const size = Math.round(clientWidth / pixel);
    if (this.canvas.width !== size) this.canvas.width = this.canvas.height = this.rim.width = this.rim.height = size;
    this.board = Math.round(size / (1 + BLEED * 2));
    this.unit = this.board / 8;
    this.margin = Math.round((size - this.board) / 2);
    this.room = Math.min(this.margin, this.canvas.parentElement!.getBoundingClientRect().left / pixel);
    if (this.roomy() !== this.wasRoomy) {
      this.wasRoomy = this.roomy();
      this.onRoomy?.(this.wasRoomy);
    }
  }

  private frame = (now: number) => {
    this.request = requestAnimationFrame(this.frame);
    if (now - this.now < STEP_MS - 4) return;
    this.now = now;
    this.tick++;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.rimCtx.clearRect(0, 0, this.rim.width, this.rim.height);
    this.drawFrame();
    if (this.doomed && this.tick % 3) this.drawCage(this.doomed.square, this.palette(this.doomed.by));
    if (this.blundered) this.drawTarget(this.blundered);
    if (this.hunting) this.drawViewfinder();
    this.entities = this.entities.filter((entity) => now < entity.startsAt + entity.lifeMs);
    for (const entity of this.entities) this.drawEntity(entity);
    this.drawCombo();
    if (this.headlines && now >= this.headlines.startsAt + this.headlines.lifeMs) this.headlines = null;
    const opening = this.pendingOpening;
    if (opening && !this.headlines && !this.banner && now >= opening.readyAt) {
      this.headlines = this.openingTitle(opening.name);
      this.pendingOpening = null;
    }
    this.headlines ??= this.waiting.shift()?.() ?? null;
    if (this.headlines) this.drawEntity(this.headlines);
    if (this.banner && now >= this.banner.startsAt + this.banner.lifeMs) this.banner = null;
    if (this.banner) this.drawEntity(this.banner);
  };

  private drawEntity({ startsAt, lifeMs, draw }: Entity) {
    if (this.now >= startsAt) draw((this.now - startsAt) / lifeMs);
  }

  private add(lifeMs: number, draw: (t: number) => unknown, delayMs = 0) {
    this.entities.push({ startsAt: performance.now() + delayMs, lifeMs, draw });
  }

  // ——— The live frame: both players' current, fighting over the edge of the board ———

  private drawFrame() {
    const leads = this.advantage === this.bottom ? 1 : -1;
    const target = 0.5 + (this.advantage ? leads * 0.25 * this.level : 0);
    this.bottomShare += (target - this.bottomShare) * 0.08;

    // Re-routing every other step keeps the crackle lively without strobing.
    if (this.tick % 2) this.routeCurrents();
    const bottomEnd = this.board * 2 * this.bottomShare;
    this.band(this.bottom, -bottomEnd, bottomEnd);
    this.band(other(this.bottom), bottomEnd, this.board * 4 - bottomEnd);
    this.hum(this.bottom, -bottomEnd, bottomEnd);
    this.hum(other(this.bottom), bottomEnd, this.board * 4 - bottomEnd);
    for (const { path, palette, power } of this.currents) drawBolt(this.rimCtx, path, palette, power);
  }

  /** How hard a side's current crackles, from 0 (just humming) to 1. */
  private crackle(color: Color): number {
    if (this.calm) return 0;
    if (this.advantage === color && this.level === 2) return 1;
    return Math.max(0, 1 - (performance.now() - this.stirredAt) / SETTLE_MS);
  }

  /** Solid casing that always covers the board's edge, so the current has something to run in. */
  private band(color: Color, from: number, to: number) {
    if (to - from < 2) return;
    const { ink, deep } = this.framePalette(color);
    const path = [this.edge(from, 0)];
    for (let corner = (Math.floor(from / this.board - 0.5) + 1.5) * this.board; corner < to; corner += this.board) path.push(this.edge(corner, 0));
    path.push(this.edge(to, 0));
    drawBolt(this.rimCtx, path, { ink, deep, main: deep, hot: deep, core: deep }, 4);
  }

  /** The quiet current: soft pulses drifting along the casing. */
  private hum(color: Color, from: number, to: number) {
    if (to - from < 2 || this.crackle(color) > 0) return;
    const { deep, main } = this.framePalette(color);
    const leading = this.advantage === color ? this.level : 0;
    const time = this.calm ? 0 : this.tick;
    const glow: Palette = { ink: deep, deep, main, hot: main, core: main };
    const point = (s: number) => this.edge(s, Math.sin(s * 0.07 + time * 0.06) * (1 + leading * 0.5));
    let pulse: Point[] = [];
    const pulses = [pulse];
    for (let s = from; s < to; s += 3) {
      if (Math.sin(s * 0.035 - time * 0.05) > 0.75 - leading * 0.25) pulse.push(point(s));
      else if (pulse.length) pulses.push((pulse = []));
    }
    for (const stretch of pulses) drawBolt(this.rimCtx, stretch, glow, 2);
  }

  private routeCurrents() {
    const length = this.board * 4;
    const bottomEnd = (length / 2) * this.bottomShare;
    this.currents = [];
    const run = (color: Color, from: number, to: number) => {
      if (to - from < 2) return;
      const crackle = this.crackle(color);
      if (!crackle) return;
      const palette = this.framePalette(color);
      const level = this.advantage === color ? this.level : 0;
      const wander = (1.5 + level * 1.5) * crackle;
      const path: Point[] = [];
      for (let s = from; s < to; s += 5) path.push(this.edge(s, random(-wander, wander)));
      path.push(this.edge(to, 0));
      this.currents.push({ path, palette, power: 1 + level });

      for (let arcs = [0.5, 1.5, 4][level] * crackle; arcs > 0; arcs--) {
        if (Math.random() > arcs) continue;
        const s = random(from, to);
        const sideways = this.onSide(s);
        // Sides have room to spare. Top and bottom stay short so arcs don't cover the clocks.
        const outwards = sideways ? random(0.2, 0.85) * this.margin : random(2, 5);
        const reach = Math.random() < 0.35 ? -random(0.15, 0.4) * this.unit : outwards;
        this.currents.push({
          path: jag(this.edge(s, 0), this.edge(s + random(-1, 1) * this.unit, reach), 0.35),
          palette,
          power: Math.max(1, level),
        });
      }
    };
    run(this.bottom, -bottomEnd, bottomEnd);
    run(other(this.bottom), bottomEnd, length - bottomEnd);

    // Where the two currents meet, they spit sparks.
    if (!this.currents.length || this.bottomShare > 0.97 || this.bottomShare < 0.03) return;
    for (const s of [bottomEnd, -bottomEnd]) {
      const [x, y] = this.edge(s, 0);
      for (const palette of [BLUE, RED]) {
        if (Math.random() < 0.5) this.sparks([x, y], palette, 1, 0.8);
      }
    }
  }

  /** A point on the board's edge, `s` pixels clockwise from the bottom centre, moved `out` pixels outwards. */
  private edge(s: number, out: number): Point {
    const { board, margin } = this;
    const total = board * 4;
    const along = (((s + board / 2) % total) + total) % total;
    const side = Math.floor(along / board) % 4;
    const d = along % board;
    if (side === 0) return [margin + board - d, margin + board + out];
    if (side === 1) return [margin - out, margin + board - d];
    if (side === 2) return [margin + d, margin - out];
    return [margin + board + out, margin + d];
  }

  private onSide(s: number) {
    const along = (((s + this.board / 2) % (this.board * 4)) + this.board * 4) % (this.board * 4);
    return Math.floor(along / this.board) % 2 === 1;
  }

  // ——— Combos ———

  private setCombo(count: number, at: Point) {
    const last = this.combo.count;
    this.combo = { count, hitAt: this.now };
    if (count >= 2) {
      const palette = this.comboPalette();
      this.bolt(this.comboCentre(), at, palette, Math.min(6, count), 260);
      this.fireball(at, palette, Math.min(5, count - 1));
      if (count >= 5) this.chain(at, palette, count - 3, 70);
    } else if (last >= 2 && this.roomy()) {
      // Broken: the counter drops off the board.
      const sprite = lettering(`x${last}`, this.font, this.comboWidth(), Math.round(this.unit * 1.2), RED, 0);
      const [x, y] = this.comboCentre();
      this.add(500, (t) => this.ctx.drawImage(sprite, Math.round(x - sprite.width / 2), Math.round(y + t * t * 4 * this.unit)));
    }
  }

  private comboPalette() {
    const order = [BLUE, GOLD, RED];
    const { count } = this.combo;
    // From five hits up it cycles through every colour.
    return count < 5 ? order[Math.max(0, count - 2)] : order[this.calm ? 1 : Math.floor(this.tick / 3) % 3];
  }

  roomy = () => this.room > this.unit * 1.1;
  private comboWidth = () => Math.round(this.room * 0.95);
  /** Beside the board, or else the top right corner, under the counter in the player's bar. */
  private comboCentre = (): Point =>
    this.roomy() ? [this.margin - this.room / 2, this.margin + this.board * 0.4] : [this.margin + this.board - this.unit, this.margin];

  private drawCombo() {
    const { count, hitAt } = this.combo;
    if (count < 2 || !this.roomy()) return;
    const [x, y] = this.comboCentre();
    const palette = this.comboPalette();
    const width = this.comboWidth();
    // Punches in big, then settles. Each hit settles a little bigger than the last.
    const punch = this.calm ? 0 : Math.max(0, 3 - Math.floor((this.now - hitAt) / 50));
    const height = Math.round(this.unit * (0.8 + Math.min(6, count) * 0.12 + punch * 0.3));
    const number = lettering(`x${count}`, this.font, width + punch * 6, height, palette, this.shine());
    const word = letteringBlock(comboWord(count), this.font, this.smallFont, width, Math.round(this.unit * 0.5), palette, this.shine());
    const jitter = () => (this.calm ? 0 : random(-1, 1) * Math.min(2, count / 3));
    this.ctx.drawImage(number, Math.round(x - number.width / 2 + jitter()), Math.round(y - number.height / 2 + jitter()));
    this.ctx.drawImage(word, Math.round(x - word.width / 2), Math.round(y + number.height / 2 - 3));
    if (!this.calm && Math.random() < count * 0.08) {
      const angle = random(0, Math.PI * 2);
      const reach = this.unit * random(0.6, 1.2);
      drawBolt(this.ctx, jag([x, y], [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach], 0.4), palette, 1);
    }
  }

  /** Brackets locked on to a blundered piece, closing in and out. */
  private drawTarget(square: string) {
    const pulse = this.calm ? 0 : Math.floor(this.tick / 4) % 3;
    this.drawBrackets(this.centre(square), Math.round(this.unit * 0.5) + pulse, Math.round(this.unit * 0.28));
  }

  /** Puzzle time: the whole board framed, like a camera looking for the shot. */
  private drawViewfinder() {
    const pulse = this.calm ? 0 : Math.floor(this.tick / 4) % 3;
    const middle = this.margin + this.board / 2;
    this.drawBrackets([middle, middle], Math.round(this.board / 2 + this.unit * 0.15) + pulse, Math.round(this.unit * 0.9));
  }

  private drawBrackets([x, y]: Point, r: number, arm: number) {
    for (const [size, color] of [[4, GOLD.ink], [2, GOLD.hot]] as const) {
      this.ctx.fillStyle = color;
      const grow = (size - 2) / 2;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const cx = Math.round(x + sx * r);
          const cy = Math.round(y + sy * r);
          this.ctx.fillRect(Math.min(cx, cx - sx * arm) - grow, cy - grow, arm + size - 1, size);
          this.ctx.fillRect(cx - grow, Math.min(cy, cy - sy * arm) - grow, size, arm + size - 1);
        }
      }
    }
  }

  // ——— Building blocks ———

  private centre(square: string): Point {
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]) - 1;
    const [x, y] = this.bottom === "white" ? [file, 7 - rank] : [7 - file, rank];
    return [this.margin + (x + 0.5) * this.unit, this.margin + (y + 0.5) * this.unit];
  }

  /** A sacrifice: a column of light straight up from the square, a halo floating off it, and motes rising. */
  private ascend([x, y]: Point, size: number) {
    const motes = Array.from({ length: 6 + size * 4 }, () => ({ dx: random(-0.45, 0.45), speed: random(1, 3), delay: random(0, 0.3) }));
    this.add(800 + size * 150, (t) => {
      const top = this.margin + this.board * this.view.y;
      const half = Math.max(1, Math.round(this.unit * (0.12 + 0.08 * size) * (t < 0.12 ? t / 0.12 : 1 - t)));
      // Pixel art has no see-through, so the outer glow is every other line.
      this.ctx.fillStyle = GOLD.main;
      for (let row = Math.round(top) + (this.tick % 2); row < y; row += 2) this.ctx.fillRect(Math.round(x - half), row, half * 2, 1);
      const core = Math.max(1, Math.round(half / 3));
      this.ctx.fillStyle = GOLD.core;
      this.ctx.fillRect(Math.round(x - core), Math.round(top), core * 2, Math.round(y - top));
      const haloY = y - this.unit * (0.55 + t * 1.3);
      this.ctx.fillStyle = t < 0.7 ? GOLD.hot : GOLD.main;
      for (let i = 0; i < 28; i++) {
        const angle = (i / 28) * Math.PI * 2;
        this.ctx.fillRect(Math.round(x + Math.cos(angle) * this.unit * 0.36), Math.round(haloY + Math.sin(angle) * this.unit * 0.1), 2, 1);
      }
      if (this.calm) return;
      for (const { dx, speed, delay } of motes) {
        const age = t - delay;
        if (age <= 0) continue;
        this.ctx.fillStyle = age < 0.3 ? GOLD.core : GOLD.hot;
        this.ctx.fillRect(Math.round(x + dx * this.unit), Math.round(y - age * speed * this.unit * 2), 1, 2);
      }
    });
  }

  private corners(): Point[] {
    const end = this.canvas.width;
    return [[0, 0], [end, 0], [0, end], [end, end]];
  }

  private bolt(from: Point, to: Point, palette: Palette, power: number, lifeMs: number, delayMs = 0) {
    if (this.calm) return;
    this.add(lifeMs, (t) => drawLightning(this.ctx, from, to, palette, Math.max(1, Math.round(power * (1 - t * 0.7)))), delayMs);
  }

  /** Lightning from above the board. */
  private strike(to: Point, palette: Palette, power: number, delayMs = 0) {
    this.bolt([to[0] + random(-2, 2) * this.unit, 0], to, palette, power, 280, delayMs);
  }

  private forks(from: Point, palette: Palette, count: number, delayMs = 0) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + random(-0.4, 0.4);
      const reach = random(1.2, 3) * this.unit;
      this.bolt(from, [from[0] + Math.cos(angle) * reach, from[1] + Math.sin(angle) * reach], palette, 2, random(200, 420), delayMs);
    }
  }

  private ring(at: Point, palette: Palette, squares: number, delayMs = 0) {
    this.add(320, (t) => {
      const radius = squares * this.unit * (1 - (1 - t) ** 2);
      const wander = this.calm ? 0 : 2.5;
      const path = Array.from({ length: 19 }, (_, i): Point => {
        const angle = ((i % 18) / 18) * Math.PI * 2;
        const r = radius + (i % 18 ? random(-wander, wander) : 0);
        return [at[0] + Math.cos(angle) * r, at[1] + Math.sin(angle) * r];
      });
      drawBolt(this.ctx, path, palette, t < 0.5 ? 3 : 1);
    }, delayMs);
  }

  private sparks(at: Point, palette: Palette, count: number, speed: number, delayMs = 0) {
    if (this.calm) return;
    const bits = Array.from({ length: count }, () => {
      const angle = random(0, Math.PI * 2);
      const velocity = random(0.4, 1.6) * speed * this.unit;
      return { vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity - speed * this.unit * 0.6, size: pick([1, 1, 2]) };
    });
    this.add(random(350, 550), (t) => {
      this.ctx.fillStyle = t < 0.3 ? palette.core : t < 0.6 ? palette.hot : palette.main;
      for (const { vx, vy, size } of bits) {
        this.ctx.fillRect(Math.round(at[0] + vx * t), Math.round(at[1] + vy * t + 2.2 * this.unit * speed * t * t), size, size);
      }
    }, delayMs);
  }

  /** Puffs that cycle from white-hot to smoke, like sprite explosions did. */
  private fireball(at: Point, palette: Palette, intensity: number, delayMs = 0) {
    if (this.calm) return;
    const heat = [palette.core, "#ffe14d", "#ff8a1f", palette.main, palette.deep, palette.ink];
    for (let i = 0; i < 4 + intensity * 2; i++) {
      const spread = i === 0 ? 0 : 0.35 + intensity * 0.17;
      const x = at[0] + random(-spread, spread) * this.unit;
      const y = at[1] + random(-spread, spread) * this.unit;
      const size = random(0.35, 0.55 + intensity * 0.06) * this.unit;
      this.add(380, (t) => {
        const radius = size * Math.min(1, 0.4 + t * 2) * (t > 0.6 ? 1 - (t - 0.6) * 2 : 1);
        const stage = Math.min(heat.length - 2, Math.floor(t * (heat.length - 1)));
        drawDisc(this.ctx, x, y - t * 0.4 * this.unit, radius, heat[stage + 1]);
        drawDisc(this.ctx, x, y - t * 0.4 * this.unit, radius * 0.6, heat[stage]);
      }, delayMs + i * 35);
    }
    this.sparks(at, palette, 14 + intensity * 9, 1.4 + intensity * 0.35, delayMs);
    this.ring(at, palette, 1.2 + intensity * 0.5, delayMs);
  }

  /** Explosions that arc from square to square. */
  private chain(from: Point, palette: Palette, count: number, gapMs: number, delayMs = 0) {
    let last = from;
    for (let i = 0; i < count; i++) {
      const next: Point = [this.margin + random(0.5, 7.5) * this.unit, this.margin + random(0.5, 7.5) * this.unit];
      this.bolt(last, next, palette, 3, 220, delayMs + i * gapMs);
      this.fireball(next, palette, 1, delayMs + i * gapMs + 60);
      last = next;
    }
  }

  /** The blundered piece's square splits open, with current in the cracks. */
  private fissure(at: Point, palette: Palette) {
    const arms = Array.from({ length: 7 }, (_, i) => {
      const angle = (i / 7) * Math.PI * 2 + random(-0.3, 0.3);
      const reach = random(0.7, 1.5) * this.unit;
      return jag(at, [at[0] + Math.cos(angle) * reach, at[1] + Math.sin(angle) * reach], 0.3);
    });
    this.add(750, (t) => {
      for (const arm of arms) {
        const grown = arm.slice(0, Math.max(2, Math.ceil(arm.length * Math.min(1, t * 5))));
        drawBolt(this.ctx, grown, palette, t < 0.6 ? 2 : 1);
      }
    });
  }

  private cage(square: string, palette: Palette, lifeMs: number, delayMs = 0) {
    this.add(lifeMs, () => this.drawCage(square, palette), delayMs);
  }

  private drawCage(square: string, palette: Palette) {
    const [x, y] = this.centre(square);
    const r = this.unit * 0.5;
    const corners: Point[] = [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]];
    corners.forEach((corner, i) => {
      const next = corners[(i + 1) % 4];
      drawBolt(this.ctx, this.calm ? [corner, next] : jag(corner, next, 0.16), palette, 1);
    });
  }

  private flash(color: string) {
    const now = performance.now();
    if (this.calm || now - this.lastFlash < MIN_FLASH_GAP_MS) return;
    this.lastFlash = now;
    this.add(70, () => drawDither(this.ctx, this.margin, this.margin, this.board, color));
  }

  // ——— Lettering ———

  private shine = () => (this.calm ? 0 : Math.floor(this.tick / 2) % SHINE_FRAMES);

  private shout(text: string, palette: Palette, [x, y]: Point, scale: number) {
    const width = Math.round(this.board * Math.max(0.45, 0.6 * scale));
    const height = Math.round(this.unit * 1.3 * scale);
    // Longer ones take longer to read.
    this.add(850 + Math.max(0, text.length - 8) * 30, (t) => {
      if (t > 0.8 && this.tick % 2) return;
      const sprite = letteringBlock(text, this.font, this.smallFont, width, height, palette, this.shine());
      const start = this.margin + this.board * this.view.x;
      const left = Math.max(start, Math.min(start + this.board * this.view.size - sprite.width, x - sprite.width / 2));
      // Above the action, or below it on the top ranks.
      const above = y - this.margin > this.unit * 2;
      const rise = this.unit * (0.7 + 0.6 * (1 - (1 - Math.min(1, t * 3)) ** 3));
      const top = Math.max(0, above ? y - rise - sprite.height : y + rise);
      const wobble = this.calm ? 0 : 5 * Math.max(0, 1 - t * 5);
      drawWobbled(this.ctx, sprite, left, top, (row) => Math.sin(row * 0.8 + this.tick) * wobble);
    });
  }

  private showBanner(text: string, palette: Palette, last: boolean, lifeMs: number) {
    const lines = text.split(" ");
    this.banner = {
      startsAt: performance.now(),
      lifeMs: last ? 2_400 : lifeMs,
      draw: (t) => {
        // FATALITY cycles through both players' colours.
        const colors = last && !this.calm && Math.floor(this.tick / 5) % 2 ? (palette === BLUE ? RED : BLUE) : palette;
        // Zoomed in, the outline needs a margin so nothing is cut off.
        const shown = this.view === WHOLE_BOARD ? 1 : this.view.size * 0.9;
        const width = Math.round(this.board * shown);
        const height = Math.round(this.unit * 2 * this.view.size);
        const centerX = this.margin + this.board * (this.view.x + this.view.size / 2);
        const centerY = this.margin + this.board * (this.view.y + this.view.size / 2);
        const sprites = lines.map((line) => lettering(line, this.font, width, height, colors, this.shine()));
        const total = sprites.reduce((sum, sprite) => sum + sprite.height, 0);
        const enter = Math.max(0, 1 - t * (last ? 7 : 4));
        const leave = Math.max(0, (t - 0.85) / 0.15);
        const wave = this.calm ? 0 : (enter + leave) ** 2 * width * 0.9 + 1;
        let top = centerY - total / 2;
        const middle = top + total / 2;
        if (!this.calm) {
          for (const dir of [-1, 1]) {
            const reach = (width / 2) * random(0.8, 1.1);
            drawLightning(this.ctx, [centerX, middle], [centerX + dir * reach, middle + random(-2, 2) * this.unit], palette, 3);
          }
        }
        for (const sprite of sprites) {
          const left = centerX - sprite.width / 2;
          drawWobbled(this.ctx, sprite, left, top, (row) => Math.sin(row * 0.35 + this.tick * 0.5) * wave);
          top += sprite.height;
        }
      },
    };
  }
}
