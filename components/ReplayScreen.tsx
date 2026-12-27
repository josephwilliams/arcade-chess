"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { prepareAudio } from "@/lib/sound";
import { decodeReplay, encodeReplay, type Replay } from "@/shared/replay";
import { AudioButtons } from "./AudioButtons";
import { Board, type BoardHandle } from "./Board";
import { Effects, type EffectsHandle } from "./Effects";
import { Octopus } from "./Octopus";
import { PixelBot } from "./PixelBot";
import { ProfaneButton } from "./ProfaneButton";
import { useHash } from "./useHash";
import { useKillcam } from "./useKillcam";

const ignore = () => {};

/** A shared killcam. The whole game is in the link, after the #. */
export function ReplayScreen() {
  const hash = useHash();
  const [parsed, setParsed] = useState<{ hash: string; replay: Replay | null } | null>(null);
  if (hash !== null && parsed?.hash !== hash) setParsed({ hash, replay: decodeReplay(hash) });
  if (!parsed) return <main className="notice"><h1>Killcam</h1><p>Rolling the tape…</p></main>;
  if (!parsed.replay) {
    return (
      <main className="notice">
        <Octopus />
        <h1>This killcam link is broken</h1>
        <p>Part of it may have been cut off. Ask for it again, or make your own.</p>
        <Link className="button primary" href="/">Play Arcade Chess</Link>
      </main>
    );
  }
  return <Player key={parsed.hash} replay={parsed.replay} />;
}

function Player({ replay }: { replay: Replay }) {
  const { line, bots, winner, view } = replay;
  const board = useRef<BoardHandle>(null);
  const effects = useRef<EffectsHandle>(null);
  const { rolling, roll } = useKillcam(board, effects);

  const watch = useCallback((from?: number) => void roll(line, winner, from), [roll, line, winner]);
  useEffect(() => {
    prepareAudio();
    board.current?.show(line.moves, false, 0);
    const timer = setTimeout(watch, 600);
    return () => clearTimeout(timer);
  }, [line, watch]);

  return (
    <main className="replay" data-view={view}>
      <h1>{line.moves.length > 1 ? "Killcam" : "One move. That was it."}</h1>
      <Effects ref={effects} orientation={view} watching advantage={winner} level={rolling ? 0 : 2}>
        <Board ref={board} orientation={view} start={line.start} onMove={ignore} />
      </Effects>
      <div className="replay-bots">
        {(["white", "black"] as const).map((color) => (
          <div key={color} className={color}>
            <PixelBot {...bots[color]} mood={rolling ? "float" : winner === color ? "dance" : winner ? "cry" : "float"} />
            <span>{winner === color ? "Winner" : winner ? "Got destroyed" : "Drew"}</span>
          </div>
        ))}
      </div>
      <div className="controls">
        <Link className="button primary" href="/">Play Arcade Chess</Link>
        <button className="button" disabled={rolling} onClick={() => watch()}>Watch again</button>
        <button className="button" disabled={rolling} onClick={() => watch(0)}>Whole game</button>
        <Link className="button" href={`/analysis#${encodeReplay(replay)}`}>Analyze</Link>
        <AudioButtons />
        <ProfaneButton />
      </div>
    </main>
  );
}
