"use client";

import { makeSanAndPlay, makeSanVariation } from "chessops/san";
import { parseUci } from "chessops/util";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { finalScore, LINES_SHOWN, type Mark, markOf, playedLike, type Score, scoreText, winningChance } from "@/lib/analysis";
import type { Study } from "@/lib/study";
import { positionAfter, startPosition, type Line } from "@/shared/chess";
import type { Color } from "@/shared/protocol";
import { lichessUrl } from "@/shared/replay";
import { Board, type BoardHandle } from "./Board";
import { PixelBot } from "./PixelBot";
import { useEngine, useScores } from "./useEngine";
import { RankName } from "./RankEmblem";

const other = (color: Color): Color => (color === "white" ? "black" : "white");
const moverOf = (ply: number): Color => (ply % 2 ? "white" : "black");
/** Moves shown of each of the engine's lines. The rest wouldn't fit. */
const LINE_MOVES = 12;
const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -Infinity, Home: -Infinity, ArrowDown: Infinity, End: Infinity };

function sansOf({ start, moves }: Line): string[] {
  const pos = startPosition(start);
  return moves.map((uci) => makeSanAndPlay(pos, parseUci(uci)!));
}

/** A game that's over, with Stockfish running in this browser. Never show it while the game is still going. */
export function Analysis({ study }: { study: Study }) {
  const { line: game, players, winner, ending, played } = study;
  const { start, moves } = game;
  const [view, setView] = useState(study.view);
  const [on, setOn] = useState(true);
  /** The moves we're walking along: the game's, or the visitor's own after leaving the game. */
  const [{ path, ply }, setPlace] = useState({ path: moves, ply: moves.length });
  const board = useRef<BoardHandle>(null);

  const line = useMemo(() => ({ start, moves: path.slice(0, ply) }), [start, path, ply]);
  const pos = useMemo(() => positionAfter(line.moves, line.start), [line]);
  const report = useEngine(line, on);
  const scores = useScores(game, on);
  const fresh = on && report?.line === line ? report : null;
  /** How many moves of the game come before the visitor's own, or null if there are none. */
  const left = path === moves ? null : path.findIndex((uci, i) => uci !== moves[i]);

  const step = useCallback((by: number) => {
    setPlace(({ path, ply }) => ({ path, ply: Math.max(0, Math.min(path.length, ply + by)) }));
  }, []);
  /** To a move of the game. Anything past the point where the visitor left it drops their own moves. */
  const goTo = useCallback((at: number) => setPlace(({ path }) => ({ path: path.slice(0, at).every((uci, i) => uci === moves[i]) ? path : moves, ply: at })), [moves]);
  const play = useCallback((uci: string) => {
    setPlace(({ path, ply }) => {
      if (path[ply] === uci) return { path, ply: ply + 1 };
      const next = [...path.slice(0, ply), uci];
      return { path: next.every((uci, i) => uci === moves[i]) ? moves : next, ply: ply + 1 };
    });
  }, [moves]);

  useEffect(() => board.current?.show(line.moves, true), [line]);
  const ideas = fresh?.lines.map(({ moves }) => moves[0]).join(" ") ?? "";
  useEffect(() => board.current?.point(ideas ? ideas.split(" ") : []), [ideas, line]);

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const by = STEPS[event.key];
      if (!by || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      step(by);
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, [step]);

  const over = pos.isEnd() ? (pos.isCheckmate() ? "Checkmate" : pos.isStalemate() ? "Stalemate" : "Draw") : null;
  const score = over ? finalScore(pos) : (fresh?.lines[0].score ?? (left === null || ply <= left ? scores[ply] : undefined));
  // Until there's a verdict on this position, the bar stays where it was.
  const share = (winningChance(score ?? report?.lines[0].score ?? { pawns: 0, mate: null }) + 1) / 2;
  const marks = useMemo(() => {
    const all = new Map<number, Mark>();
    scores.forEach((after, i) => {
      const mark = i > 0 && markOf(scores[i - 1], after, moverOf(i));
      if (mark) all.set(i, mark);
    });
    return all;
  }, [scores]);
  const blunders = useMemo(() => new Set([...marks].flatMap(([ply, { mark }]) => (mark === "??" ? [ply] : []))), [marks]);
  // The mark for the move just played sits on the square it went to, when it's a move of the game.
  const shown = ply > 0 && (left === null || ply <= left) ? marks.get(ply) : undefined;
  const markAt = (() => {
    if (!shown) return null;
    const to = path[ply - 1].slice(2, 4);
    const [file, rank] = [to.charCodeAt(0) - 97, Number(to[1]) - 1];
    const [x, y] = view === "white" ? [file, 7 - rank] : [7 - file, rank];
    return { left: `${x * 12.5}%`, top: `${y * 12.5}%` };
  })();
  const suggestions = useMemo(
    () => fresh?.lines.map(({ score, moves }) => ({
      first: moves[0],
      score: scoreText(score),
      text: makeSanVariation(pos, moves.slice(0, LINE_MOVES).map((uci) => parseUci(uci)!)),
    })) ?? [],
    [fresh, pos],
  );

  /** How well each side played this game, as a rank, once Stockfish has scored every move. */
  const like = useMemo(() => ({ white: playedLike(scores, moves.length, "white"), black: playedLike(scores, moves.length, "black") }), [scores, moves.length]);

  const strip = (color: Color) => {
    const { name = color === "white" ? "White" : "Black", rating, ...look } = players[color];
    const count = [...blunders].filter((ply) => moverOf(ply) === color).length;
    return (
      <section className={`strip ${color} ${color === view ? "bottom" : "top"}`}>
        <PixelBot {...look} mood={winner === color ? "dance" : winner ? "cry" : "float"} />
        {/* Who, on top; how they played, quieter, underneath. */}
        <div>
          <strong>{name}</strong>
          {rating !== undefined && <RankName rating={rating} />}
        </div>
        {(like[color] !== null || count > 0) && (
          <p>
            {like[color] !== null && (
              <span className="played-like">
                Played like <RankName rating={like[color]} />
              </span>
            )}
            {count > 0 && <b>{count === 1 ? "1 blunder" : `${count} blunders`}</b>}
          </p>
        )}
      </section>
    );
  };

  return (
    <main className="analysis" data-view={view}>
      <h1 className="sr-only">Analysis</h1>
      {strip(other(view))}
      <div className={`eval-bar ${on ? "" : "off"}`} style={{ "--share": share } as CSSProperties} aria-hidden><i /></div>
      <div className="stage">
        <Board ref={board} orientation={view} start={start} bothSides onMove={play} />
        {shown && markAt && <b className="move-mark" data-mark={shown.mark} style={markAt} aria-label={shown.name}>{shown.mark}</b>}
      </div>
      {strip(view)}
      <div className="steps">
        <button className="button" aria-label="First move" disabled={ply === 0} onClick={() => step(-Infinity)}>|&lt;</button>
        <button className="button" aria-label="Previous move" disabled={ply === 0} onClick={() => step(-1)}>&lt;</button>
        <button className="button" aria-label="Next move" disabled={ply === path.length} onClick={() => step(1)}>&gt;</button>
        <button className="button" aria-label="Last move" disabled={ply === path.length} onClick={() => step(Infinity)}>&gt;|</button>
        <button className="button" onClick={() => setView(other)}>Flip</button>
      </div>
      <section className="engine">
        <div>
          <button role="switch" aria-checked={on} onClick={() => setOn(!on)}><i />Engine</button>
          <strong>{on && score && !over ? scoreText(score) : ""}</strong>
          <span>{fresh ? `Depth ${fresh.depth}` : ""}</span>
        </div>
        <ol>
          {Array.from({ length: LINES_SHOWN }, (_, i) => (
            <li key={i}>
              {suggestions[i] ? (
                <button onClick={() => play(suggestions[i].first)}><b>{suggestions[i].score}</b>{suggestions[i].text}</button>
              ) : (
                i === 0 && !fresh && (over ?? (on ? "Thinking…" : "Turn the engine on to see the best moves"))
              )}
            </li>
          ))}
        </ol>
      </section>
      <Graph scores={scores} count={moves.length + 1} at={left === null ? ply : Math.min(ply, left)} blunders={blunders} onPick={goTo} />
      <MoveList game={game} path={path} left={left} ply={ply} marks={marks} onGame={goTo} onOwn={(ply) => setPlace({ path, ply })} onDrop={(ply) => setPlace({ path: moves, ply })}>
        <li className="ending">
          <strong>{ending}</strong>
          {played && <span>{played}</span>}
        </li>
      </MoveList>
      <div className="links">
        <a href={lichessUrl(game, view)} target="_blank" rel="noreferrer">Analyze on Lichess</a>
        <Link href="/">New game</Link>
      </div>
    </main>
  );
}

