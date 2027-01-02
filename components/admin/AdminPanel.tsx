"use client";

import { useState } from "react";
import { SIZES, type ScaleState, type SizeSetting } from "@/shared/scale";
import type { AdminData, Part } from "@/lib/adminData";
import { rankOf, TIERS } from "@/shared/ranks";
import { Breakdown, DayBars, SERIES, Stat } from "./Charts";

const TABS = ["Overview", "Games", "Players", "Server", "Costs", "Errors"] as const;
type Tab = (typeof TABS)[number];

const when = (at: number | string | null) => (at === null ? "never" : new Date(at).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" }));
const rows = (counts: Record<string, number>) => Object.entries(counts).map(([label, value]) => ({ label, value }));

/** Shows a part's data, or why it's missing. */
function Show<T>({ part, children }: { part: Part<T>; children: (data: T) => React.ReactNode }) {
  return part.ok ? children(part.data) : <p className="unavailable">Unavailable: {part.error}</p>;
}

/** Sign-ups per day for the last 30, from the newest 500 accounts. */
function signUps(data: AdminData) {
  const days = Array.from({ length: 30 }, (_, i) => new Date(data.at - (29 - i) * 86_400_000).toISOString().slice(0, 10));
  const counts = new Map(days.map((day) => [day, 0]));
  if (data.users.ok) {
    for (const { createdAt } of data.users.data.recent) {
      const day = new Date(createdAt).toISOString().slice(0, 10);
      if (counts.has(day)) counts.set(day, counts.get(day)! + 1);
    }
  }
  return days.map((day) => ({ day, values: [counts.get(day)!] }));
}

const vcpus = (n: number) => `${n} vCPU${n === 1 ? "" : "s"}`;

/** The game server's size: auto, following the load, or fixed. Saved for its next wake, or applied now with a restart. */
export function ScaleControl({ initial, live }: { initial: ScaleState; live: number }) {
  const [state, setState] = useState(initial);
  const [setting, setSetting] = useState<SizeSetting>(initial.setting);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (restart: boolean) => {
    setBusy(true);
    setError(null);
    setConfirming(false);
    const response = await fetch("/api/admin/scale", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ setting, restart }) }).catch(() => null);
    const body = await response?.json().catch(() => null);
    if (response?.ok) setState(body as ScaleState);
    else setError(body?.error ?? "Could not reach the website.");
    setBusy(false);
  };
  return (
    <div className="scale">
      <p>
        {state.awake ? `Running at ${vcpus(state.vcpus)}` : `Asleep; last ran at ${vcpus(state.vcpus)}`}. Busiest minute this session:{" "}
        {state.peak === null ? "not measured yet" : `${state.peak} cores`}. Next wake: {vcpus(state.next)}.
      </p>
      <div role="radiogroup" aria-label="Size">
        {(["auto", ...SIZES] as const).map((option) => (
          <button key={option} role="radio" aria-checked={setting === option} className="button" onClick={() => setSetting(option)}>
            {option === "auto" ? "Auto" : vcpus(option)}
          </button>
        ))}
      </div>
      <p className="note">Auto picks the smallest size that ran the last session&apos;s busiest minute at 60% or less. Each vCPU brings 2 GB of memory, billed while awake.</p>
      <div className="controls">
        <button className="button primary" disabled={busy || setting === state.setting} onClick={() => void save(false)}>
          Save for next wake
        </button>
        {confirming ? (
          <button className="button danger" disabled={busy} onClick={() => void save(true)}>
            Restart now{live > 0 ? `, calling off ${live} live ${live === 1 ? "game" : "games"}` : ""}
          </button>
        ) : (
          <button className="button" disabled={busy} onClick={() => setConfirming(true)}>
            Save and restart now
          </button>
        )}
      </div>
      {busy && <p role="status">Working… a restart takes up to a minute.</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export function AdminPanel({ data, links }: { data: AdminData; links: Record<string, string> }) {
  const [tab, setTab] = useState<Tab>("Overview");
  const { server, users, errors } = data;
  const gameDays = server.ok ? server.data.games.byDay.map(({ day, people, bots }) => ({ day, values: [people, bots] })) : [];
  const gameSeries = [
    { name: "People and story", color: SERIES[0] },
    { name: "Against bots", color: SERIES[1] },
  ];

  return (
    <div className="admin">
      <header>
        <h1>Admin</h1>
        <p>Fetched {when(data.at)}. Reload for fresh numbers.</p>
      </header>
      <div role="tablist" aria-label="Sections">
        {TABS.map((name) => (
          <button key={name} role="tab" aria-selected={tab === name} className="button" onClick={() => setTab(name)}>
            {name}
          </button>
        ))}
      </div>

      <section role="tabpanel" aria-label={tab}>
        {tab === "Overview" && (
          <>
            <div className="stats">
              <Stat label="Accounts" value={users.ok ? users.data.total : "–"} />
              <Stat label="Games played" value={server.ok ? server.data.games.total : "–"} />
              <Stat label="Games today" value={server.ok ? server.data.games.byDay.at(-1)!.people + server.data.games.byDay.at(-1)!.bots : "–"} />
              <Stat label="Connected now" value={server.ok ? server.data.live.connections : "–"} />
              <Stat label="Playing now" value={server.ok ? server.data.live.playing : "–"} />
              <Stat label="Open errors" value={errors.ok ? errors.data.issues.length : "–"} note="last 14 days" />
            </div>
            <Show part={server}>{() => <DayBars title="Games per day" days={gameDays} series={gameSeries} />}</Show>
            <DayBars title="Sign-ups per day" days={signUps(data)} series={[{ name: "Sign-ups", color: SERIES[0] }]} />
          </>
        )}

        {tab === "Games" && (
          <Show part={server}>
            {({ games }) => (
              <>
                <DayBars title="Games per day" days={gameDays} series={gameSeries} />
                <div className="pair">
                  <Breakdown title="How games ended" rows={rows(games.byReason)} />
                  <Breakdown title="Time controls" rows={rows(games.byTimeControl)} />
                </div>
                <h3>Latest games</h3>
                <div className="table">
                  <table>
                    <thead>
                      <tr><th>Ended</th><th>White</th><th>Black</th><th>Result</th><th>Moves</th><th>Clock</th><th>Replay</th></tr>
                    </thead>
                    <tbody>
                      {games.recent.map((game) => (
                        <tr key={game.id}>
                          <td>{when(game.endedAt)}</td>
                          <td>{game.white}</td>
                          <td>{game.black}</td>
                          <td>{game.winner ? `${game.winner} won` : "draw"} · {game.reason}</td>
                          <td>{game.moves}</td>
                          <td>{game.timeControl}</td>
                          <td><a href={`/game/${encodeURIComponent(game.id)}`}>Open</a></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </Show>
        )}

        {tab === "Players" && (
          <>
            <Show part={server}>
              {({ players, ratings, badges }) => (
                <>
                  <div className="stats">
                    <Stat label="Profiles" value={players.total} />
                    <Stat label="Members" value={players.members} />
                    <Stat label="Guests" value={players.guests} />
                    <Stat label="Ranked" value={players.ranked} />
                  </div>
                  <div className="pair">
                    <Breakdown
                      title="Ranks (all time controls)"
                      rows={TIERS.map(({ id, name }) => ({ label: name, value: Object.values(ratings).flat().filter((r) => rankOf(r).tier.id === id).length })).filter(({ value }) => value)}
                    />
                    <Breakdown title="Most-found badges" rows={badges.map(({ id, players }) => ({ label: id, value: players }))} />
                  </div>
                </>
              )}
            </Show>
            <Show part={users}>
              {({ recent, total }) => (
                <>
                  <h3>Accounts ({total})</h3>
                  <div className="table">
                    <table>
                      <thead>
                        <tr><th>Username</th><th>Email</th><th>Signed up with</th><th>Joined</th><th>Last sign-in</th></tr>
                      </thead>
                      <tbody>
                        {recent.map((user) => (
                          <tr key={user.id}>
                            <td>{user.username ?? "(none yet)"}</td>
                            <td>{user.email ?? "–"}</td>
                            <td>{user.signedUpWith}</td>
                            <td>{when(user.createdAt)}</td>
                            <td>{when(user.lastSignInAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </Show>
          </>
        )}

        {tab === "Server" && (
          <Show part={server}>
            {({ live, engines, process: host }) => (
              <>
                <h3>Right now</h3>
                <div className="stats">
                  <Stat label="Connections" value={live.connections} />
                  <Stat label="Playing" value={live.playing} note={`${live.people} people, ${live.bots} bots`} />
                  <Stat label="Waiting for a friend" value={live.waiting} />
                  <Stat label="Looking for a match" value={live.seeking} />
                </div>
                <h3>Engines</h3>
                <div className="stats">
                  <Stat label="Stockfish processes" value={engines.size} />
                  <Stat label="Busy" value={`${engines.busy} of ${engines.size}`} />
                  <Stat label="Queued searches" value={engines.queued} />
                  <Stat label="Searches since start" value={engines.searches} note={`${engines.searches ? Math.round((100 * engines.quick) / engines.searches) : 0}% cut short`} />
                </div>
                <h3>Size</h3>
                <Show part={data.scale}>{(scale) => <ScaleControl initial={scale} live={live.playing} />}</Show>
                <h3>Machine</h3>
                <div className="stats">
                  <Stat label="CPU (last minute)" value={`${host.cpuPercent}%`} note={`of one core; ${host.cpus} cores`} />
                  <Stat label="Load" value={host.load.join(" · ")} note="1, 5, 15 minutes" />
                  <Stat label="Memory" value={`${host.rssMb} MB`} note={`${host.heapMb} MB heap`} />
                  <Stat label="Up for" value={`${Math.floor(host.uptimeS / 3600)}h ${Math.floor((host.uptimeS % 3600) / 60)}m`} note="since it last woke" />
                  <Stat label="Database" value={`${host.dbMb} MB`} />
                </div>
              </>
            )}
          </Show>
        )}

        {tab === "Costs" && (
          <Show part={server}>
            {({ usage }) => {
              const awake = usage.reduce((sum, { awakeMin }) => sum + awakeMin, 0);
              const cpu = usage.reduce((sum, { cpuMin }) => sum + cpuMin, 0);
              return (
                <>
                  <p>
                    The game server is billed while it&apos;s awake, by CPU used and memory held. These are the game
                    server&apos;s own measurements; the bill in dollars, with the website&apos;s functions, is on{" "}
                    <a href={links.vercelUsage} target="_blank" rel="noreferrer">Vercel&apos;s usage page</a>.
                  </p>
                  <div className="stats">
                    <Stat label="Awake, 30 days" value={`${Math.round(awake / 6) / 10} h`} note="billed for memory held while awake" />
                    <Stat label="CPU used, 30 days" value={`${Math.round(cpu / 6) / 10} h`} note="active CPU" />
                  </div>
                  <DayBars title="Minutes awake per day" days={usage.map(({ day, awakeMin }) => ({ day, values: [awakeMin] }))} series={[{ name: "Awake", color: SERIES[0] }]} unit=" min" />
                  <DayBars title="CPU minutes per day" days={usage.map(({ day, cpuMin }) => ({ day, values: [cpuMin] }))} series={[{ name: "CPU", color: SERIES[1] }]} unit=" min" />
                </>
              );
            }}
          </Show>
        )}

        {tab === "Errors" && (
          <Show part={errors}>
            {({ issues, byDay }) => (
              <>
                <DayBars title="Error events per day" days={byDay.map(({ day, events }) => ({ day, values: [events] }))} series={[{ name: "Events", color: SERIES[0] }]} />
                <h3>Open issues</h3>
                <div className="table">
                  <table>
                    <thead>
                      <tr><th>Issue</th><th>Where</th><th>Events</th><th>Users</th><th>Last seen</th></tr>
                    </thead>
                    <tbody>
                      {issues.map((issue) => (
                        <tr key={issue.id}>
                          <td><a href={issue.link} target="_blank" rel="noreferrer">{issue.title}</a></td>
                          <td>{issue.project.replace("arcade-chess-", "")}</td>
                          <td>{issue.count}</td>
                          <td>{issue.users}</td>
                          <td>{when(issue.lastSeen)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </Show>
        )}
      </section>

      <footer>
        {Object.entries(links).map(([name, href]) => (
          <a key={name} href={href} target="_blank" rel="noreferrer">{{ vercelUsage: "Vercel usage", sentry: "Sentry", clerk: "Clerk", analytics: "Google Analytics" }[name] ?? name}</a>
        ))}
      </footer>
    </div>
  );
}
