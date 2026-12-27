import { frequency, noise, tone, type Output } from "./chip";

interface Note {
  at: number;
  seconds: number;
  midi: number;
  /** 1 is a solo line. Chords are played quieter. */
  volume: number;
}
type Instrument = (out: Output, note: Note) => void;

/** A filter for whatever is played into it. A lowpass takes the highs off, like an old tape. */
export function filtered({ ctx, to }: Output, type: BiquadFilterType, hertz: number): Output {
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = hertz;
  filter.connect(to);
  return { ctx, to: filter };
}

/** Everything sounds sampled off an old record: muffled, a little out of tune, never bright. */
export const INSTRUMENTS = {
  /** Tired electric piano, two voices a hair out of tune. */
  rhodes: (out, { at, seconds, midi, volume }) => {
    const warm = filtered(out, "lowpass", 1_300);
    for (const detune of [0.997, 1.003]) tone(warm, { at, seconds, volume: volume * 0.28, from: frequency(midi) * detune, wave: "triangle", hold: 0.05 });
  },
  /** Gritty piano loop, the kind a producer finds in a crate. */
  piano: (out, { at, seconds, midi, volume }) => {
    const dusty = filtered(out, "lowpass", 1_100);
    for (const detune of [0.994, 1.006]) tone(dusty, { at, seconds: seconds + 0.2, volume: volume * 0.17, from: frequency(midi) * detune, wave: 0.25, hold: 0.02 });
  },
  /** Sour string sample. */
  strings: (out, { at, seconds, midi, volume }) => {
    const hall = filtered(out, "lowpass", 750);
    for (const detune of [0.993, 1.007]) tone(hall, { at, seconds, volume: volume * 0.19, from: frequency(midi) * detune, wave: 0.25, hold: 0.8, attack: Math.min(0.12, seconds * 0.3) });
  },
  pluck: (out, { at, seconds, midi, volume }) => {
    tone(filtered(out, "lowpass", 1_300), { at, seconds: Math.min(seconds, 0.85), volume: volume * 0.26, from: frequency(midi), wave: 0.25, hold: 0.02 });
  },
  flute: (out, { at, seconds, midi, volume }) => {
    tone(filtered(out, "lowpass", 1_300), { at, seconds: seconds * 0.95, volume: volume * 0.24, from: frequency(midi), wave: "triangle", hold: 0.7, wobble: { depth: 0.006, speed: 5 } });
  },
  /** Plain bass with a little buzz, so small speakers still carry it. */
  bass: (out, { at, seconds, midi, volume }) => {
    const warm = filtered(out, "lowpass", 1_300);
    tone(warm, { at, seconds, volume: volume * 0.42, from: frequency(midi), wave: "triangle", hold: 0.6 });
    tone(warm, { at, seconds, volume: volume * 0.07, from: frequency(midi), wave: 0.5, hold: 0.6 });
  },
  /** Darker, longer and heavier. */
  sub: (out, { at, seconds, midi, volume }) => {
    const dark = filtered(out, "lowpass", 320);
    tone(dark, { at, seconds, volume: volume * 0.4, from: frequency(midi), wave: 0.5, hold: 0.75 });
  },
} satisfies Record<string, Instrument>;

export type InstrumentName = keyof typeof INSTRUMENTS;

type Hit = (out: Output, at: number, volume: number) => void;

export const DRUMS = {
  deep: (out, at, volume) => tone(out, { at, seconds: 0.16, volume: volume * 0.6, from: 130, to: 42, wave: "triangle", hold: 0.3 }),
  hard: (out, at, volume) => {
    tone(out, { at, seconds: 0.13, volume: volume * 0.65, from: 180, to: 46, wave: "triangle", hold: 0.35 });
    noise(filtered(out, "lowpass", 2_500), { at, seconds: 0.02, volume: volume * 0.14, from: 1 });
  },
  crack: (out, at, volume) => {
    // Drags a little behind the beat.
    noise(filtered(out, "lowpass", 4_500), { at: at + 0.014, seconds: 0.14, volume: volume * 0.24, from: 1.1, to: 0.6 });
    tone(out, { at: at + 0.014, seconds: 0.08, volume: volume * 0.24, from: 210, to: 150, wave: "triangle" });
  },
  /** Lower and dirtier, like it was sampled twice. */
  thud: (out, at, volume) => {
    noise(filtered(out, "lowpass", 2_200), { at: at + 0.018, seconds: 0.2, volume: volume * 0.3, from: 0.7, to: 0.35 });
    tone(out, { at: at + 0.018, seconds: 0.1, volume: volume * 0.26, from: 170, to: 110, wave: "triangle" });
  },
  /** Stick on the rim, for the sleepy ones. */
  rim: (out, at, volume) => noise(filtered(out, "bandpass", 1_700), { at: at + 0.01, seconds: 0.035, volume: volume * 0.4, from: 1.6 }),
  tick: (out, at, volume) => noise(filtered(out, "lowpass", 4_500), { at, seconds: 0.035, volume: volume * 0.06, from: 3 }),
  /** Looser hat that rings on. */
  wash: (out, at, volume) => noise(filtered(out, "lowpass", 4_000), { at, seconds: 0.11, volume: volume * 0.045, from: 3 }),
} satisfies Record<string, Hit>;

export type DrumName = keyof typeof DRUMS;

/** What the room sounds like, for one bar. */
export const ROOMS = {
  crackle: (out: Output, at: number, seconds: number) => {
    for (let i = 0; i < 7; i++) noise(out, { at: at + Math.random() * seconds, seconds: 0.006, volume: 0.015 + Math.random() * 0.035, from: 2 });
  },
  rain: (out: Output, at: number, seconds: number) => {
    noise(filtered(out, "bandpass", 1_100), { at, seconds, volume: 0.03, from: 1.5, hold: 0.98 });
    for (let i = 0; i < 9; i++) noise(filtered(out, "bandpass", 2_400), { at: at + Math.random() * seconds, seconds: 0.02, volume: 0.04 + Math.random() * 0.05, from: 2 });
  },
  quiet: () => {},
};
