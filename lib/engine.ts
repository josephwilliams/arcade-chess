import type { Line } from "@/shared/chess";
import { EVAL_SEARCH, FULL_STRENGTH, scoreReader, searchCommands, strengthFor, turnOf, type Search, type SearchResult } from "@/shared/uci";

/**
 * Stockfish in this browser, for games against bots. Never use it in a game between people:
 * those effects come from the server, so nobody's browser ever holds an eval.
 */
class BrowserEngine {
  private worker = new Worker("/engine/stockfish-19-lite-single.js");
  private last: Promise<unknown> = Promise.resolve();

  /** One search at a time, in order. */
  search(line: Line, search: Search): Promise<SearchResult> {
    const result = this.last.then(() => this.run(line, search));
    this.last = result;
    return result;
  }

  private run(line: Line, search: Search): Promise<SearchResult> {
    return new Promise((resolve) => {
      const scores = scoreReader(turnOf(line));
      this.worker.onmessage = ({ data }: MessageEvent<string>) => {
        if (data.startsWith("info ")) scores.read(data);
        else if (data.startsWith("bestmove ")) resolve({ eval: scores.result(), bestMove: data.split(" ")[1] });
      };
      for (const command of searchCommands(line, search)) this.worker.postMessage(command);
    });
  }
}

let engine: BrowserEngine | null = null;
const get = () => (engine ??= new BrowserEngine());

/** Starts downloading it before the first move needs it. */
export const prepareEngine = () => void get();
export const analyse = async (line: Line, { options, go } = EVAL_SEARCH) => (await get().search(line, { options: [...FULL_STRENGTH, ...options], go })).eval;
export const bestMove = async (line: Line, rating: number) => (await get().search(line, strengthFor(rating))).bestMove;
