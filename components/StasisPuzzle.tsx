"use client";

import { Chessground } from "@lichess-org/chessground";
import type { Api } from "@lichess-org/chessground/api";
import type { Key } from "@lichess-org/chessground/types";
import { chessgroundDests } from "chessops/compat";
import { makeFen } from "chessops/fen";
import { useEffect, useRef, useState } from "react";
import { playSound } from "@/lib/sound";
import { startPosition } from "@/shared/chess";
import { stasisMove } from "@/shared/stasis";
import type { Mission } from "@/shared/story";
import { Effects, type EffectsHandle } from "./Effects";

/** What the shape looks like. Mates explain themselves. */
const BLUEPRINTS: Record<string, string[]> = {
  "pawn-diamond": [".#.", "#.#", ".#."],
  arrowhead: ["..#..", ".#.#.", "#...#"],
  "pawn-cube": ["##", "##"],
  "chain-of-command": ["....#", "...#.", "..#..", ".#...", "#...."],
};

/** The enemy is frozen: White plays a few moves in a row to build something. */
export function StasisPuzzle({ mission, onSolved }: { mission: Mission; onSolved: (moves: string[]) => void }) {
  const puzzle = mission.puzzle!;
  const element = useRef<HTMLDivElement>(null);
  const ground = useRef<Api | null>(null);
  const effects = useRef<EffectsHandle>(null);
  const [moves, setMoves] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [solved, setSolved] = useState(false);

  const replay = (line: string[]) => {
    const pos = startPosition({ fen: puzzle.fen, chess960: false });
    line.forEach((uci, i) => stasisMove(puzzle, pos, uci, i + 1));
    return pos;
  };

  function draw(line: string[], playable = true) {
    const pos = replay(line);
    const last = line.at(-1);
    ground.current?.set({
      fen: makeFen(pos.toSetup()),
      turnColor: "white",
      lastMove: last ? [last.slice(0, 2) as Key, last.slice(2, 4) as Key] : [],
      movable: { color: playable ? "white" : undefined, dests: playable ? chessgroundDests(pos) : new Map() },
      drawable: { autoShapes: [] },
    });
  }

  function show(line: string[], playable = true) {
    draw(line, playable);
    setMoves(line);
  }

  function play(from: Key, to: Key) {
    const uci = from + to;
    const pos = replay(moves);
    const capture = pos.board.occupied.size();
    const step = stasisMove(puzzle, pos, uci, moves.length + 1);
    const line = [...moves, uci];
    if (step === "illegal") return show(moves);
    if (step === "check") {
      setNote("That would be check, and check wakes everyone up. Only the last move can do that.");
      return show(moves);
    }
    playSound(pos.board.occupied.size() < capture ? "capture" : "move");
    effects.current?.move(from, to, "white", pos.board.occupied.size() < capture, null, 0);
    show(line, step === "ok");
    if (step === "solved") {
      setSolved(true);
      setNote("It works!");
      playSound("zap");
      effects.current?.play({ effect: "explosion", side: "white", intensity: 5 }, to);
      setTimeout(() => onSolved(line), 2_000);
    } else if (step === "out") {
      setNote("The freeze wore off. Start over.");
      playSound("defeat");
    } else setNote("");
  }

  const latest = useRef(play);
  useEffect(() => {
    latest.current = play;
  });
  useEffect(() => {
    const api = Chessground(element.current!, {
      animation: { duration: 150 },
      premovable: { enabled: false },
      drawable: { enabled: false, visible: true },
      movable: { free: false, events: { after: (from, to) => latest.current(from, to) } },
    });
    ground.current = api;
    draw([]);
    return () => api.destroy();
    // The board is set up once per puzzle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle]);

  function hint() {
    const solution = puzzle.solution.split(" ");
    const onTrack = moves.every((uci, i) => uci === solution[i]);
    const line = onTrack ? moves : [];
    show(line);
    setNote(onTrack ? "" : "Back to the start, then try this.");
    const next = solution[line.length];
    ground.current?.set({ drawable: { autoShapes: [{ orig: next.slice(0, 2) as Key, dest: next.slice(2, 4) as Key, brush: "yellow" }] } });
  }

  const left = puzzle.moves - moves.length;
  const blueprint = BLUEPRINTS[puzzle.feat];
  return (
    <section className="stasis">
      <Effects ref={effects} orientation="white" advantage="white" level={0}>
        <div className="board frozen">
          <div ref={element} className="cg-wrap" />
        </div>
      </Effects>
      <div className="stasis-info">
        <h2>{mission.title}</h2>
        <p>{mission.goal.text}. Only you can move.</p>
        {blueprint && (
          <div className="blueprint" role="img" aria-label="The shape to build, in pawns" style={{ gridTemplateColumns: `repeat(${blueprint[0].length}, 1.5rem)` }}>
            {blueprint.join("").split("").map((cell, i) => <i key={i} className={cell === "#" ? "on" : ""} />)}
          </div>
        )}
        <p className="charge" aria-label={`${left} moves left`}>
          {Array.from({ length: puzzle.moves }, (_, i) => <i key={i} className={i < left ? "on" : ""} />)}
          <span>{left} {left === 1 ? "move" : "moves"} left</span>
        </p>
        <p role="status">{note}</p>
        <div className="controls">
          <button className="button" disabled={!moves.length || solved} onClick={() => { setNote(""); show(moves.slice(0, -1)); }}>Undo</button>
          <button className="button" disabled={!moves.length || solved} onClick={() => { setNote(""); show([]); }}>Start over</button>
          <button className="button" disabled={solved} onClick={hint}>Hint</button>
        </div>
      </div>
    </section>
  );
}
