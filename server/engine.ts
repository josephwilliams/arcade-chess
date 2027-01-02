import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import type { Line } from "../shared/chess";
import { EVAL_SEARCH, mayBeBlunder, PUZZLE_SEARCH, scoreReader, searchCommands, turnOf, type Eval, type Search, type SearchResult } from "../shared/uci";
import {
  BUSY_NODES,
  BUSY_PUZZLE_NODES,
  BUSY_WAIT_MS,
  CACHE_PLIES,
  CACHE_SIZE,
  EVAL_HASH_MB,
  EVAL_MAX_MS,
  EVAL_POOL_SIZE,
  MAX_QUEUE_MS,
} from "./tuning";

/** The same search on fewer nodes, for when the engines are swamped. */
const quicker = ({ options }: Search, nodes: number): Search => ({ options, go: `go nodes ${nodes} movetime ${EVAL_MAX_MS}` });
const BUSY_EVAL = quicker(EVAL_SEARCH, BUSY_NODES);
const BUSY_PUZZLE = quicker(PUZZLE_SEARCH, BUSY_PUZZLE_NODES);

class UciProcess {
  private child: ChildProcessWithoutNullStreams;
  private onLine: (line: string) => void = () => {};
  readonly ready: Promise<void>;

  constructor(onExit: () => void) {
    this.child = spawn(process.env.STOCKFISH_PATH ?? "stockfish");
    this.child.on("error", (error) => {
      console.error("Could not start Stockfish:", error.message);
      process.exit(1);
    });
    this.child.on("exit", onExit);
    this.child.stdin.on("error", () => {}); // reported through "exit"
    createInterface({ input: this.child.stdout }).on("line", (line) => this.onLine(line));
    this.ready = new Promise((resolve) => {
      this.onLine = (line) => line === "readyok" && resolve();
      this.child.stdin.write(`uci\nsetoption name Threads value 1\nsetoption name Hash value ${EVAL_HASH_MB}\nisready\n`);
    });
  }

  run(line: Line, search: Search): Promise<SearchResult> {
    return new Promise((resolve) => {
      const scores = scoreReader(turnOf(line));
      this.onLine = (output) => {
        if (output.startsWith("info ")) scores.read(output);
        else if (output.startsWith("bestmove ")) resolve({ eval: scores.result(), bestMove: output.split(" ")[1] });
      };
      this.child.stdin.write(`${searchCommands(line, search).join("\n")}\n`);
    });
  }

  kill() {
    this.child.removeAllListeners("exit");
    this.child.kill();
  }
}

interface Job {
  line: Line;
  search: Search;
  /** Run instead if the job waited for an engine. */
  busy?: Search;
  queuedAt: number;
  resolve: (result: PoolResult | null) => void;
}

/** `quick` if the search was cut short because the engines were busy. */
export type PoolResult = SearchResult & { quick: boolean };

export class EnginePool {
  private idle: UciProcess[] = [];
  private active = new Map<UciProcess, Job>();
  private queue: Job[] = [];
  private starting = new Set<UciProcess>();
  readonly ready: Promise<unknown>;

  constructor(size: number, private maxQueueMs = MAX_QUEUE_MS) {
    this.ready = Promise.all(Array.from({ length: size }, () => this.launch()));
  }

  /** How many searches have run, and how many of them were quicker ones. */
  readonly counts = { searches: 0, quick: 0 };

  /** Engines in all, running a search, and searches waiting for one. */
  load = () => ({ size: this.idle.length + this.active.size + this.starting.size, busy: this.active.size, queued: this.queue.length });

  /** Resolves to null if the search was dropped or its process died. Runs `busy` instead if it had to wait. */
  search(line: Line, search = EVAL_SEARCH, busy?: Search): Promise<PoolResult | null> {
    return new Promise((resolve) => {
      this.queue.push({ line, search, busy, queuedAt: Date.now(), resolve });
      this.drain();
    });
  }

