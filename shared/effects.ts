import type { Color, EffectName, Fx, Balance } from "./protocol";
import type { Offer } from "./sacrifice";
import type { Eval } from "./uci";
import { BRUTALITY_SWING, EXPLOSION_SWING, FINISH_FROM_PLY, FINISH_REARM, LEVEL_1, LEVEL_2, MIN_SWING, PUZZLE, PUZZLE_MOVES, STILL_LOST } from "./tuning";

export interface FxState {
  advantage: Color | null;
  level: 0 | 1 | 2;
  /** Sides that already had their FINISH THEM and haven't lost the win since. */
  finishing: Color[];
  /** The side the last move handed a blunder to, until it replies. */
  chance: Color | null;
  /** Material the last move put up for the taking, the engine not minding. A sacrifice if it's taken right away. */
  offer: (Offer & { side: Color }) | null;
}

export const initialFxState: FxState = { advantage: null, level: 0, finishing: [], chance: null, offer: null };

interface Input {
  ply: number;
  mover: Color;
  checkmate: boolean;
  now: Eval | null;
  /** Before this move. */
  previous: Eval | null;
  /** Before the opponent's last move. */
  beforePrevious: Eval | null;
  /** What the move put up for the taking, by the rules: `sacrificeOf`. */
  offer: Offer | null;
  /** Where the move captured, if it did: `tookOn`. */
  took: string | null;
}

const other = (color: Color): Color => (color === "white" ? "black" : "white");
const pawnsFor = (color: Color, score: number) => (color === "white" ? score : -score);
const scoreFor = (color: Color, { score }: Eval) => pawnsFor(color, score);
const intensityOf = (swing: number) => Math.max(1, Math.min(5, Math.round(swing / 4)));

function glow(state: FxState, now: Eval): Pick<FxState, "advantage" | "level"> {
  const leader: Color = now.score >= 0 ? "white" : "black";
  const lead = Math.abs(now.score);
  const current = state.advantage === leader ? state.level : 0;
  if (lead >= (current === 2 ? LEVEL_2.exit : LEVEL_2.enter)) return { advantage: leader, level: 2 };
  if (lead >= (current >= 1 ? LEVEL_1.exit : LEVEL_1.enter)) return { advantage: leader, level: 1 };
  return { advantage: null, level: 0 };
}

export function nextFx(state: FxState, input: Input): { state: FxState; fx: Fx } {
  const { ply, mover, checkmate, now, previous, beforePrevious, offer, took } = input;

  if (checkmate) {
    const next: FxState = { ...state, advantage: mover, level: 2, chance: null, offer: null };
    return { state: next, fx: { ply, effect: "fatality", side: mover, intensity: 5, advantage: mover, level: 2 } };
  }
  // The search missed its deadline: nothing to show, keep the glow as it was.
  if (!now) {
    return { state: { ...state, chance: null, offer: null }, fx: { ply, effect: null, side: null, intensity: 0, advantage: state.advantage, level: state.level } };
  }

  const { advantage, level } = glow(state, now);
  const finishing = state.finishing.filter((color) => scoreFor(color, now) >= FINISH_REARM);
  const base = { ply, advantage, level };
  const lead = scoreFor(mover, now);
  const dropped = previous ? scoreFor(mover, previous) - lead : 0;
  const blundered = lead < STILL_LOST && dropped >= MIN_SWING;
  // Shown only if it's taken, so nobody is tipped off before deciding whether to take it.
  const pending = offer && previous && lead > -STILL_LOST && dropped < MIN_SWING ? { ...offer, side: mover } : null;
  const result = (effect: EffectName | null, side: Color | null, intensity: number, winners?: number) => ({
    // A sacrifice taken when it shouldn't have been is a blunder too, so letting it go is an escape.
    state: { advantage, level, finishing, chance: effect === "crack" || (effect === "sacrifice" && blundered) ? side : null, offer: pending },
    fx: { ...base, effect, side, intensity, ...(winners && { winners }) },
  });

  // They took the sacrifice, even if taking it was a blunder. Beats FINISH THEM and the crack.
  if (state.offer && state.offer.side !== mover && took === state.offer.square) {
    return result("sacrifice", state.offer.side, state.offer.size);
  }

  if (now.mate && !finishing.includes(now.mate) && ply >= FINISH_FROM_PLY) {
    finishing.push(now.mate);
    return result("finish_him", now.mate, 4);
  }

  // Two-ply gain: the mover cashed in the opponent's mistake, or found something the search had missed.
  if (beforePrevious && lead > -STILL_LOST) {
    const before = scoreFor(mover, beforePrevious);
    const gain = lead - before;
    if (gain >= BRUTALITY_SWING) {
      return before >= LEVEL_1.enter ? result("brutality", mover, intensityOf(gain)) : result("explosion", mover, 5);
    }
    if (gain >= EXPLOSION_SWING) return result("explosion", mover, intensityOf(gain));
    if (gain >= MIN_SWING) return result("pulse", mover, intensityOf(gain));
  }

  // Handed a blunder and let it go, without blundering anything new: the other side got away with it.
  if (state.chance === mover && beforePrevious && lead < STILL_LOST && lead > scoreFor(mover, beforePrevious) - MIN_SWING) {
    return result("escaped", other(mover), 1);
  }

  // One-ply drop: the mover just blundered. If only one or two replies cash it in, it's a puzzle.
  if (previous && blundered) {
    const punisher = other(mover);
    const cashesIn = (score: number) => pawnsFor(punisher, score) - scoreFor(punisher, previous) >= MIN_SWING;
    const killers = now.runnersUp && [now.score, ...now.runnersUp].filter(cashesIn).length;
    return killers && killers <= PUZZLE_MOVES ? result("crack", punisher, PUZZLE, killers) : result("crack", punisher, 1);
  }
  return result(null, null, 0);
}

/** The evaluation in words, for after the game. */
export function balanceOf({ score, mate }: Eval): Balance {
  const size = Math.abs(score);
  const lead = mate ? "mate" : size >= 6 ? "crushing" : size >= 3 ? "winning" : size >= 1.5 ? "clear" : size >= 0.5 ? "slight" : "even";
  return { ahead: mate ?? (score >= 0 ? "white" : "black"), lead };
}

export const DRAWN: Eval = { score: 0, mate: null };
export const START: Eval = { score: 0.3, mate: null };
