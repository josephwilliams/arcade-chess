"use client";

import { useState } from "react";

/** Validated for the dark panels (dataviz reference palette, dark steps): blue first, then gold. */
export const SERIES = ["#338ced", "#d28e05"] as const;

export interface Series {
  name: string;
  color: (typeof SERIES)[number];
}

const short = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });
const format = (n: number) => n.toLocaleString("en");

/** Headline numbers. */
export function Stat({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="stat">
      <small>{label}</small>
      <strong>{typeof value === "number" ? format(value) : value}</strong>
      {note && <span>{note}</span>}
    </div>
  );
}

/**
 * Bars over days, stacked when there's more than one series. Hover shows the day's numbers; the table under it has
 * them all.
 */
export function DayBars({ title, days, series, unit = "" }: { title: string; days: { day: string; values: number[] }[]; series: Series[]; unit?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const width = 640;
  const height = 180;
  const top = Math.max(1, ...days.map(({ values }) => values.reduce((a, b) => a + b, 0)));
  const slot = width / days.length;
  const bar = Math.max(2, slot - 2);
  const y = (n: number) => (n / top) * (height - 20);
  const shown = hover === null ? null : days[hover];
  return (
    <figure className="chart">
      <figcaption>
        <h3>{title}</h3>
        {series.length > 1 && (
          <ul className="legend">
            {series.map(({ name, color }) => (
              <li key={name}>
                <i style={{ background: color }} />
                {name}
              </li>
            ))}
          </ul>
        )}
      </figcaption>
      <div className="plot">
        <svg viewBox={`0 0 ${width} ${height + 18}`} role="img" aria-label={title} onMouseLeave={() => setHover(null)}>
          <line x1="0" x2={width} y1={height} y2={height} className="baseline" />
          <text x={width} y="10" className="axis" textAnchor="end">{format(top)}{unit}</text>
          {days.map(({ day, values }, i) => {
            let base = height;
            return (
              <g key={day} onMouseEnter={() => setHover(i)}>
                <rect x={i * slot} y="0" width={slot} height={height} fill="transparent" />
                {values.map((value, s) => {
                  if (!value) return null;
                  const h = y(value);
                  base -= h;
                  // A 2px gap between stacked pieces, in the panel's colour.
                  return <rect key={s} x={i * slot + 1} y={base} width={bar} height={Math.max(1, h - (s ? 2 : 0))} rx="2" fill={series[s].color} opacity={hover === null || hover === i ? 1 : 0.55} />;
                })}
                {i % 5 === 0 && <text x={i * slot + slot / 2} y={height + 14} className="axis" textAnchor="middle">{short(day)}</text>}
              </g>
            );
          })}
        </svg>
        {shown && (
          <div className="tip" style={{ left: `${((hover! + 0.5) / days.length) * 100}%` }}>
            <strong>{short(shown.day)}</strong>
            {series.map(({ name, color }, s) => (
              <span key={name}>
                <i style={{ background: color }} />
                {name}: {format(shown.values[s])}{unit}
              </span>
            ))}
          </div>
        )}
      </div>
      <details>
        <summary>Table</summary>
        <table>
          <thead>
            <tr><th>Day</th>{series.map(({ name }) => <th key={name}>{name}</th>)}</tr>
          </thead>
          <tbody>
            {days.map(({ day, values }) => (
              <tr key={day}><td>{day}</td>{values.map((value, s) => <td key={s}>{format(value)}{unit}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** A breakdown: one bar per row, largest first, each labelled with its number. */
export function Breakdown({ title, rows }: { title: string; rows: { label: string; value: number }[] }) {
  const top = Math.max(1, ...rows.map(({ value }) => value));
  return (
    <figure className="chart breakdown">
      <figcaption><h3>{title}</h3></figcaption>
      {rows.length ? (
        <ul>
          {rows.map(({ label, value }) => (
            <li key={label} title={`${label}: ${format(value)}`}>
              <span>{label}</span>
              <div><i style={{ width: `${(value / top) * 100}%`, background: SERIES[0] }} /></div>
              <strong>{format(value)}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">Nothing yet.</p>
      )}
    </figure>
  );
}
