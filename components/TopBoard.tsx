"use client";

import { Chessground } from "@lichess-org/chessground";
import type { Api } from "@lichess-org/chessground/api";
import type { Key } from "@lichess-org/chessground/types";
import Link from "next/link";
import { useEffect, useRef } from "react";
import type { Color, TopGame } from "@/shared/protocol";
import { Clock } from "./Clock";
import { PixelBot } from "./PixelBot";
import { RankName } from "./RankEmblem";

/** The strongest game being played right now, on a little board. `game` is undefined until the server has said. */
export function TopBoard({ game }: { game: TopGame | null | undefined }) {
  const element = useRef<HTMLDivElement>(null);
  const ground = useRef<Api | null>(null);

  useEffect(() => {
    ground.current = Chessground(element.current!, { viewOnly: true, coordinates: false });
    return () => ground.current?.destroy();
  }, []);

  const { fen, lastMove } = game ?? {};
  useEffect(() => {
    if (fen && lastMove) ground.current?.set({ fen, lastMove: [lastMove.slice(0, 2) as Key, lastMove.slice(2, 4) as Key] });
  }, [fen, lastMove]);

  const over = game?.winner !== undefined;
  const seat = (color: Color) =>
    game && (
      <div className={`seat ${over && game.winner !== color ? "beaten" : ""}`}>
        <PixelBot {...game.players[color]} />
        <span>{game.players[color].name}</span>
        <b><RankName rating={game.players[color].rating} place={game.players[color].place} /></b>
        <Clock ms={game.clocks[color]} running={game.clocks.running === color} warn={false} />
      </div>
    );
  return (
    <section className={`top-game ${game && !over ? "on" : ""}`}>
      <div ref={element} className="cg-wrap" />
      <div>
        {seat("black")}
        <div className="status">
          <h2>{game && over ? "Last top game" : "Top game"}</h2>
          {game && !over && (
            <p>
              Move {Math.ceil((game.moves + 1) / 2)}{game.watching > 0 && `, ${game.watching} watching`}
              <Link href={`/game/${game.id}`}>Watch</Link>
            </p>
          )}
          {game && over && <p>{game.winner ? `${game.players[game.winner].name} won` : "Draw"}</p>}
          {game === null && <p>Nobody’s playing right now. Find an opponent and you could be up here.</p>}
          {game === undefined && <p className="placeholder">&nbsp;<br />&nbsp;</p>}
        </div>
        {seat("white")}
      </div>
    </section>
  );
}
