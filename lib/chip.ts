/** An 8-bit sound chip: pulse waves, a soft bass wave and crunchy noise. */

export interface Output {
  ctx: BaseAudioContext;
  to: AudioNode;
}

/** Share of each cycle a pulse wave spends high. Thinner is more nasal. */
export type Duty = 0.125 | 0.25 | 0.5;

interface Voice {
  /** Absolute time on the context's clock. */
  at: number;
  seconds: number;
  volume: number;
  /** Seconds to swell to full volume. */
  attack?: number;
}

const waves = new WeakMap<BaseAudioContext, Map<Duty, PeriodicWave>>();
function pulseWave(ctx: BaseAudioContext, duty: Duty): PeriodicWave {
  let cache = waves.get(ctx);
  if (!cache) waves.set(ctx, (cache = new Map()));
  let wave = cache.get(duty);
  if (!wave) {
    const harmonics = 48;
    const sine = new Float32Array(harmonics);
    const cosine = new Float32Array(harmonics);
    for (let n = 1; n < harmonics; n++) cosine[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
    cache.set(duty, (wave = ctx.createPeriodicWave(cosine, sine)));
  }
  return wave;
}

function envelope({ ctx, to }: Output, { at, seconds, volume, attack = 0.003 }: Voice, hold: number): GainNode {
  const gain = ctx.createGain();
  // New gain nodes start wide open, so a note that starts a hair early would click.
  gain.gain.value = 0;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + attack);
  gain.gain.setValueAtTime(volume, at + Math.max(attack, seconds * hold));
  gain.gain.linearRampToValueAtTime(0, at + seconds);
  gain.connect(to);
  return gain;
}

/** A tone that slides from one pitch to another. A fast downward slide is a "pew". */
export function tone(out: Output, voice: Voice & {
  from: number;
  to?: number;
  wave?: Duty | "triangle";
  /** Share of the note held at full volume before it fades. */
  hold?: number;
  /** Pitch wobble: depth as a share of the pitch, and speed in Hz. */
  wobble?: { depth: number; speed: number };
}) {
  const { at, seconds, from, to = from, wave = 0.25, hold = 0.2, wobble } = voice;
  const oscillator = out.ctx.createOscillator();
  if (wave === "triangle") oscillator.type = "triangle";
  else oscillator.setPeriodicWave(pulseWave(out.ctx, wave));
  oscillator.frequency.setValueAtTime(from, at);
  if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(to, at + seconds);
  if (wobble) {
    const lfo = out.ctx.createOscillator();
    const depth = out.ctx.createGain();
    lfo.type = "square";
    lfo.frequency.value = wobble.speed;
    depth.gain.value = wobble.depth * 1200;
    lfo.connect(depth).connect(oscillator.detune);
    lfo.start(at);
    lfo.stop(at + seconds);
  }
  oscillator.connect(envelope(out, voice, hold));
  oscillator.start(at);
  oscillator.stop(at + seconds);
}

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noises.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Each random value is held for a few samples, like a console's noise channel.
    for (let i = 0; i < data.length; i++) data[i] = i % 4 ? data[i - 1] : Math.random() < 0.5 ? -1 : 1;
    noises.set(ctx, buffer);
  }
  return buffer;
}

/** Noise whose grain slides from `from` to `to`: 4 is a hiss, 0.2 a rumble. */
export function noise(out: Output, voice: Voice & { from: number; to?: number; hold?: number }) {
  const { at, seconds, from, to = from, hold = 0.05 } = voice;
  const source = out.ctx.createBufferSource();
  source.buffer = noiseBuffer(out.ctx);
  source.loop = true;
  source.playbackRate.setValueAtTime(from, at);
  if (to !== from) source.playbackRate.exponentialRampToValueAtTime(to, at + seconds);
  source.connect(envelope(out, voice, hold));
  source.start(at, Math.random());
  source.stop(at + seconds);
}

const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/** MIDI-style number for a note name such as "C#5". */
export function pitch(name: string): number {
  const index = NOTES.indexOf(name.slice(0, -1));
  if (index < 0) throw new Error(`Unknown note ${name}`);
  return index + (Number(name.at(-1)) + 1) * 12;
}
export const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export interface Note {
  midi: number | null;
  step: number;
  length: number;
}

/** Reads "A4.3 -.1 C5.2": note, dot, length in sixteenths. A dash is a rest. */
export function parse(line: string): Note[] {
  let step = 0;
  return line.trim().split(/\s+/).map((token) => {
    const [name, length] = token.split(".");
    const note = { midi: name === "-" ? null : pitch(name), step, length: Number(length) };
    step += note.length;
    return note;
  });
}
