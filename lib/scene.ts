import type { Place } from "@/shared/story";
import { seeded } from "./random";

export const SCENE = { width: 160, height: 90 };

interface Style {
  /** Sky, top to bottom. */
  sky: string[];
  ground: string;
  far: "city" | "hills" | "stars" | "panels";
}

const STYLES: Record<Place, Style> = {
  arcade: { sky: ["#120a2e", "#2a1152", "#4b1a6b"], ground: "#1a0f33", far: "panels" },
  shop: { sky: ["#1d1030", "#3a1c3f", "#5e2d3d"], ground: "#3d2416", far: "panels" },
  tower: { sky: ["#070b2a", "#101a52", "#283a8a"], ground: "#0c1030", far: "city" },
  street: { sky: ["#0a0a24", "#1d1440", "#47204f"], ground: "#1c1c2c", far: "city" },
  farm: { sky: ["#0b1030", "#1c2a5c", "#3f5a7a"], ground: "#4a3d12", far: "hills" },
  highway: { sky: ["#160a2c", "#4b1746", "#c2473b"], ground: "#24222e", far: "hills" },
  lab: { sky: ["#0a1c22", "#103238", "#17494a"], ground: "#1b2b30", far: "panels" },
  base: { sky: ["#0d1022", "#2a2440", "#6b4a3d"], ground: "#5a4022", far: "hills" },
  dock: { sky: ["#050a20", "#0c2148", "#1c4a73"], ground: "#0b2a4a", far: "city" },
  ship: { sky: ["#07130f", "#0d2b22", "#14493a"], ground: "#0f3328", far: "stars" },
  throne: { sky: ["#12041f", "#2e0b4a", "#5b1680"], ground: "#2b0d40", far: "stars" },
  casino: { sky: ["#2a0614", "#5a0f28", "#8a1c3a"], ground: "#0f4a2c", far: "panels" },
  jail: { sky: ["#10131c", "#1c2230", "#2a3242"], ground: "#222836", far: "panels" },
  vault: { sky: ["#140d02", "#3a2806", "#7a5610"], ground: "#4a3408", far: "stars" },
};

