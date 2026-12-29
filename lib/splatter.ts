import { seeded } from "./random";

export const SPLATTER_SIZE = 24;
const SIZE = SPLATTER_SIZE;

/** A pixel splash of goo across a square: blobs, drips and droplets. `mess` from 0 up sets how much; past 1 it keeps getting worse. */
export function drawSplatter(ctx: CanvasRenderingContext2D, color: string, mess: number, seed: number) {
  ctx.clearRect(0, 0, SIZE, SIZE);
  const { int, chance } = seeded(seed);
  const dot = (x: number, y: number, fill = color) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, 1, 1);
  };
  const blobs = 2 + Math.round(mess * 6);
  for (let i = 0; i < blobs; i++) {
    const [cx, cy] = [int(3, SIZE - 4), int(2, SIZE - 7)];
    const r = int(1, 2 + Math.round(mess * 2));
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const d = Math.hypot(x, y);
        // Ragged edges, so it reads as a splash and not a circle.
        if (d <= r - 0.5 || (d <= r + 0.5 && chance(0.5))) dot(cx + x, cy + y);
      }
    }
    // Goo runs down.
    if (chance(0.6)) for (let y = 0, drip = int(1, 2 + Math.round(mess * 5)); y < drip; y++) dot(cx + (i % 2 ? 1 : -1) * (r >> 1), cy + r + y);
    // A wet shine.
    if (r > 1) dot(cx - (r >> 1), cy - (r >> 1), "rgba(255 255 255 / 0.7)");
  }
  for (let i = 0; i < Math.round(mess * 8); i++) dot(int(0, SIZE - 1), int(0, SIZE - 1));
}
