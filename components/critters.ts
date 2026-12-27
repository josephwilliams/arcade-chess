import type { Palette } from "./pixel";

/** Pig pink and octopus violet, for their shouts. */
export const PINK: Palette = { ink: "#2b0418", deep: "#c2185b", main: "#ff5fa2", hot: "#ffb3d1", core: "#fff0f6" };
export const VIOLET: Palette = { ink: "#1a0633", deep: "#5b1fd1", main: "#a259ff", hot: "#d9b8ff", core: "#f6efff" };

const COLORS: Record<string, string> = {
  k: "#1a0714",
  w: "#ffffff",
  // Pig
  p: "#ff8fb1",
  l: "#ffc6d8",
  s: "#d9608a",
  n: "#e2557f",
  // Octopus
  o: "#a259ff",
  O: "#d4b0ff",
  d: "#6a2bc4",
};

/** Side on, facing right: ear up, snout out, curly tail. */
const PIG = [
  "..........kk....",
  "...kkkkkkkspk...",
  "..kllllllllpk...",
  ".kllpppppppppkk.",
  "kkpppppppppkpnnk",
  "k.kpppppppppknwk",
  "kk.kpppppppppnnk",
  "..kspppppppppkk.",
  "..kssssssssssk..",
  "..kpkpk..kpkpk..",
  "..kkkkk..kkkkk..",
];

/** Head on, big eyes. The arms are drawn as they reach. */
const OCTOPUS = [
  "....kkkkkk....",
  "..kkOOooookk..",
  ".kOOOooooooodk",
  ".kOoooooooodk.",
  "kooooooooooodk",
  "kowwkooowwkodk",
  "kowkkooowkkodk",
  "kooooooooooodk",
  ".kdooookooodk.",
  "..kddooooddk..",
  "..kokokokokk..",
];

const sprites = new Map<string[], HTMLCanvasElement>();
function sprite(rows: string[]): HTMLCanvasElement {
  let made = sprites.get(rows);
  if (made) return made;
  made = document.createElement("canvas");
  made.width = rows[0].length;
  made.height = rows.length;
  const ctx = made.getContext("2d")!;
  rows.forEach((row, y) => [...row].forEach((char, x) => {
    if (!COLORS[char]) return;
    ctx.fillStyle = COLORS[char];
    ctx.fillRect(x, y, 1, 1);
  }));
  sprites.set(rows, made);
  return made;
}

/** Draws one, `size` pixels wide and centred on x, y, without smoothing its pixels. */
function drawCentred(ctx: CanvasRenderingContext2D, rows: string[], x: number, y: number, size: number, flip = false) {
  const image = sprite(rows);
  const width = Math.round(size);
  const height = Math.round((size * image.height) / image.width);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x), Math.round(y));
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(image, -Math.round(width / 2), -Math.round(height / 2), width, height);
  ctx.restore();
}

export const drawPig = (ctx: CanvasRenderingContext2D, x: number, y: number, size: number, flip: boolean) => drawCentred(ctx, PIG, x, y, size, flip);
export const drawOctopusHead = (ctx: CanvasRenderingContext2D, x: number, y: number, size: number) => drawCentred(ctx, OCTOPUS, x, y, size);
export const OCTOPUS_COLORS = { ink: COLORS.k, arm: COLORS.o, sucker: COLORS.O };
