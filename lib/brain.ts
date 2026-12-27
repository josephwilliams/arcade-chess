import { makeUci } from "chessops/util";
import { positionAfter, type Line } from "@/shared/chess";
import { DRAWN, initialFxState, nextFx, balanceOf, START, type FxState } from "@/shared/effects";
import type { Color, Fx, Balance } from "@/shared/protocol";
import { sacrificeOf, tookOn } from "@/shared/sacrifice";
import { BOT_DELAY_MS, FX_DELAY_MS } from "@/shared/tuning";
import { mayBeBlunder, PUZZLE_SEARCH, strengthFor, type Eval } from "@/shared/uci";
import { analyse, bestMove, prepareEngine } from "./engine";

interface Job {
  bot: Color;
  rating: number;
  /** Plays the bot's moves. Leave out when only watching. */
  play?: (uci: string, ply: number) => void;
  onFx: (fx: Fx) => void;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function randomMove(line: Line): string {
  const pos = positionAfter(line.moves, line.start);
  const moves = [...pos.allDests()].flatMap(([from, dests]) => [...dests].map((to) => ({ from, to })));
  const { from, to } = moves[Math.floor(Math.random() * moves.length)];
  const promotes = pos.board.getRole(from) === "pawn" && (to < 8 || to >= 56);
  return makeUci({ from, to, promotion: promotes ? "queen" : undefined });
}

/** Runs a bot game in this browser: picks the bot's moves and works out the effects. */
export class BotBrain {
  private evals: Promise<Eval | null>[] = [];
  private state: FxState = initialFxState;
  /** Goes up whenever the game jumps, so work started before that is dropped. */
  private version = 0;

  constructor(private job: Job) {
    prepareEngine();
  }

  /** Picks the game up from here, after loading the page or taking a move back. */
  sync(line: Line, playing: boolean) {
    this.version++;
    this.state = initialFxState;
    const ply = line.moves.length;
    this.evals = [];
    // The next effect compares against the last two positions.
    for (let i = Math.max(0, ply - 1); i <= ply; i++) this.evals[i] = this.evaluate({ ...line, moves: line.moves.slice(0, i) }, this.evals[i - 1]);
    if (playing) this.think(line);
  }

  /** Call after every move, whoever made it. */
  moved(line: Line) {
    const ply = line.moves.length;
    const { version } = this;
    this.evals[ply] = this.evaluate(line, this.evals[ply - 1]);
    const due = wait(FX_DELAY_MS);
    const offer = sacrificeOf(line);
    const took = tookOn(line);
    void Promise.all([this.evals[ply], this.evals[ply - 1], this.evals[ply - 2], due]).then(([now, previous, beforePrevious]) => {
      if (version !== this.version) return;
      const { state, fx } = nextFx(this.state, {
        ply,
        mover: ply % 2 ? "white" : "black",
        checkmate: positionAfter(line.moves, line.start).isCheckmate(),
        now: now ?? null,
        previous: previous ?? null,
        beforePrevious: beforePrevious ?? null,
        offer,
        took,
      });
      this.state = state;
      this.job.onFx(fx);
    });
    this.think(line);
  }

  /** How things stand on the board right now. */
  async balance(): Promise<Balance | undefined> {
    const now = await this.evals.at(-1);
    return now ? balanceOf(now) : undefined;
  }

  stop() {
    this.version++;
  }

  private async evaluate(line: Line, previous: Promise<Eval | null> | undefined): Promise<Eval | null> {
    if (!line.moves.length) return START;
    const pos = positionAfter(line.moves, line.start);
    if (pos.isEnd()) return pos.isCheckmate() ? null : DRAWN;
    const now = await analyse(line);
    return now && mayBeBlunder(line, now, await previous) ? ((await analyse(line, PUZZLE_SEARCH)) ?? now) : now;
  }

  private think(line: Line) {
    const { play, bot, rating } = this.job;
    const pos = positionAfter(line.moves, line.start);
    if (!play || pos.turn !== bot || pos.isEnd()) return;
    const { version } = this;
    const pick = Math.random() < strengthFor(rating).random ? randomMove(line) : bestMove(line, rating);
    const delay = BOT_DELAY_MS.min + Math.random() * (BOT_DELAY_MS.max - BOT_DELAY_MS.min);
    void Promise.all([pick, wait(delay)]).then(([uci]) => {
      if (version === this.version) play(uci, line.moves.length + 1);
    });
  }
}