  close() {
    for (const engine of [...this.idle, ...this.active.keys(), ...this.starting]) engine.kill();
  }

  private async launch() {
    const engine: UciProcess = new UciProcess(() => {
      console.error("A Stockfish process exited; replacing it");
      this.active.get(engine)?.resolve(null);
      this.active.delete(engine);
      this.starting.delete(engine);
      this.idle = this.idle.filter((other) => other !== engine);
      void this.launch();
    });
    this.starting.add(engine);
    await engine.ready;
    this.starting.delete(engine);
    this.idle.push(engine);
    this.drain();
  }

  private drain() {
    while (this.idle.length && this.queue.length) {
      const job = this.queue.shift()!;
      const waited = Date.now() - job.queuedAt;
      if (waited > this.maxQueueMs) {
        job.resolve(null);
        continue;
      }
      const quick = !!job.busy && waited >= BUSY_WAIT_MS;
      this.counts.searches++;
      if (quick) this.counts.quick++;
      const engine = this.idle.pop()!;
      this.active.set(engine, job);
      void engine.run(job.line, quick ? job.busy! : job.search).then((result) => {
        this.active.delete(engine);
        this.idle.push(engine);
        job.resolve({ ...result, quick });
        this.drain();
      });
    }
  }
}


/** Works out the effects for games between people, and plays the house games. Other bots run in the player's browser. */
export class Engines {
  private pool: EnginePool;
  private cache = new Map<string, Eval>();
  readonly ready: Promise<unknown>;

  private reporting: ReturnType<typeof setInterval>;

  constructor(size = EVAL_POOL_SIZE) {
    this.pool = new EnginePool(size);
    this.ready = this.pool.ready;
    // Says so in the log when the engines couldn't keep up, so it shows when to give the server more room.
    let last = { ...this.pool.counts };
    this.reporting = setInterval(() => {
      const { searches, quick } = this.pool.counts;
      if (quick > last.quick) console.log(`Busy: ${quick - last.quick} of ${searches - last.searches} searches in the last minute were quicker ones`);
      last = { searches, quick };
    }, 60_000);
    this.reporting.unref();
  }

  /** For the admin dashboard. */
  stats = () => ({ ...this.pool.load(), ...this.pool.counts });

  /** Every move gets a quick search, unless it's the one expected. A move that may be a blunder also gets the puzzle search. */
  analyse = async (line: Line, key: string, before: (Eval | null)[] = []): Promise<Eval | null> => {
    const cacheable = line.moves.length <= CACHE_PLIES;
    const cached = cacheable && this.cache.get(key);
    if (cached) return cached;
    const previous = before.at(-1);
    // The move the last search expected barely changes the score, so a quarter of searches can be skipped.
    if (previous?.bestMove && previous.bestMove === line.moves.at(-1)) return { score: previous.score, mate: previous.mate };
    let result = await this.pool.search(line, EVAL_SEARCH, BUSY_EVAL);
    if (result?.eval && mayBeBlunder(line, result.eval, previous)) result = (await this.pool.search(line, PUZZLE_SEARCH, BUSY_PUZZLE)) ?? result;
    const value = result?.eval ? { ...result.eval, bestMove: result.bestMove } : null;
    // A quicker search is good enough for now, but not to keep.
    if (cacheable && value && !result!.quick) {
      if (this.cache.size >= CACHE_SIZE) this.cache.delete(this.cache.keys().next().value!);
      this.cache.set(key, value);
    }
    return value;
  };

  /** A move for a bot the server plays itself, as on the homepage while no one else is playing. */
  play = async (line: Line, nodes: number): Promise<string | null> => {
    const result = await this.pool.search(line, { options: ["MultiPV value 1"], go: `go nodes ${nodes}` });
    return result?.bestMove && result.bestMove !== "(none)" ? result.bestMove : null;
  };

  close = () => {
    clearInterval(this.reporting);
    this.pool.close();
  };
}
