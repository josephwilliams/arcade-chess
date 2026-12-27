/**
 * Runs real games through the live eval + effects pipeline and reports how often each effect fires.
 * Usage: pnpm replay games.pgn [--verbose]
 */
import { readFileSync } from "node:fs";
import { parsePgn, startingPosition } from "chessops/pgn";
import { parseSan } from "chessops/san";
import { Chess } from "chessops/chess";
import { positionKey, STANDARD, standardUci } from "../shared/chess";
import type { Eval } from "../shared/uci";
import { DRAWN, initialFxState, nextFx, START } from "../shared/effects";
import { sacrificeOf, tookOn } from "../shared/sacrifice";
import { Engines } from "../server/engine";

const [file, verbose] = process.argv.slice(2);
const games = parsePgn(readFileSync(file, "utf8")).filter((game) => startingPosition(game.headers).isOk);
const engines = new Engines();
const totals: Record<string, number> = {};
const gamesWith: Record<string, number> = {};
let plies = 0;
/** Cracks against a side that is still clearly winning: likely noise rather than drama. */
let cracksWhileWinning = 0;

await Promise.all(
  games.map(async (game, index) => {
    const pos = Chess.default();
    const moves: string[] = [];
    const evals: (Eval | null)[] = [START];
    const sans: string[] = [];
    for (const { san } of game.moves.mainline()) {
      const move = parseSan(pos, san);
      if (!move) break;
      moves.push(standardUci(pos, move));
      sans.push(san);
      pos.play(move);
      evals.push(pos.isEnd() ? (pos.isCheckmate() ? null : DRAWN) : await analyse([...moves], positionKey(pos), evals.slice(-2)));
    }
    let state = initialFxState;
    const log: string[] = [];
    const seen = new Set<string>();
    for (let ply = 1; ply < evals.length; ply++) {
      plies++;
      const mover = ply % 2 ? "white" : "black";
      const step = nextFx(state, {
        ply,
        mover,
        checkmate: ply === moves.length && pos.isCheckmate(),
        now: evals[ply],
        previous: evals[ply - 1],
        beforePrevious: evals[ply - 2] ?? null,
        offer: sacrificeOf({ start: STANDARD, moves: moves.slice(0, ply) }),
        took: tookOn({ start: STANDARD, moves: moves.slice(0, ply) }),
      });
      state = step.state;
      const { effect, side } = step.fx;
      if (!effect) continue;
      totals[effect] = (totals[effect] ?? 0) + 1;
      seen.add(effect);
      const moverScore = (evals[ply]?.score ?? 0) * (mover === "white" ? 1 : -1);
      if (effect === "crack" && moverScore >= 5) cracksWhileWinning++;
      log.push(`${Math.ceil(ply / 2)}${ply % 2 ? "." : "…"}${sans[ply - 1]} ${effect}:${side} (${evals[ply - 1]?.score}→${evals[ply]?.score})`);
    }
    for (const effect of seen) gamesWith[effect] = (gamesWith[effect] ?? 0) + 1;
    if (verbose) console.log(`Game ${index + 1} (${game.headers.get("WhiteElo")} v ${game.headers.get("BlackElo")}): ${log.join("; ") || "quiet"}`);
  }),
);

/** Retries searches the pool drops, since the whole batch is queued at once. */
async function analyse(moves: string[], key: string, before: (Eval | null)[]): Promise<Eval | null> {
  for (;;) {
    const result = await engines.analyse({ start: STANDARD, moves }, key, before);
    if (result) return result;
  }
}

console.log(`${games.length} games, ${plies} plies`);
console.table(
  Object.fromEntries(
    Object.entries(totals).map(([effect, count]) => [
      effect,
      { perGame: +(count / games.length).toFixed(2), gamesWithIt: `${Math.round((100 * gamesWith[effect]) / games.length)}%` },
    ]),
  ),
);
console.log(`Cracks while the blundering side is still +5 or better: ${cracksWhileWinning}`);
engines.close();
