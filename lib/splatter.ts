import { seeded } from "./random";

export const SPLATTER_SIZE = 24;
const SIZE = SPLATTER_SIZE;
/** Splatter pictures for the board, cut to a piece, are drawn this big: whole pixels of both the goo and the piece. */
const PICTURE = 48;

/** Fresh goo is bold; old goo is faint. */
export const splatterAlpha = (mess: number) => Math.min(1, 0.45 + mess * 0.55);

/** A pixel splash of goo across a square: blobs, drips and droplets. `mess` from 0 up sets how much; past 1 it keeps getting worse.
 *  Each blob keeps its place as `mess` changes, so wearing off shrinks the splash rather than moving it. */
export function drawSplatter(ctx: CanvasRenderingContext2D, color: string, mess: number, seed: number) {
  ctx.clearRect(0, 0, SIZE, SIZE);
  const dot = (x: number, y: number, fill = color) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, 1, 1);
  };
  const blobs = 2 + Math.round(mess * 6);
  for (let i = 0; i < blobs; i++) {
    const { int, chance } = seeded(seed * 131 + i);
    const [cx, cy] = [int(3, SIZE - 4), int(2, SIZE - 7)];
    const r = Math.min(int(1, 4), 1 + Math.round(mess * 2));
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const d = Math.hypot(x, y);
        // Ragged edges, so it reads as a splash and not a circle.
        if (d <= r - 0.5 || (d <= r + 0.5 && chance(0.5))) dot(cx + x, cy + y);
      }
    }
    // Goo runs down.
    if (chance(0.6)) for (let y = 0, drip = Math.min(int(1, 7), 1 + Math.round(mess * 5)); y < drip; y++) dot(cx + (i % 2 ? 1 : -1) * (r >> 1), cy + r + y);
    // A wet shine.
    if (r > 1) dot(cx - (r >> 1), cy - (r >> 1), "rgba(255 255 255 / 0.7)");
  }
  const { int } = seeded(seed * 131 - 1);
  for (let i = 0; i < Math.round(mess * 8); i++) dot(int(0, SIZE - 1), int(0, SIZE - 1));
}

const outlines = new Map<string, Promise<HTMLImageElement>>();
const pictures = new Map<string, Promise<string>>();

/** A piece's own picture, at a set size, so it can cut the goo to shape. */
function outline(piece: string) {
  if (!outlines.has(piece)) {
    outlines.set(
      piece,
      fetch(`/piece/${piece}.svg`)
        .then((response) => response.text())
        .then((svg) => {
          const image = new Image();
          image.src = `data:image/svg+xml,${encodeURIComponent(svg.replace("<svg ", `<svg width="${PICTURE}" height="${PICTURE}" `))}`;
          return image.decode().then(() => image);
        }),
    );
  }
  return outlines.get(piece)!;
}

/** Goo splashed over a piece, cut to its outline, as a picture to lay over it. `piece` names its picture, such as "wN". */
export function splatterPicture(piece: string, color: string, mess: number, seed: number): Promise<string> {
  const key = `${piece} ${color} ${mess} ${seed}`;
  if (!pictures.has(key)) {
    pictures.set(
      key,
      outline(piece).then((shape) => {
        const splash = document.createElement("canvas");
        splash.width = splash.height = SIZE;
        drawSplatter(splash.getContext("2d")!, color, mess, seed);
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = PICTURE;
        const ctx = canvas.getContext("2d")!;
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = splatterAlpha(mess);
        ctx.drawImage(splash, 0, 0, PICTURE, PICTURE);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "destination-in";
        ctx.drawImage(shape, 0, 0, PICTURE, PICTURE);
        return canvas.toDataURL();
      }),
    );
  }
  return pictures.get(key)!;
}
