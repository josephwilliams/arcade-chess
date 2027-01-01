"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { send, subscribe } from "@/lib/socket";
import { TIME_CONTROLS, type Leader, type TimeControlId } from "@/shared/protocol";
import { Octopus } from "./Octopus";
import { PixelBot } from "./PixelBot";
import { RankName } from "./RankEmblem";

const ids = Object.keys(TIME_CONTROLS) as TimeControlId[];

export function Leaderboard() {
  const [timeControl, setTimeControl] = useState<TimeControlId>("3+0");
  const [boards, setBoards] = useState<Partial<Record<TimeControlId, Leader[]>>>({});
  const [online, setOnline] = useState(true);

  useEffect(
    () =>
      subscribe({
        onMessage: (message) => {
          if (message.t === "leaders") setBoards((current) => ({ ...current, [message.timeControl]: message.leaders }));
        },
        onOpen: () => {
          setOnline(true);
          for (const id of ids) send({ t: "leaders", timeControl: id });
        },
        onClose: () => setOnline(false),
      }),
    [],
  );

  const leaders = boards[timeControl];
  return (
    <main className="leaderboard">
      <h1>Leaderboard</h1>
      <fieldset className="times">
        <legend>Only games from Find an opponent count</legend>
        {ids.map((id) => (
          <label key={id}>
            <input type="radio" name="board" checked={timeControl === id} onChange={() => setTimeControl(id)} />
            <span>{id}</span>
          </label>
        ))}
      </fieldset>
      {leaders?.length ? (
        <ol>
          {leaders.map(({ rank, you, name, rating, games, wins, page, ...look }) => (
            <li key={rank} className={you ? "you" : ""} value={rank}>
              <b>{rank}</b>
              <PixelBot {...look} />
              <span>
                {page ? <Link href={`/player/${encodeURIComponent(name)}`}>{name}</Link> : name}{you && " (you)"}
                <small>{wins} {wins === 1 ? "win" : "wins"} in {games} {games === 1 ? "game" : "games"}</small>
              </span>
              <strong><RankName rating={rating} place={rank} /></strong>
            </li>
          ))}
        </ol>
      ) : (
        <div className="empty">
          <Octopus />
          <p role="status">{leaders ? `Nobody’s on the ${timeControl} board yet. First place is yours for the taking.` : online ? "Loading the rankings…" : "Can’t reach the game server. Retrying…"}</p>
        </div>
      )}
      <Link className="button primary" href="/">Find an opponent</Link>
    </main>
  );
}