interface MoveListProps {
  game: Line;
  path: string[];
  left: number | null;
  ply: number;
  marks: Map<number, Mark>;
  onGame(ply: number): void;
  onOwn(ply: number): void;
  /** Forgets the visitor's own moves. */
  onDrop(ply: number): void;
  children: React.ReactNode;
}

/** The game's moves, with the visitor's own in a row of their own where they left it. */
function MoveList({ game, path, left, ply, marks, onGame, onOwn, onDrop, children }: MoveListProps) {
  const list = useRef<HTMLOListElement>(null);
  const sans = useMemo(() => sansOf(game), [game]);
  const own = useMemo(() => (left === null ? [] : sansOf({ start: game.start, moves: path }).slice(left)), [game, path, left]);
  const rows = Math.ceil(sans.length / 2);

  // Scrolls the list itself, never the page.
  useEffect(() => {
    const box = list.current!;
    const row = box.querySelector("[aria-current]")?.closest("li");
    if (!row) return void (box.scrollTop = 0);
    if (ply === game.moves.length) return void (box.scrollTop = box.scrollHeight);
    const top = row.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top + row.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top - (box.clientHeight - row.offsetHeight) / 2;
  }, [ply, path, game]);

  const move = (at: number) => {
    const current = at === ply && (left === null || at <= left);
    const mark = marks.get(at);
    return (
      <button key={at} data-mark={mark?.mark} aria-current={current || undefined} onClick={() => onGame(at)}>
        {sans[at - 1]}
        {mark && <b aria-label={mark.name}>{mark.mark}</b>}
      </button>
    );
  };

  return (
    <ol ref={list} className="moves" aria-label="Moves">
      {Array.from({ length: rows }, (_, i) => [
        <li key={i}>
          <span>{i + 1}</span>
          {move(i * 2 + 1)}
          {i * 2 + 2 <= sans.length && move(i * 2 + 2)}
        </li>,
        left !== null && i === Math.min(rows - 1, left >> 1) && (
          <li key="own" className="own">
            <b>Your moves</b>
            {own.map((san, n) => {
              const at = left + n + 1;
              const number = at % 2 ? `${(at + 1) / 2}. ` : n ? "" : `${at / 2}… `;
              return <button key={at} aria-current={at === ply || undefined} onClick={() => onOwn(at)}>{number}{san}</button>;
            })}
            <button className="drop" onClick={() => onDrop(left)}>Back to the game</button>
          </li>
        ),
      ])}
      {children}
    </ol>
  );
}

