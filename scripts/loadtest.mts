/**
 * Plays simulated blitz games against a running engine pool and reports effect latency.
 * Usage: pnpm loadtest games.pgn <concurrent games> [engines]
 * Moves come from real games, at a 3+0 pace (a move every 1-4s per game).
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { Chess } from "chessops/chess";
import { parsePgn } from "chessops/pgn";
import { parseSan } from "chessops/san";
import { positionKey, STANDARD, standardUci } from "../shared/chess";
import type { Eval } from "../shared/uci";
import { Engines } from "../server/engine";
import { FX_DELAY_MS } from "../shared/tuning";

const [file, games = "50", size = "1"] = process.argv.slice(2);
const lines = parsePgn(readFileSync(file, "utf8")).map((game) => [...game.moves.mainline()].map(({ san }) => san));
const engines = new Engines(Number(size));
await engines.ready;

const DURATION_MS = 30_000;
const latencies: number[] = [];
let dropped = 0;
const until = performance.now() + DURATION_MS;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

await Promise.all(
  Array.from({ length: Number(games) }, async (_, i) => {
    for (let n = i; ; n++) {
      const pos = Chess.default();
      const moves: string[] = [];
      const evals: (Eval | null)[] = [];
      // Games are at different stages in real life, so start each one partway in.
      const skip = n === i ? Math.floor(Math.random() * 40) : 0;
      for (const san of lines[n % lines.length]) {
        const move = parseSan(pos, san);
        if (!move) break;
        moves.push(standardUci(pos, move));
        pos.play(move);
        if (moves.length <= skip || pos.isEnd()) continue;
        await sleep(1_000 + Math.random() * 3_000);
        if (performance.now() > until) return;
        const start = performance.now();
        void engines.analyse({ start: STANDARD, moves: [...moves] }, positionKey(pos), evals.slice(-2)).then((result) => {
          evals.push(result);
          if (result) latencies.push(performance.now() - start);
          else dropped++;
        });
      }
    }
  }),
);

await sleep(1_500);
latencies.sort((a, b) => a - b);
const total = latencies.length + dropped;
const late = dropped + latencies.filter((ms) => ms > FX_DELAY_MS).length;
const at = (q: number) => `${Math.round(latencies[Math.floor(latencies.length * q)])}ms`;
const memory = execSync("ps -axo rss,comm | grep -i '[s]tockfish' | awk '{s+=$1; n++} END {printf \"%d MB across %d processes\", s/1024, n}'");
console.log(
  `${games} games on ${size} engine(s): ${total} moves, median ${at(0.5)}, p95 ${at(0.95)}, ` +
    `late ${((100 * late) / total).toFixed(1)}%, Stockfish RSS ${memory}`,
);
engines.close();
process.exit();
