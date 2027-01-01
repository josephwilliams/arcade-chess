"use client";

import { useEffect, useState } from "react";
import { emblem } from "@/lib/emblems";
import { NUMBERED, RANKS, rankOf, type Rank } from "@/shared/ranks";

/** The world's top 100 Arcade Legends carry their place. */
const numbered = (rank: Pick<Rank, "tier">, place?: number) => (rank.tier.id === "legend" && place && place <= NUMBERED ? place : null);

/** A rank's pixel emblem. Its name is said beside it, so the picture itself is decoration. */
export function RankEmblem({ rank, size = 48, place }: { rank: Pick<Rank, "tier" | "division">; size?: number; place?: number }) {
  const number = numbered(rank, place);
  return (
    <svg className="rank-emblem" data-tier={rank.tier.id} viewBox="0 0 16 20" width={size} height={(size * 20) / 16} shapeRendering="crispEdges" aria-hidden>
      {emblem(rank).map(({ fill, d }, i) => (
        <path key={i} fill={fill} d={d} />
      ))}
      {/* Under the star, where the other ranks have their pips. */}
      {number && (
        <text x="8" y="19.6" textAnchor="middle" fontSize="6.5" fontFamily="var(--font-hud)" fill="#fff8c8" stroke="#1a1400" strokeWidth="1.2" paintOrder="stroke">
          {number}
        </text>
      )}
    </svg>
  );
}

/** A rank's name, with a top-100 Legend's place after it. */
const nameOf = (rank: Rank, place?: number) => (numbered(rank, place) ? `${rank.name} #${place}` : rank.name);

/** A rank in a line of text: a small emblem and its name. */
export function RankName({ rating, place }: { rating: number; place?: number }) {
  const rank = rankOf(rating);
  return (
    <span className="rank-name" title={`${nameOf(rank, place)}, rating ${rating}`}>
      <RankEmblem rank={rank} size={14} />
      {nameOf(rank, place)}
    </span>
  );
}

/** What's left to climb, in words. */
const toNext = (rank: Rank, rating: number) => (rank.to === null ? "The top of the ladder" : `${rank.to - rating} to ${RANKS[rank.level + 1].name}`);

/** A rank with its bar: how far through it, and what's next. */
export function RankCard({ rating, label, size = 56, place }: { rating: number; label: string; size?: number; place?: number }) {
  const rank = rankOf(rating);
  return (
    <div className="rank-card" data-tier={rank.tier.id}>
      <RankEmblem rank={rank} size={size} place={place} />
      <div>
        <small>{label}</small>
        <strong>{nameOf(rank, place)}</strong>
        <RankBar progress={rank.progress} />
        <small>{toNext(rank, rating)}</small>
      </div>
    </div>
  );
}

function RankBar({ progress }: { progress: number }) {
  return (
    <span className="rank-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
      <i style={{ width: `${progress * 100}%` }} />
    </span>
  );
}

/** How long the bar takes to move, in ms; it must match .rank-bar i's transition. */
const FILL_MS = 900;

/**
 * After a game: the bar starts where you were and slides to where you are now. Crossing into another rank, it runs to
 * the end, the emblem swaps, and it carries on from the other end.
 */
export function RankProgress({ before, after }: { before: number; after: number }) {
  const from = rankOf(before);
  const to = rankOf(after);
  const moved = to.level - from.level;
  // Each step: the rank shown and how full its bar is.
  const steps: { rank: Rank; progress: number }[] = [{ rank: from, progress: from.progress }];
  if (moved) steps.push({ rank: from, progress: moved > 0 ? 1 : 0 }, { rank: to, progress: moved > 0 ? 0 : 1 });
  steps.push({ rank: to, progress: to.progress });
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (step >= steps.length - 1) return;
    // The swap to a new rank is instant; each slide gets its time, and the first waits for the dialog to land.
    const wait = step === 0 ? 700 : steps[step + 1].rank !== steps[step].rank ? 250 : FILL_MS;
    const timer = setTimeout(() => setStep(step + 1), wait);
    return () => clearTimeout(timer);
  }, [step, steps.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const { rank, progress } = steps[step];
  const swapping = step > 0 && steps[step - 1].rank !== rank;
  const done = step === steps.length - 1;
  return (
    <div className={`rank-progress ${done && moved ? (moved > 0 ? "promoted" : "demoted") : ""}`} data-tier={rank.tier.id}>
      <RankEmblem key={rank.level} rank={rank} size={72} />
      <div>
        <strong>{done && moved > 0 ? `Up to ${to.name}!` : done && moved < 0 ? `Down to ${to.name}` : rank.name}</strong>
        <span className="rank-bar" data-instant={swapping || undefined} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(to.progress * 100)}>
          <i style={{ width: `${progress * 100}%` }} />
        </span>
        <small>{toNext(to, after)}</small>
      </div>
    </div>
  );
}

/** Every rank and the rating it starts at. */
export function RankLadder() {
  return (
    <ol className="rank-ladder">
      {[...RANKS].reverse().map((rank) => (
        <li key={rank.level}>
          <RankEmblem rank={rank} size={32} />
          <strong>{rank.name}</strong>
          <small>{rank.level === 0 ? `Below ${rank.to}` : `${rank.from}+`}</small>
        </li>
      ))}
    </ol>
  );
}
