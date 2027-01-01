import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { AdminData } from "@/lib/adminData";
import type { ServerStats } from "@/shared/admin";
import { AdminPanel } from "./AdminPanel";
import { Breakdown, DayBars, SERIES } from "./Charts";

const days = Array.from({ length: 30 }, (_, i) => new Date(Date.UTC(2026, 11, 3 + i)).toISOString().slice(0, 10));

const stats: ServerStats = {
  at: Date.UTC(2027, 0, 1),
  players: { total: 12, members: 4, guests: 8, ranked: 3 },
  games: {
    total: 40,
    byDay: days.map((day, i) => ({ day, people: i % 3, bots: i % 5 })),
    byReason: { checkmate: 20, timeout: 12 },
    byTimeControl: { blitz: 30, rapid: 10 },
    recent: [{ id: "abc", endedAt: Date.UTC(2027, 0, 1), white: "<b>x</b>", black: "Rookie", winner: "white", reason: "checkmate", timeControl: "blitz", moves: 31 }],
  },
  ratings: { blitz: [1200, 1500, 2950] },
  badges: [{ id: "fatality", players: 2 }],
  live: { connections: 3, playing: 1, waiting: 0, seeking: 1, bots: 1, people: 0 },
  engines: { size: 3, busy: 1, queued: 0, searches: 100, quick: 5 },
  process: { uptimeS: 3700, rssMb: 200, heapMb: 80, cpuPercent: 12.5, load: [0.5, 0.4, 0.3], cpus: 4, dbMb: 1.2 },
  usage: days.map((day) => ({ day, awakeMin: 60, cpuMin: 5 })),
};

const data: AdminData = {
  at: Date.UTC(2027, 0, 1),
  server: { ok: true, data: stats },
  users: { ok: true, data: { total: 2, recent: [{ id: "user_1", username: "arcade_tester", email: null, signedUpWith: "password", createdAt: Date.UTC(2026, 11, 30), lastSignInAt: null }] } },
  errors: { ok: false, error: "SENTRY_READ_TOKEN isn't set" },
};

test("the admin panel renders its overview from real-shaped data", () => {
  const html = renderToStaticMarkup(<AdminPanel data={data} vcpus={4} links={{ sentry: "https://sentry.io" }} />);
  for (const text of ["Admin", "Accounts", "Games played", "Games per day", "Sign-ups per day", "Sentry"]) assert.match(html, new RegExp(text));
  // Six tabs, the first one selected.
  assert.equal(html.match(/role="tab"/g)?.length, 6);
  assert.match(html, /aria-selected="true"[^>]*>Overview/);
});

test("a missing source says why instead of breaking the page", () => {
  const html = renderToStaticMarkup(<AdminPanel data={{ ...data, server: { ok: false, error: "The game server didn't answer in time" } }} vcpus={4} links={{}} />);
  assert.match(html, /Unavailable: The game server didn(&#x27;|')t answer in time/);
  assert.match(html, /Sign-ups per day/);
});

test("charts draw one bar piece per non-zero value, with a table of every number", () => {
  const html = renderToStaticMarkup(
    <DayBars title="T" days={[{ day: "2027-01-01", values: [2, 0] }, { day: "2027-01-02", values: [1, 3] }]} series={[{ name: "A", color: SERIES[0] }, { name: "B", color: SERIES[1] }]} />,
  );
  assert.equal(html.match(/<rect[^>]*rx="2"/g)?.length, 3);
  assert.equal(html.match(/<tr>/g)?.length, 3);
  assert.match(html, /class="legend"/);
  const single = renderToStaticMarkup(<DayBars title="T" days={[{ day: "2027-01-01", values: [0] }]} series={[{ name: "A", color: SERIES[0] }]} />);
  assert.doesNotMatch(single, /class="legend"/);
  assert.doesNotMatch(single, /NaN|Infinity/);
});

test("names from players are text, never markup", () => {
  const html = renderToStaticMarkup(<Breakdown title="T" rows={[{ label: "<script>alert(1)</script>", value: 1 }]} />);
  assert.doesNotMatch(html, /<script>/);
  assert.match(renderToStaticMarkup(<Breakdown title="T" rows={[]} />), /Nothing yet/);
});
