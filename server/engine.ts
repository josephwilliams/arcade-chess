import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import type { Line } from "../shared/chess";
import { EVAL_SEARCH, mayBeBlunder, PUZZLE_SEARCH, scoreReader, searchCommands, turnOf, type Eval, type Search, type SearchResult } from "../shared/uci";
import {
  CACHE_PLIES,
  CACHE_SIZE,
  EVAL_HASH_MB,
  EVAL_POOL_SIZE,
  MAX_QUEUE_MS,
} from "./tuning";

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
  queuedAt: number;
  resolve: (result: SearchResult | null) => void;
}

export class EnginePool {
  private idle: UciProcess[] = [];
  private active = new Map<UciProcess, Job>();
  private queue: Job[] = [];
  private starting = new Set<UciProcess>();
  readonly ready: Promise<unknown>;

  constructor(size: number, private maxQueueMs = MAX_QUEUE_MS) {
    this.ready = Promise.all(Array.from({ length: size }, () => this.launch()));
  }

  /** Resolves to null if the search was dropped or its process died. */
  search(line: Line, search = EVAL_SEARCH): Promise<SearchResult | null> {
    return new Promise((resolve) => {
      this.queue.push({ line, search, queuedAt: Date.now(), resolve });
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
      if (Date.now() - job.queuedAt > this.maxQueueMs) {
        job.resolve(null);
        continue;
      }
      const engine = this.idle.pop()!;
      this.active.set(engine, job);
      void engine.run(job.line, job.search).then((result) => {
        this.active.delete(engine);
        this.idle.push(engine);
        job.resolve(result);
        this.drain();
      });
    }
  }
}


/** Works out the effects for games between people. Bots run in the player's browser. */
export class Engines {
  private pool: EnginePool;
  private cache = new Map<string, Eval>();
  readonly ready: Promise<unknown>;

  constructor(size = EVAL_POOL_SIZE) {
    this.pool = new EnginePool(size);
    this.ready = this.pool.ready;
  }

  /** Every move gets a full search. A swing big enough to be a blunder also gets the puzzle search. */
  analyse = async (line: Line, key: string, before: (Eval | null)[] = []): Promise<Eval | null> => {
    const cacheable = line.moves.length <= CACHE_PLIES;
    const cached = cacheable && this.cache.get(key);
    if (cached) return cached;
    let result = await this.pool.search(line);
    if (result?.eval && mayBeBlunder(result.eval, before.at(-1))) result = (await this.pool.search(line, PUZZLE_SEARCH)) ?? result;
    if (cacheable && result?.eval) {
      if (this.cache.size >= CACHE_SIZE) this.cache.delete(this.cache.keys().next().value!);
      this.cache.set(key, result.eval);
    }
    return result?.eval ?? null;
  };

  close = () => this.pool.close();
}
