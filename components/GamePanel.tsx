import { makeSanAndPlay } from "chessops/san";
import { parseUci } from "chessops/util";
import { useEffect, useMemo, useRef } from "react";
import { startPosition, type Line } from "@/shared/chess";
import type { Color, Find } from "@/shared/protocol";
import { Badge } from "./Badge";

export interface FeedItem extends Find {
  key: number;
  side: Color;
}

/** The moves, Lichess style, over the badges both players have earned this game. */
export function GamePanel({ line, feed }: { line: Line; feed: FeedItem[] }) {
  const list = useRef<HTMLOListElement>(null);
  const sans = useMemo(() => {
    const pos = startPosition(line.start);
    return line.moves.map((uci) => makeSanAndPlay(pos, parseUci(uci)!));
  }, [line]);

  useEffect(() => {
    list.current!.scrollTop = list.current!.scrollHeight;
  }, [sans]);

  return (
    <>
      <ol ref={list} className="moves" aria-label="Moves">
        {Array.from({ length: Math.ceil(sans.length / 2) }, (_, i) => (
          <li key={i}>
            <span>{i + 1}</span>
            <span className={i * 2 === sans.length - 1 ? "last" : ""}>{sans[i * 2]}</span>
            <span className={i * 2 + 1 === sans.length - 1 ? "last" : ""}>{sans[i * 2 + 1]}</span>
          </li>
        ))}
      </ol>
      <ul className="feed" aria-label="Badges this game">
        {feed.length === 0 && <li className="empty">Badges land here</li>}
        {feed.map((item) => (
          <li key={item.key} className={item.side}>
            <Badge id={item.id} group={item.group} big={item.big} />
            <span>{item.name}</span>
            {item.isNew && <b>NEW</b>}
          </li>
        ))}
      </ul>
    </>
  );
}
