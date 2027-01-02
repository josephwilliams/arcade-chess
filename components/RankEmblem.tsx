"use client";

import { useEffect, useState } from "react";
import { emblem } from "@/lib/emblems";
import { playSound } from "@/lib/sound";
import { numberedPlace, progressSteps, RANKS, rankLabel, rankOf, toNext, type Rank } from "@/shared/ranks";

/** A rank's pixel emblem. Its name is said beside it, so the picture itself is decoration. */
export function RankEmblem({ rank, size = 48, place }: { rank: Pick<Rank, "tier" | "division">; size?: number; place?: number }) {
  const number = numberedPlace(rank, place);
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

/** A rank in a line of text: a small emblem and its name. */
export function RankName({ rating, place, size = 14 }: { rating: number; place?: number; size?: number }) {
  const rank = rankOf(rating);
  return (
    <span className="rank-name" title={`${rankLabel(rank, place)}, rating ${rating}`}>
      <RankEmblem rank={rank} size={size} />
      {rankLabel(rank, place)}
    </span>
  );
}

/** A rank with its bar: how far through it, and what's next. */
export function RankCard({ rating, label, size = 56, place }: { rating: number; label: string; size?: number; place?: number }) {
  const rank = rankOf(rating);
  return (
    <div className="rank-card" data-tier={rank.tier.id}>
      <RankEmblem rank={rank} size={size} place={place} />
      <div>
        <small>{label}</small>
        <strong>{rankLabel(rank, place)}</strong>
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
/** How long a full bar flashes before the new rank takes over; it must match .rank-bar[data-full]'s flash. */
const FULL_MS = 700;

/**
 * After a game: the bar starts where you were and slides to where you are now. Crossing into another rank, it runs to
 * the end, the emblem swaps, and it carries on from the other end.
 */
export function RankProgress({ before, after }: { before: number; after: number }) {
  const steps = progressSteps(before, after);
  const to = steps.at(-1)!.rank;
  const moved = to.level - steps[0].rank.level;
  const [step, setStep] = useState(0);

  const { rank, progress } = steps[step];
  const swapping = step > 0 && steps[step - 1].rank !== rank;
  // Filled to the end on the way up: it flashes before the new rank takes over.
  const full = moved > 0 && progress === 1 && rank !== to;
  // The news comes with the new emblem, not after the bar has finished its last slide.
  const arrived = moved !== 0 && rank === to;

  useEffect(() => {
    if (step >= steps.length - 1) return;
    // Each slide runs all the way before the next step; the swap to a new rank is instant; the first waits for the dialog to land.
    const wait = step === 0 ? 700 : swapping ? 250 : FILL_MS + (full ? FULL_MS : 0);
    const timer = setTimeout(() => setStep(step + 1), wait);
    return () => clearTimeout(timer);
  }, [step, steps.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (arrived && moved > 0) playSound("newBadge");
  }, [arrived, moved]);

  return (
    <div className={`rank-progress ${arrived ? (moved > 0 ? "promoted" : "demoted") : ""}`} data-tier={rank.tier.id}>
      <RankEmblem key={rank.level} rank={rank} size={72} />
      <div>
        <strong key={String(arrived)}>{arrived && moved > 0 ? `Up to ${to.name}!` : arrived ? `Down to ${to.name}` : rank.name}</strong>
        <span className="rank-bar" data-instant={swapping || undefined} data-full={full || undefined} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(to.progress * 100)}>
          <i style={{ width: `${progress * 100}%` }} />
        </span>
        <small>{toNext(to, after)}</small>
      </div>
    </div>
  );
}

/** Every rank and the rating it starts at. */
/** Every rank, top down. Given a `rating`, the rank it's in is marked as yours. */
export function RankLadder({ rating }: { rating?: number }) {
  const here = rating === undefined ? undefined : rankOf(rating).level;
  return (
    <ol className="rank-ladder">
      {[...RANKS].reverse().map((rank) => (
        <li key={rank.level} className={rank.level === here ? "here" : undefined} aria-current={rank.level === here || undefined}>
          <RankEmblem rank={rank} size={32} />
          <strong>{rank.name}</strong>
          <small>{rank.level === here ? `You: ${rating}` : rank.level === 0 ? `Below ${rank.to}` : `${rank.from}+`}</small>
        </li>
      ))}
    </ol>
  );
}
