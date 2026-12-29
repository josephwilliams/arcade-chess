import { seeded } from "./random";

export const BOT_SIZE = 24;
export type Mood = "float" | "dance" | "panic" | "laugh" | "cry" | "sleep";

const INK = "#0a0a1c";

export interface Look {
  /** Everything about a robot comes from this number, apart from what it's wearing. It picks a goo's colours. */
  bot: number;
  /** Which goo a player is. Without one, it's a robot, like every bot. */
  goo?: string | null;
  /** What floats inside a goo. A pawn until they've earned another. */
  piece?: string | null;
  hat?: string | null;
  dance?: string | null;
  /** Wins in a row. From two up, it burns. */
  streak?: number;
}

/** The colour of a winning streak, or null before it catches fire. Every colour is cooler than the last. */
export function streakColor(streak: number): [outer: string, inner: string] | null {
  if (streak < 2) return null;
  if (streak < 4) return ["#ff8a1f", "#ffe14d"];
  if (streak < 6) return ["#ff2d55", "#ffa24d"];
  if (streak < 8) return ["#1f8bff", "#9ff0ff"];
  if (streak < 10) return ["#a33bff", "#ffa6ff"];
  return ["#1fdd4b", "#f2ff66"];
}

/** A robot's body colour, the same first choices `drawBot` makes from its seed. */
export function robotBody(seed: number): string {
  const { int } = seeded(seed);
  const hue = int(0, 359);
  int(90, 270);
  return `hsl(${hue} ${int(60, 95)}% ${int(52, 66)}%)`;
}

