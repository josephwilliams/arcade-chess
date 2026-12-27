import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnalysisEngine, finalScore, LINES_SHOWN, type Report, type Score } from "@/lib/analysis";
import { positionAfter, type Line } from "@/shared/chess";
import type { Search } from "@/shared/uci";

const DEEP: Search = { options: [`MultiPV value ${LINES_SHOWN}`], go: "go depth 24 movetime 15000" };
/** Under a tenth of a second a position, which is enough to spot a blunder. */
const QUICK: Search = { options: ["MultiPV value 1"], go: "go nodes 40000" };

function onVisibility(listener: () => void) {
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
}
const useVisible = () => useSyncExternalStore(onVisibility, () => document.visibilityState === "visible", () => true);

/** Thinks about one position for as long as it's on screen. Also says which position that was. */
export function useEngine(line: Line, on: boolean): (Report & { line: Line }) | null {
  const engine = useRef<AnalysisEngine | null>(null);
  const [report, setReport] = useState<(Report & { line: Line }) | null>(null);
  const visible = useVisible();

  useEffect(() => {
    if (!on) return;
    const worker = new AnalysisEngine();
    engine.current = worker;
    return () => {
      engine.current = null;
      worker.close();
    };
  }, [on]);

  useEffect(() => {
    const pos = positionAfter(line.moves, line.start);
    if (!on || !visible || pos.isEnd()) return;
    const choices = [...pos.allDests().values()].reduce((sum, dests) => sum + dests.size(), 0);
    engine.current!.search({ line, search: DEEP, lines: Math.min(LINES_SHOWN, choices), onReport: (next) => setReport({ ...next, line }) });
    return () => engine.current?.stop();
  }, [line, on, visible]);

  return report;
}

/** A quick look at every position of a game, in order, for the graph. Runs once, next to the engine above. */
export function useScores(game: Line, on: boolean): Score[] {
  const [scores, setScores] = useState<Score[]>([]);
  const done = useRef<Score[]>([]);
  const visible = useVisible();

  useEffect(() => {
    if (!on || !visible || done.current.length > game.moves.length) return;
    const worker = new AnalysisEngine();
    const add = (score: Score) => {
      done.current = [...done.current, score];
      setScores(done.current);
      next();
    };
    function next() {
      const ply = done.current.length;
      if (ply > game.moves.length) return worker.close();
      const line = { start: game.start, moves: game.moves.slice(0, ply) };
      const pos = positionAfter(line.moves, line.start);
      if (pos.isEnd()) return add(finalScore(pos));
      let score: Score = { pawns: 0, mate: null };
      worker.search({ line, search: QUICK, lines: 1, onReport: ({ lines }) => (score = lines[0].score), onDone: () => add(score) });
    }
    next();
    return worker.close;
  }, [game, on, visible]);

  return scores;
}
