import { MISSIONS, partOf } from "@/shared/story";
import { seeded } from "./random";

export const MAP = { width: 240, height: 150 };

/** Where each mission of a part sits on its map. */
const spotsOf = (part: number) =>
  MISSIONS.filter((mission) => partOf(mission) === part).map(({ at: [x, y] }) => [(x / 100) * MAP.width, (0.06 + (y / 100) * 0.9) * MAP.height]);

/** Part two: the road to The House, between the planets. */
export function drawSpace(ctx: CanvasRenderingContext2D, tick: number) {
  const { width: w, height: h } = MAP;
  const { int, pick, chance } = seeded(2200);
  const rect = (x: number, y: number, width: number, height: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), width, height);
  };
  rect(0, 0, w, h, "#080820");
  // Clouds of dust, then stars
  for (let i = 0; i < 900; i++) {
    const x = int(0, w);
    const y = h * 0.5 + Math.sin(x * 0.025) * 34 + int(-26, 26);
    rect(x, y, 2, 1, pick(["#1a1245", "#26104a", "#101a4e"]));
  }
  for (let i = 0; i < 130; i++) {
    const x = int(0, w);
    const y = int(0, h);
    if (chance(0.7) || (tick + i * 5) % 30 < 20) rect(x, y, 1, 1, i % 6 ? "#ffffff" : "#ffe9a0");
  }
  const spots = spotsOf(1);
  ctx.strokeStyle = "#ffd40088";
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 4]);
  ctx.lineDashOffset = -tick * 0.4;
  ctx.beginPath();
  spots.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.setLineDash([]);
  // A planet behind each stop
  const colors = [["#1f6bff", "#2f9e44"], ["#c3cad9", "#8a95ad"], ["#8f2bd9", "#c98bff"], ["#c9a227", "#8a5a2b"], ["#e3173a", "#8f2222"], ["#39c7d9", "#17494a"]];
  spots.forEach(([cx, cy], i) => {
    const last = i === spots.length - 1;
    const r = last ? 17 : 9 + (i % 3) * 2;
    const [base, patch] = last ? ["#ffd400", "#ff8a1f"] : colors[i % colors.length];
    for (let y = -r; y <= r; y++) {
      const half = Math.round(Math.sqrt(r * r - y * y));
      rect(cx - half, cy + y, half * 2, 1, base);
      for (let x = -half; x < half; x++) if (Math.sin((x + tick * 0.15) * 0.6 + i) + Math.cos(y * 0.7 + i * 2) > 0.9) rect(cx + x, cy + y, 1, 1, patch);
      rect(cx + half * 0.4, cy + y, Math.ceil(half * 0.6), 1, "#00000055");
    }
    if (i % 4 === 2) rect(cx - r - 5, cy, r * 2 + 10, 2, "#ffffff88");
  });
  // Your ship, still towing a piece of the docks
  const x = ((tick * 0.6) % (w + 40)) - 20;
  const y = 20 + Math.sin(tick * 0.05) * 8;
  rect(x - 2, y - 2, 5, 2, "#9ff0ff");
  rect(x - 6, y, 13, 3, "#c3cad9");
  rect(x - 14, y + 1, 7, 1, "#8a95ad");
  rect(x - 18, y - 1, 4, 4, "#a8713a");
}

/** Port Gambit from above: water to the south-west, farms east, the base up in the hills. */
export function drawMap(ctx: CanvasRenderingContext2D, tick: number, done: number) {
  const { width: w, height: h } = MAP;
  const { int, pick, chance } = seeded(64);
  const rect = (x: number, y: number, width: number, height: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), width, height);
  };
  const shore = (x: number) => h - 26 + Math.round(5 * Math.sin(x * 0.05) + 3 * Math.sin(x * 0.17)) + Math.max(0, x - 150) * 0.5;

  rect(0, 0, w, h, "#1b2350");
  // Desert up north-east, fields to the east
  for (let x = 170; x < w; x++) rect(x, 0, 1, 66 + Math.round(4 * Math.sin(x * 0.2)), "#3d3350");
  for (let i = 0; i < 12; i++) rect(178 + (i % 3) * 21, 76 + Math.floor(i / 3) * 17, 19, 15, i % 2 ? "#2c4a3a" : "#4a4a2c");

  // City blocks between the roads
  for (let y = 6; y < h; y += 16) {
    for (let x = 4; x < 168; x += 18) {
      for (let i = 0; i < 4; i++) {
        const color = pick(["#2a3270", "#333c82", "#262c62", "#3b4594"]);
        const bx = x + (i % 2) * 7;
        const by = y + (i >> 1) * 6;
        rect(bx, by, 6, 5, color);
        if (chance(0.5)) rect(bx + int(1, 4), by + int(1, 3), 1, 1, (tick + bx * 3 + by) % 40 < 30 ? "#ffd86b" : "#8a6a2a");
      }
    }
  }
  // Main road, following the missions
  ctx.strokeStyle = "#0b0e26";
  ctx.lineWidth = 5;
  const spots = spotsOf(0);
  const trace = () => {
    ctx.beginPath();
    spots.forEach(([x, y], i) => {
      if (!i) return ctx.moveTo(x, y);
      // Streets turn corners
      ctx.lineTo(x, spots[i - 1][1]);
      ctx.lineTo(x, y);
    });
    ctx.stroke();
  };
  // The last three are in orbit, so the road stops at the docks.
  const total = spots.length;
  spots.length -= 3;
  trace();
  ctx.strokeStyle = "#ffd40088";
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 4]);
  trace();
  ctx.setLineDash([]);

  // Sea
  for (let x = 0; x < w; x++) rect(x, shore(x), 1, h, "#0c2f5e");
  for (let i = 0; i < 46; i++) {
    const x = int(0, w);
    const y = int(h - 22, h - 2);
    if (y > shore(x) + 2) rect(x + Math.sin(tick * 0.1 + i) * 2, y, 4, 1, "#2f6ba8");
  }

  // The fleet. It thins out as you win.
  const ships = Math.max(1, 6 - Math.floor(done / 2.5));
  if (done < total) {
    for (let i = 0; i < ships; i++) {
      const x = ((i * 47 + tick * (0.35 + i * 0.06)) % (w + 40)) - 20;
      const y = 24 + ((i * 37) % 90) + Math.sin(tick * 0.08 + i) * 4;
      rect(x - 5, y + 16, 12, 2, "#00000055");
      rect(x - 2, y - 2, 5, 2, "#9ff0ff");
      rect(x - 6, y, 13, 3, "#c3cad9");
      for (let l = 0; l < 4; l++) rect(x - 5 + l * 3, y + 1, 1, 1, (tick + l) % 4 < 2 ? "#ffd400" : "#ff4d4d");
    }
  }
}