/** Draws one frame of a story backdrop. */
export function drawScene(ctx: CanvasRenderingContext2D, place: Place, tick: number) {
  const { width: w, height: h } = SCENE;
  const { sky, ground, far } = STYLES[place];
  const { int, pick, chance } = seeded(place.length * 977 + place.charCodeAt(0));
  const rect = (x: number, y: number, width: number, height: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), width, height);
  };
  const horizon = 62;
  const on = (period: number, offset = 0) => (tick + offset) % period < period / 2;

  // Bands of sky with a dithered edge between them
  const band = horizon / sky.length;
  sky.forEach((color, i) => {
    rect(0, i * band, w, band + 1, color);
    if (i) for (let x = i % 2; x < w; x += 2) rect(x, i * band - 1, 1, 1, color);
  });

  if (far !== "panels") {
    for (let i = 0; i < 46; i++) {
      const x = int(0, w - 1);
      const y = int(0, 40);
      if (chance(0.8) || on(20, i * 3)) rect(x, y, 1, 1, i % 5 ? "#ffffff" : "#ffe9a0");
    }
  }
  if (far === "city") {
    for (let x = 0; x < w; ) {
      const width = int(8, 18);
      const height = int(14, 44);
      rect(x, horizon - height, width, height, pick(["#0d0f2b", "#131642", "#0a0c22"]));
      for (let wy = horizon - height + 3; wy < horizon - 3; wy += 4) {
        for (let wx = x + 2; wx < x + width - 2; wx += 3) if (chance(0.45)) rect(wx, wy, 1, 2, on(60, wx * 7 + wy * 3) ? "#ffd86b" : "#8a6a2a");
      }
      x += width + int(0, 2);
    }
  }
  if (far === "hills") {
    for (let x = 0; x < w; x++) {
      const height = 10 + Math.round(6 * Math.sin(x * 0.05 + 1) + 3 * Math.sin(x * 0.13));
      rect(x, horizon - height, 1, height, "#15152e");
    }
  }
  if (far === "panels") {
    for (let x = 0; x < w; x += 20) {
      rect(x, 0, 1, horizon, "#00000055");
      rect(x + 1, 0, 1, horizon, "#ffffff10");
    }
  }
  rect(0, horizon, w, h - horizon, ground);
  for (let y = horizon; y < h; y += 4) rect(0, y, w, 1, "#00000030");

  const saucer = (x: number, y: number, size: number, beam = 0) => {
    if (beam) for (let i = 0; i < beam; i += 2) rect(x - size / 4 - i * 0.18, y + size * 0.2 + i, size / 2 + i * 0.36, 1, on(4, i) ? "#c8ffb088" : "#c8ffb044");
    rect(x - size * 0.22, y - size * 0.22, size * 0.44, size * 0.2, "#9ff0ff");
    rect(x - size * 0.5, y, size, size * 0.14, "#9aa3b8");
    rect(x - size * 0.34, y - size * 0.07, size * 0.68, size * 0.28, "#c3cad9");
    for (let i = 0; i < 5; i++) rect(x - size * 0.4 + i * size * 0.19, y + size * 0.05, 2, 2, on(8, i * 2) ? "#ffd400" : "#ff4d4d");
  };
  const drift = Math.sin(tick * 0.06) * 3;

  if (place === "arcade") {
    for (let i = 0; i < 5; i++) {
      const x = 6 + i * 32;
      rect(x, 26, 20, 38, ["#e3173a", "#1f6bff", "#ffd400", "#2f9e44", "#a33bff"][i]);
      rect(x + 3, 31, 14, 11, "#050510");
      for (let p = 0; p < 6; p++) rect(x + 4 + ((p * 5 + tick + i) % 12), 32 + ((p * 3 + (tick >> 1)) % 9), 1, 1, "#5cff8d");
      rect(x + 4, 46, 3, 2, "#ffffff");
      rect(x + 12, 46, 2, 2, "#ff4d4d");
    }
    rect(44, 6, 72, 12, on(16) ? "#ff4dd2" : "#7a1f63");
    for (let i = 0; i < 8; i++) rect(48 + i * 8, 9, 5, 6, i % 2 ? "#ffd400" : "#ffffff");
  }
  if (place === "shop") {
    for (let shelf = 0; shelf < 3; shelf++) {
      rect(8, 18 + shelf * 15, 144, 2, "#2a160d");
      for (let i = 0; i < 12; i++) rect(12 + i * 12, 18 + shelf * 15 - int(4, 9), int(4, 8), 9, pick(["#c3cad9", "#ffd400", "#a8713a", "#5a8fff", "#ff5a8a"]));
    }
    rect(64, 4, 32, 9, on(20) ? "#ffd400" : "#8a6a00");
    for (const x of [72, 80, 88]) rect(x - 1, 6, 3, 3, "#2a160d");
  }
  if (place === "tower") {
    for (let y = 14; y < horizon; y += 2) rect(112 - (y - 14) * 0.18, y, 1 + (y - 14) * 0.36, 1, y % 6 < 2 ? "#e3173a" : "#c3cad9");
    for (let r = 1; r < 4; r++) if ((tick >> 2) % 4 >= r) for (const side of [-1, 1]) rect(112 + side * r * 5, 12 - r, 1, 3 + r * 2, "#7df9ff");
    saucer(34 + drift, 16, 18);
  }
  if (place === "street") {
    rect(0, 74, w, 2, "#ffd40055");
    rect(96, 54, 34, 10, "#e8ecff");
    rect(103, 48, 18, 7, "#1c2a5c");
    for (const x of [101, 121]) rect(x, 62, 6, 5, "#05050f");
    rect(108, 45, 4, 3, on(6) ? "#ff2d2d" : "#40101c");
    rect(113, 45, 4, 3, on(6) ? "#101c40" : "#4d8dff");
    if (on(6)) rect(0, 0, w, h, "#ff2d2d12");
    else rect(0, 0, w, h, "#4d8dff12");
  }
  if (place === "farm") {
    rect(104, 38, 34, 26, "#8f2222");
    for (let i = 0; i < 9; i++) rect(104 + i, 37 - i, 34 - i * 2, 1, "#5e1414");
    rect(115, 48, 12, 16, "#f2e3c0");
    for (let x = 0; x < w; x += 3) rect(x, 70 + (x % 4) + (on(14, x) ? 1 : 0), 1, 20, x % 2 ? "#c9a227" : "#8a7a1c");
    saucer(42 + drift, 18, 26, 46);
    rect(39 + drift, 46 - ((tick >> 1) % 20), 7, 4, "#7a4a24");
    rect(45 + drift, 43 - ((tick >> 1) % 20), 3, 4, "#7a4a24");
  }
  if (place === "highway") {
    rect(0, 62, w, 22, "#2c2a38");
    for (let x = -((tick * 4) % 24); x < w; x += 24) rect(x, 72, 12, 2, "#ffd400");
    rect(0, 40, w, 1, "#ffb35a55");
    rect(66, 44, 28, 12, "#ffb35a");
    rect(62, 48, 36, 8, "#ff8a5a");
    saucer(24 + drift * 2, 30, 16);
    saucer(136 - drift, 24, 14);
  }
  if (place === "lab") {
    for (let i = 0; i < 4; i++) {
      const x = 14 + i * 38;
      rect(x, 22, 18, 40, "#0b2226");
      rect(x + 2, 26, 14, 34, i === 1 ? "#5cff8d55" : "#39c7d955");
      for (let b = 0; b < 4; b++) rect(x + 4 + b * 3, 58 - ((tick + b * 9 + i * 5) % 30), 1, 1, "#ffffff");
    }
    rect(0, 10, w, 2, on(30) ? "#5cff8d" : "#1c8f46");
  }
  if (place === "base") {
    rect(46, 30, 68, 34, "#2c3044");
    rect(54, 38, 52, 26, on(24) ? "#14182c" : "#181d36");
    for (const [x, y] of [[74, 44], [81, 44], [74, 51], [81, 51]]) rect(x, y, 5, 5, on(10, x) ? "#5cff8d" : "#1c8f46");
    for (let x = 0; x < w; x += 10) {
      rect(x, 56, 1, 10, "#9aa3b8");
      rect(x, 58, 10, 1, "#9aa3b8");
    }
    const sweep = 80 + Math.sin(tick * 0.08) * 60;
    for (let y = 0; y < 30; y += 2) rect(sweep - y * 0.4, 30 - y, 2 + y * 0.8, 1, "#ffffff22");
  }
  if (place === "dock") {
    for (let y = 66; y < h; y += 3) for (let x = (y * 5 + (tick >> 1)) % 9; x < w; x += 9) rect(x, y, 4, 1, "#3a78a8");
    saucer(80, 20 + drift * 0.5, 84);
    for (let i = 0; i < 10; i++) rect(78 + (i % 2) * 2, 32 + i * 4, 3, 3, i % 2 ? "#ffd400" : "#c9a227");
  }
  if (place === "ship" || place === "throne") {
    const glow = place === "ship" ? "#5cff8d" : "#c98bff";
    for (const x of [0, w - 22]) {
      rect(x, 0, 22, h, "#00000066");
      for (let y = 6; y < horizon; y += 9) rect(x + 5 + (y % 2) * 4, y, 6, 3, on(12, y + x) ? glow : "#00000055");
    }
    rect(60, 8, 40, 26, "#02040c");
    for (let i = 0; i < 12; i++) rect(61 + int(0, 37), 9 + int(0, 23), 1, 1, "#ffffff");
    rect(84, 14, 11, 11, "#1f6bff");
    rect(86, 16, 5, 4, "#2f9e44");
    rect(90, 20, 4, 3, "#2f9e44");
  }
  if (place === "casino") {
    rect(50, 5, 60, 12, "#20060e");
    for (let i = 0; i < 16; i++) rect(51 + i * 3.7, (i + (tick >> 1)) % 2 ? 5 : 15, 2, 2, "#ffd400");
    for (let i = 0; i < 4; i++) rect(58 + i * 12, 8, 7, 6, ["#ff4d4d", "#ffffff", "#ffd400", "#5cff8d"][(i + (tick >> 3)) % 4]);
    for (let i = 0; i < 4; i++) {
      const x = 8 + i * 40;
      rect(x, 28, 24, 36, "#c3263f");
      rect(x + 3, 33, 18, 10, "#fff3d0");
      for (let r = 0; r < 3; r++) rect(x + 4 + r * 6, 35, 4, 6, ["#e3173a", "#ffd400", "#2f9e44", "#1f6bff"][(r * 3 + i + (tick >> (r + 1))) % 4]);
      rect(x + 24, 34, 2, 12, "#c3cad9");
      rect(x + 23, 31, 4, 4, "#ffd400");
    }
  }
  if (place === "jail") {
    rect(62, 10, 36, 20, "#05070f");
    for (let i = 0; i < 8; i++) rect(63 + int(0, 33), 11 + int(0, 17), 1, 1, "#ffffff");
    for (let x = 64; x < 98; x += 6) rect(x, 10, 2, 20, "#6b7690");
    for (let x = 4; x < w; x += 14) if (x < 56 || x > 100) rect(x, 0, 3, horizon, "#6b7690");
    rect(0, 34, 58, 3, "#8a95ad");
    rect(101, 34, 59, 3, "#8a95ad");
    for (let i = 0; i < 4; i++) rect(64 + i * 3, 44, 1, 7, "#c3cad9");
    rect(62, 47, 14, 1, "#c3cad9");
  }
  if (place === "vault") {
    rect(48, 6, 64, 56, "#e3173a");
    rect(53, 12, 38, 38, "#1a0a12");
    for (let y = 0; y < 3; y++) for (let x = 0; x < 5; x++) rect(55 + x * 7, 14 + y * 12, 5, 8, pick(["#ffd400", "#5a8fff", "#ff8a1f", "#5cff8d", "#ff5aa8"]));
    for (let y = 0; y < 3; y++) rect(53, 23 + y * 12, 38, 1, "#9aa3b8");
    rect(95, 14, 12, 8, on(8) ? "#5cff8d" : "#1c8f46");
    for (let i = 0; i < 6; i++) rect(96 + (i % 2) * 6, 26 + (i >> 1) * 5, 4, 3, "#ffffff");
    rect(57, 53, 30, 6, "#1a0a12");
    for (let i = 0; i < 26; i++) rect((i * 37 + 5) % w, (i * 23 + tick * (1 + (i % 3))) % horizon, 2, 2, i % 3 ? "#ffd400" : "#fff3a0");
  }
  if (place === "throne") {
    rect(68, 36, 24, 28, "#8f2bd9");
    rect(72, 40, 16, 18, "#c98bff");
    for (const x of [66, 78, 91]) rect(x, 30, 3, 8, "#ffd400");
  }
}