/** Draws one frame of a bot. */
export function drawBot(ctx: CanvasRenderingContext2D, { bot: seed, hat: worn, dance, streak = 0 }: Look, tick: number, mood: Mood) {
  const { int, pick, chance } = seeded(seed);
  const pixels = new Map<number, string>();
  const put = (x: number, y: number, color: string, w = 1, h = 1) => {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const px = x + dx;
        const py = y + dy;
        if (px > 0 && py > 0 && px < BOT_SIZE - 1 && py < BOT_SIZE - 1) pixels.set(py * BOT_SIZE + px, color);
      }
    }
  };

  // Every choice is made up front and in order, so a bot looks the same in every mood.
  const hue = int(0, 359);
  const accentHue = (hue + int(90, 270)) % 360;
  const body = `hsl(${hue} ${int(60, 95)}% ${int(52, 66)}%)`;
  const shade = `hsl(${hue} 60% 36%)`;
  const light = `hsl(${hue} 95% 82%)`;
  const accent = `hsl(${accentHue} 90% 60%)`;
  const halfWidth = int(3, 6);
  const height = int(6, 9);
  const shape = pick(["box", "round", "dome", "wide", "jelly"]);
  const eyes = pick(["square", "tall", "visor", "cyclops", "triple", "tiny", "angry", "sleepy"]);
  const mouth = pick(["none", "line", "teeth", "grin", "oh", "tongue"]);
  const bornWith = pick(["antenna", "antennae", "ears", "horns", "propeller", "crown", "mohawk", "tophat", "bulb", "sprout", "halo", "dish"]);
  const arms = pick(["stubs", "noodles", "claws", "flippers", "up"]);
  const legs = pick(["two", "three", "four", "wheels", "rocket", "spring"]);
  const belly = pick(["none", "stripes", "dots", "heart", "bolt", "screen"]);
  const hat = worn ?? bornWith;
  const tempo = int(2, 4);
  const blinkAt = int(0, 24);
  const cheeks = chance(0.35);

  const dancing = mood === "dance";
  const step = Math.floor(tick / (mood === "panic" || mood === "laugh" ? 1 : tempo));
  const beat = step % 4;
  const still = mood === "sleep" || mood === "cry";
  const bounce = still ? 0 : mood === "float" ? [0, 0, 1, 1][beat] : [0, 1, 0, 1][beat];
  const sways = dancing && !["spin", "moonwalk", "worm", "levitate"].includes(dance ?? "");
  const sway = sways ? [-2, 0, 2, 0][beat] : mood === "panic" ? [-1, 1, -1, 1][beat] : 0;
  const armsUp = dancing ? beat % 2 === 0 : mood === "panic" || mood === "laugh" || (arms === "up" && !still);

  const cx = 12 + sway;
  const ground = 22;
  const legHeight = legs === "rocket" ? 4 : 3;
  const top = ground - legHeight - height - bounce + (legs === "rocket" ? -1 : 0);
  const left = cx - halfWidth;
  const width = halfWidth * 2;
  const bottom = top + height;

  // Legs stay planted while the body bounces.
  const leg = (x: number, i: number) => {
    const lifted = mood !== "float" && (beat + i) % 2 === 0 ? 1 : 0;
    put(x, bottom, shade, 1, ground - bottom - lifted);
    put(x - (lifted ? 1 : 0), ground - 1 - lifted, accent, 2);
  };
  if (legs === "two") [left + 1, left + width - 2].forEach(leg);
  if (legs === "three") [left, cx - 1, left + width - 1].forEach(leg);
  if (legs === "four") [left, left + 2, left + width - 3, left + width - 1].forEach(leg);
  if (legs === "wheels") {
    put(left, bottom, shade, width, ground - bottom - 1);
    for (let x = left; x < left + width; x += 3) put(x, ground - 2, (x + tick) % 2 ? accent : light, 2, 2);
  }
  if (legs === "rocket") {
    put(cx - 2, bottom, shade, 4);
    const flame = 1 + ((tick + beat) % 3);
    put(cx - 1, bottom + 1, "#ffd400", 2, flame);
    put(cx - 1, bottom + 1 + flame, "#ff5a1f", 2);
  }
  if (legs === "spring") for (let y = bottom; y < ground; y++) put(cx - 2 + (y % 2), y, y % 2 ? accent : shade, 3);

  // Body
  for (let y = 0; y < height; y++) {
    let inset = 0;
    if (shape === "round" && (y === 0 || y === height - 1)) inset = 1;
    if (shape === "dome") inset = Math.max(0, 2 - y);
    if (shape === "wide") inset = y < height / 2 ? 1 : 0;
    if (shape === "jelly" && y === height - 1) inset = (tick >> 1) % 2;
    put(left + inset, top + y, y === 0 ? light : y === height - 1 ? shade : body, width - inset * 2);
  }

  // Arms
  const armY = top + Math.floor(height / 2);
  for (const side of [-1, 1]) {
    const x = side < 0 ? left - 1 : left + width;
    const raised = armsUp !== (side > 0 && dancing);
    if (arms === "flippers") put(side < 0 ? x - 1 : x, armY + (raised ? -2 : 0), accent, 2, 3);
    else if (arms === "stubs") put(x, armY + (raised ? -1 : 0), shade, 1, 2);
    else {
      const reach = arms === "noodles" ? 3 : 2;
      for (let i = 0; i < reach; i++) put(x + side * i, armY + (raised ? -i : i > 0 ? 1 : 0), shade);
      if (arms !== "noodles") put(x + side * reach, armY + (raised ? -reach : 0), accent, 1, 2);
    }
  }

  // Face
  const eyeY = top + 2;
  const gap = halfWidth > 3 ? 2 : 1;
  const blink = mood === "sleep" || mood === "laugh" || (mood !== "panic" && tick % 26 === blinkAt);
  const eye = (x: number, w: number, h: number) => {
    if (blink) return put(x, eyeY + h - 1, INK, w);
    put(x, eyeY, "#ffffff", w, h);
    const look = mood === "panic" ? tick % 2 : w > 2 ? 1 : 0;
    put(x + Math.min(w - 1, look), eyeY + (h > 1 ? 1 : 0), INK, 1, Math.max(1, h - 1));
  };
  if (eyes === "visor") {
    put(left, eyeY, INK, width, 2);
    put(left + ((tick >> 1) % (width - 1)), eyeY, accent, 2);
  } else if (eyes === "cyclops") eye(cx - 2, 4, 3);
  else if (eyes === "triple") [cx - 3, cx - 1, cx + 1].forEach((x) => eye(x, 2, 2));
  else {
    const w = eyes === "tiny" ? 1 : 2;
    const h = eyes === "tall" ? 3 : eyes === "sleepy" ? 1 : 2;
    eye(cx - gap - w + 1, w, h);
    eye(cx + gap - 1, w, h);
    if (eyes === "angry") {
      put(cx - gap - w, eyeY - 1, INK, 2);
      put(cx + gap, eyeY - 1, INK, 2);
    }
  }
  const mouthY = Math.min(bottom - 2, eyeY + 3);
  if (mood === "panic" || mood === "cry") put(cx - 1, mouthY, INK, 2, 2);
  else if (mood === "laugh") put(cx - 2, mouthY - (beat % 2), INK, 4, 2);
  else if (mouth === "line") put(cx - 1, mouthY, INK, 3);
  else if (mouth === "teeth") [0, 1, 2, 3].forEach((i) => put(cx - 2 + i, mouthY, i % 2 ? INK : "#ffffff"));
  else if (mouth === "grin") {
    put(cx - 2, mouthY - 1, INK);
    put(cx + 1, mouthY - 1, INK);
    put(cx - 1, mouthY, INK, 2);
  } else if (mouth === "oh") put(cx - 1, mouthY, INK, 2, 1);
  else if (mouth === "tongue") {
    put(cx - 1, mouthY, INK, 3);
    put(cx + 1, mouthY + 1, "#ff5a8a");
  }
  if (cheeks) [left + 1, left + width - 2].forEach((x) => put(x, mouthY, "#ff8fb0"));

  // Belly
  const bellyY = mouthY + 1;
  if (bellyY < bottom - 1) {
    if (belly === "stripes") put(left, bellyY, accent, width);
    if (belly === "dots") for (let x = left + 1; x < left + width; x += 2) put(x, bellyY, accent);
    if (belly === "heart") put(cx - 1, bellyY, "#ff3b6b", 2);
    if (belly === "bolt") put(cx, bellyY, "#ffd400", 1, 2);
    if (belly === "screen") put(cx - 2, bellyY, tick % 4 < 2 ? "#5cff8d" : "#1c8f46", 4);
  }

  // Hat
  const tipOn = tick % 6 < 3;
  if (hat === "antenna") {
    put(cx, top - 3, shade, 1, 3);
    put(cx - (tipOn ? 1 : 0), top - 4, tipOn ? "#ffd400" : accent, tipOn ? 3 : 1);
  }
  if (hat === "antennae") for (const x of [left + 1, left + width - 2]) {
    put(x, top - 2, shade, 1, 2);
    put(x, top - 3, tipOn ? "#ffd400" : accent);
  }
  if (hat === "ears") for (const x of [left, left + width - 2]) put(x, top - 2, accent, 2, 2);
  if (hat === "horns") {
    put(left - 1, top - 2, "#fff3d0", 1, 2);
    put(left, top - 1, "#fff3d0");
    put(left + width, top - 2, "#fff3d0", 1, 2);
    put(left + width - 1, top - 1, "#fff3d0");
  }
  if (hat === "propeller") {
    put(cx - 2, top - 1, accent, 4);
    put(cx, top - 2, INK);
    const spin = [4, 2, 1, 2][tick % 4];
    put(cx - spin, top - 3, "#ff4d4d", spin);
    put(cx, top - 3, "#4dc3ff", spin);
  }
  if (hat === "crown") {
    put(cx - 3, top - 1, "#ffd400", 6);
    for (const x of [cx - 3, cx - 1, cx + 2]) put(x, top - 2, "#ffd400");
  }
  if (hat === "mohawk") for (let i = 0; i < 5; i++) put(cx - 2 + i, top - 1 - [1, 2, 3, 2, 1][i], i % 2 ? accent : "#ff4dd2", 1, [1, 2, 3, 2, 1][i]);
  if (hat === "tophat") {
    put(cx - 4, top - 1, "#2a2a4a", 8);
    put(cx - 2, top - 4, "#2a2a4a", 4, 3);
    put(cx - 2, top - 2, accent, 4);
  }
  if (hat === "bulb") {
    put(cx - 1, top - 1, shade, 2);
    put(cx - 2, top - 4, tipOn ? "#fff7a8" : "#b8a94a", 4, 3);
  }
  if (hat === "sprout") {
    put(cx, top - 2, "#2f9e44", 1, 2);
    put(cx - 2, top - 3, "#51cf66", 2);
    put(cx + 1, top - 3, "#51cf66", 2);
  }
  if (hat === "halo") put(cx - 3, top - 3 - (tick % 8 < 4 ? 1 : 0), "#ffe97a", 6);
  if (hat === "dish") {
    put(cx, top - 2, shade, 1, 2);
    const turn = tick % 8 < 4 ? -1 : 1;
    put(cx - 2, top - 4, "#d8dcf5", 5);
    put(cx + turn * 2, top - 3, "#d8dcf5");
  }

  drawWardrobeHat();

  // Whatever it feels
  if (mood === "cry") {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const fall = (tick + i * 4) % 12;
        put(cx + side * (halfWidth - 1) + (side * (fall >> 2)), eyeY + 2 + fall, "#6fd3ff");
      }
    }
  }
  if (mood === "sleep") {
    const rise = (tick >> 1) % 8;
    const x = Math.min(19, cx + halfWidth + (rise >> 1));
    const y = top - rise + 2;
    put(x, y, "#ffffff", 3);
    put(x + 1, y + 1, "#ffffff");
    put(x, y + 2, "#ffffff", 3);
  }

  // A dance moves the finished drawing about.
  const pose = dancing ? DANCE_POSES[dance ?? ""] : undefined;
  const posed = new Map<number, string>();
  for (const [index, color] of pixels) {
    let x = index % BOT_SIZE;
    let y = Math.floor(index / BOT_SIZE);
    if (pose) [x, y] = pose(x - 12, y, tick).map(Math.round) as [number, number];
    if (pose) x += 12;
    if (x > 0 && y > 0 && x < BOT_SIZE - 1 && y < BOT_SIZE - 1) posed.set(y * BOT_SIZE + x, dancing && dance === "disco" && color === body ? `hsl(${(tick * 40) % 360} 90% 60%)` : color);
  }

  ctx.clearRect(0, 0, BOT_SIZE, BOT_SIZE);
  const fire = streakColor(streak);
  if (fire) {
    // Flames lick up behind it, taller with every win.
    const tall = Math.min(17, 7 + streak);
    for (let x = 1; x < BOT_SIZE - 1; x++) {
      const edge = 1 - Math.abs(x - 12) / 13;
      const lick = tall * edge * (0.75 + 0.35 * Math.sin(x * 1.9 + tick * 0.9) * Math.cos(x * 0.7 - tick * 0.5)) + 3;
      ctx.fillStyle = fire[0];
      ctx.fillRect(x, Math.round(BOT_SIZE - lick), 1, Math.ceil(lick));
      ctx.fillStyle = fire[1];
      ctx.fillRect(x, Math.round(BOT_SIZE - lick * 0.55), 1, Math.ceil(lick * 0.55));
    }
  }
  // A dark outline round the lot makes any colour read on any background.
  ctx.fillStyle = INK;
  for (const index of posed.keys()) ctx.fillRect((index % BOT_SIZE) - 1, Math.floor(index / BOT_SIZE), 3, 1);
  for (const index of posed.keys()) ctx.fillRect(index % BOT_SIZE, Math.floor(index / BOT_SIZE) - 1, 1, 3);
  for (const [index, color] of posed) {
    ctx.fillStyle = color;
    ctx.fillRect(index % BOT_SIZE, Math.floor(index / BOT_SIZE), 1, 1);
  }

  /** Hats from the wardrobe, and a few only story characters have. */
  function drawWardrobeHat() {
    if (hat === "party") {
      for (let i = 0; i < 4; i++) put(cx - 2 + ((i + 1) >> 1), top - 1 - i, i % 2 ? "#ffd400" : "#ff4dd2", 4 - i);
      put(cx, top - 5, "#ffffff");
    }
    if (hat === "headphones") {
      put(left, top - 1, "#30304c", width);
      for (const x of [left - 2, left + width]) put(x, top + 1, "#ff5a8a", 2, 4);
      for (const x of [left - 1, left + width]) put(x, top - 1, "#30304c", 1, 2);
    }
    if (hat === "chef") {
      put(cx - 3, top - 2, "#d8dcf5", 6, 2);
      put(cx - 4, top - 5, "#ffffff", 8, 3);
    }
    if (hat === "cowboy") {
      put(left - 2, top - 1, "#8a5a2b", width + 4);
      put(cx - 3, top - 4, "#a8713a", 6, 3);
      put(cx - 3, top - 2, "#4a2c10", 6);
    }
    if (hat === "flatcap") {
      put(left, top - 3, "#5e5548", width, 2);
      put(left - 1, top - 1, "#3f382f", width + 3);
      put(left + width + 1, top - 1, "#dfe6f0");
    }
    if (hat === "pirate") {
      put(left - 1, top - 2, "#20203a", width + 2, 2);
      put(cx - 4, top - 4, "#20203a", 8, 2);
      put(cx - 1, top - 4, "#ffffff", 2, 2);
      put(cx - 1, top - 2, "#ffffff", 2);
    }
    if (hat === "wizard") {
      put(left - 1, top - 1, "#4b2fb8", width + 2);
      for (let i = 0; i < 6; i++) put(cx - 3 + (i >> 1), top - 2 - i, "#6a48e0", 6 - i);
      put(cx - 1, top - 3, "#ffd400");
      put(cx, top - 5, "#ffd400");
    }
    if (hat === "viking") {
      put(left, top - 2, "#9aa3b8", width, 2);
      put(cx - 2, top - 4, "#c3cad9", 4, 2);
      for (const side of [-1, 1]) {
        const x = side < 0 ? left - 1 : left + width;
        put(x, top - 3, "#fff3d0", 1, 2);
        put(x + side, top - 5, "#fff3d0", 1, 3);
      }
    }
    if (hat === "duck") {
      put(cx - 3, top - 3, "#ffe14d", 6, 3);
      put(cx, top - 6, "#ffe14d", 3, 3);
      put(cx + 3, top - 5, "#ff8a1f", 2);
      put(cx + 1, top - 5, INK);
    }
    if (hat === "clown") {
      for (const x of [left - 2, left + width - 1]) put(x, top - 1, tick % 8 < 4 ? "#ff4d4d" : "#ff8a1f", 3, 4);
      put(cx - 1, eyeY + 2, "#ff2d2d", 2, 2);
    }
    if (hat === "jester") {
      put(left, top - 2, "#8f2bd9", width, 2);
      for (const [x, color] of [[left - 2, "#ffd400"], [cx - 1, "#2bd98f"], [left + width, "#ffd400"]] as const) {
        put(x, top - 4, color, 2, 3);
        put(x, top - 5 + (tick % 4 < 2 ? 0 : 1), "#ffffff", 2);
      }
    }
    if (hat === "flames") for (let x = 0; x < width; x++) {
      const h = 2 + ((x * 5 + tick) % 4);
      put(left + x, top - h, "#ff5a1f", 1, h);
      put(left + x, top - Math.ceil(h / 2), "#ffd400", 1, Math.ceil(h / 2));
    }
    if (hat === "tinfoil") for (let i = 0; i < 4; i++) put(cx - 4 + i, top - 1 - i, (i + tick) % 5 ? "#c3cad9" : "#ffffff", 8 - i * 2);
    if (hat === "siren") {
      put(cx - 3, top - 1, "#30304c", 6);
      put(cx - 2, top - 3, tick % 6 < 3 ? "#ff2d2d" : "#5a1020", 2, 2);
      put(cx, top - 3, tick % 6 < 3 ? "#102060" : "#4d8dff", 2, 2);
    }
    if (hat === "ufo") {
      const y = top - 5 - (tick % 10 < 5 ? 1 : 0);
      put(cx - 2, y - 2, "#9ff0ff", 4, 2);
      put(cx - 5, y, "#9aa3b8", 10, 2);
      for (let i = 0; i < 4; i++) put(cx - 4 + i * 2 + (i > 1 ? 1 : 0), y + 1, (i + (tick >> 1)) % 2 ? "#ffd400" : "#5cff8d");
      if (tick % 4 < 2) put(cx - 1, y + 2, "#d8ffb0", 2, top - y - 2);
    }
    if (hat === "cube") {
      const y = top - 6 - (tick % 12 < 6 ? 1 : 0);
      put(cx - 2, y, "#5cff8d", 2, 2);
      put(cx + 1, y, "#5cff8d", 2, 2);
      put(cx - 2, y + 3, "#5cff8d", 2, 2);
      put(cx + 1, y + 3, "#5cff8d", 2, 2);
    }
    if (hat === "zugcrown") {
      put(cx - 4, top - 2, "#8f2bd9", 8, 2);
      for (const x of [cx - 4, cx - 1, cx + 2]) put(x, top - 5, "#c98bff", 2, 3);
      put(cx - 1, top - 2, "#5cff8d", 2);
    }
    if (hat === "dealer") {
      put(left, top - 1, "#20203a", width, 2);
      put(left - 1, top + 1, "#2fd98f", width + 3);
    }
    if (hat === "horse") {
      put(cx - 3, top - 4, "#a8713a", 5, 4);
      put(cx + 2, top - 3, "#d9a86c", 3, 2);
      for (const x of [cx - 2, cx + 1]) put(x, top - 6, "#8a5a2b", 1, 2);
      put(cx - 4, top - 5, "#4a2c10", 2, 5);
      put(cx, top - 3, INK);
    }
    if (hat === "jackpot") {
      const coin = [6, 4, 2, 4][(tick >> 1) % 4];
      put(cx - coin / 2, top - 7, "#ffd400", coin, 6);
      if (coin > 2) put(cx - 1, top - 6, "#8a6a00", 2, 4);
    }
    if (hat === "eyestalks") for (const x of [left + 1, left + width - 3]) {
      put(x, top - 4, body, 1, 4);
      put(x - 1, top - 6, "#ffffff", 3, 2);
      put(x - 1 + ((tick >> 2) % 3), top - 5, INK);
    }
    if (hat === "bun") {
      put(left, top - 1, "#d8dcf5", width, 2);
      put(cx - 2, top - 4, "#c3c7e6", 4, 3);
      put(cx - 4, top - 3, "#ff4d4d", 8);
    }
    if (hat === "cap") {
      put(left, top - 2, "#2f9e44", width, 2);
      put(left + width, top - 1, "#1c6b2c", 3);
    }
  }
}

/** Where each pixel goes. x is measured from the bot's middle; y 22 is the ground. */
export const DANCE_POSES: Record<string, (x: number, y: number, tick: number) => [number, number]> = {
  spin: (x, y, tick) => [x * Math.cos(tick * 0.5), y],
  headbang: (x, y, tick) => [x + (y < 16 ? Math.sin(tick * 0.9) * (16 - y) * 0.35 : 0), y + (y < 16 && Math.sin(tick * 0.9) > 0.6 ? 1 : 0)],
  moonwalk: (x, y, tick) => [x + Math.sin(tick * 0.15) * 6 + (22 - y) * 0.25 * Math.sign(Math.cos(tick * 0.15)), y],
  worm: (x, y, tick) => [x * 1.1, 22 - (22 - y) * 0.6 + Math.sin(x * 0.5 + tick * 0.6) * 2.4],
  levitate: (x, y, tick) => [x + Math.sin(tick * 0.2) * 1.5, y - 2 + Math.sin(tick * 0.25) * 2],
};
