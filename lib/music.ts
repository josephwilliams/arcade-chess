import { parse, pitch, type Output } from "./chip";
import { DRUMS, INSTRUMENTS, ROOMS } from "./instruments";
import type { Song } from "./songs";

export const barSeconds = ({ bpm }: Song) => (60 / bpm) * 4;

interface Part {
  chord: string;
  lead: string | null;
  chords: boolean;
  beat: boolean;
}

/** The whole song, bar by bar, from its running order. About a minute each. */
export function songBars({ form, bars }: Song): Part[] {
  return [...form].flatMap((section) =>
    bars.map(([chord, first, second]) => ({
      chord,
      lead: section === "2" ? second : section === "1" || section === "a" ? first : null,
      chords: section !== "d",
      beat: section !== "c" && section !== "a",
    })),
  );
}

const QUALITIES: Record<string, number[]> = {
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  7: [0, 4, 7, 10],
  // Ninths leave the root to the bass.
  m9: [3, 7, 10, 14],
  maj9: [4, 7, 11, 14],
};

export function readChord(chord: string): { root: string; tones: number[] } {
  const [, root, quality] = chord.match(/^([A-G]#?)(.+)$/)!;
  return { root, tones: QUALITIES[quality] };
}

/** Moves a pitch by octaves until it's within the octave starting at `low`. */
const fold = (midi: number, low: number) => low + ((((midi - low) % 12) + 12) % 12);

/** The chord's main three notes, climbing from `low` and on up the octaves: 0, 1, 2, 3... */
export function chordNote(chord: string, index: number, low: number): number {
  const { root, tones } = readChord(chord);
  const triad = [0, tones.includes(3) ? 3 : 4, 7].map((up) => fold(pitch(`${root}3`) + up, low)).sort((a, b) => a - b);
  return triad[index % 3] + Math.floor(index / 3) * 12;
}

/** Schedules one bar of every instrument, starting at `at`. */
export function playBar({ ctx, to }: Output, song: Song, index: number, at: number) {
  const level = ctx.createGain();
  level.gain.value = song.level;
  level.connect(to);
  const out = { ctx, to: level };

  const parts = songBars(song);
  const { chord, lead, chords, beat } = parts[index];
  const { root, tones } = readChord(chord);
  const bar = barSeconds(song);
  const sixteenth = bar / 16;
  const time = (step: number) => at + (step + (step % 2 ? song.swing : 0)) * sixteenth;

  ROOMS[song.room](out, at, bar);

  if (chords) {
    const { sound, low, line } = song.chords;
    for (const [step, length, voice] of line) {
      const notes = voice === undefined ? tones.map((up) => fold(pitch(`${root}3`) + up, low)) : [chordNote(chord, voice, low)];
      // Rolled slightly, as a hand would play it.
      notes.forEach((midi, i) =>
        INSTRUMENTS[sound](out, { at: time(step) + i * 0.012, seconds: length * sixteenth, midi, volume: voice === undefined ? 0.28 : 0.6 }));
    }
  }

  if (lead) {
    for (const { midi, step, length } of parse(lead)) {
      if (midi !== null) INSTRUMENTS[song.lead](out, { at: time(step), seconds: length * sixteenth, midi, volume: 1 });
    }
  }
  if (!beat) return;

  const low = fold(pitch(`${root}1`), 33);
  for (const [step, length, up] of song.bass.line) {
    INSTRUMENTS[song.bass.sound](out, { at: time(step), seconds: length * sixteenth * 0.95, midi: low + up, volume: 1 });
  }

  for (const [drum, pattern] of [song.kick, song.snare, song.hat]) {
    [...pattern].forEach((hit, step) => {
      if (hit === ".") return;
      const accented = step % 4 === 0 || (drum !== "tick" && drum !== "wash");
      DRUMS[drum](out, time(step), hit === "g" ? 0.3 : accented ? 1 : 0.6);
    });
  }
}