interface GraphProps {
  scores: Score[];
  /** Positions in the game, so the graph keeps its scale while the scores come in. */
  count: number;
  at: number;
  blunders: Set<number>;
  onPick(ply: number): void;
}

/** Who was winning, move by move: up for White, down for Black. Press or drag to go there. */
function Graph({ scores, count, at, blunders, onPick }: GraphProps) {
  const heights = scores.map((score) => 50 - 50 * winningChance(score));
  const bars = (white: boolean) => heights.map((y, i) => (y < 50 === white ? `M${i} 50V${y}h1V50z` : "")).join("");
  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    onPick(Math.max(0, Math.min(count - 1, Math.floor(((event.clientX - left) / width) * count))));
  };
  return (
    <div className="graph" role="img" aria-label="Who was winning, move by move" onPointerDown={pick} onPointerMove={(event) => event.buttons && pick(event)}>
      <svg viewBox={`0 0 ${count} 100`} preserveAspectRatio="none" shapeRendering="crispEdges">
        <path className="white" d={bars(true)} />
        <path className="black" d={bars(false)} />
      </svg>
      <b style={{ left: `${((at + 0.5) / count) * 100}%` }} />
      {[...blunders].map((ply) => (
        <i key={ply} style={{ left: `${((ply + 0.5) / count) * 100}%`, top: `${heights[ply]}%` }} />
      ))}
    </div>
  );
}
