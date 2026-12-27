import type { DrumName, InstrumentName, ROOMS } from "./instruments";

/** A chord (one bar) such as "Am7", with the two melodies that take turns over it. */
type Bar = [chord: string, first: string, second: string];
/** Sixteenths: x is a hit, g a quiet ghost note. */
type Pattern = string;

export interface Song {
  name: string;
  bpm: number;
  /** How late the off-beat sixteenths land: 0 is straight, 0.33 a full shuffle. */
  swing: number;
  room: keyof typeof ROOMS;
  kick: [DrumName, Pattern];
  snare: [DrumName, Pattern];
  hat: [DrumName, Pattern];
  /** Start and length in sixteenths, then semitones above the chord's root. */
  bass: { sound: InstrumentName; line: [number, number, number][] };
  /** Start and length in sixteenths, then which note of the chord. Without one, all of them. */
  chords: { sound: InstrumentName; low: number; line: [number, number, number?][] };
  lead: InstrumentName;
  /**
   * The running order, each letter going once through the bars:
   * c chords, a chords and first melody, d drums and bass, b everything but a melody, 1 and 2 everything.
   */
  form: string;
  /** Evens out how loud the songs are. */
  level: number;
  bars: Bar[];
}

/** One dusty study-beat world, but each song has its own speed, drums, bass line, way of playing the chords, and way in. */
export const SONGS: Song[] = [
  {
    // Looped piano figure, hard drums
    name: "36 Squares",
    bpm: 88, swing: 0.16, room: "crackle", level: 0.98, form: "a1b21",
    kick: ["deep", "x......x..x....."], snare: ["crack", "....x.......x..."], hat: ["tick", "x.x.x.x.x.x.x.x."],
    bass: { sound: "bass", line: [[0, 6, 0], [10, 4, 0], [14, 2, 7]] },
    chords: { sound: "piano", low: 52, line: [[0, 2, 0], [2, 2, 2], [4, 2, 3], [6, 2, 2], [8, 2, 1], [10, 2, 2], [12, 2, 3], [14, 2, 2]] },
    lead: "pluck",
    bars: [
      ["Am7", "A3.3 C4.1 D4.2 E4.4 D4.2 C4.4", "E4.2 G4.2 E4.2 D4.4 C4.2 D4.4"],
      ["Fmaj7", "A3.6 G3.2 A3.2 C4.6", "C4.3 A3.1 G3.4 A3.8"],
      ["Dm7", "D4.3 F4.1 E4.2 D4.4 C4.2 A3.4", "F4.2 E4.2 D4.4 A3.8"],
      ["E7", "G#3.4 B3.4 E3.8", "B3.2 D4.2 C4.2 B3.2 G#3.8"],
    ],
  },
  {
    // String stabs and the heaviest drums
    name: "Protect Ya King",
    bpm: 95, swing: 0.1, room: "quiet", level: 0.72, form: "b1b2b1",
    kick: ["hard", "x..x......xx...."], snare: ["thud", "....x..g....x..g"], hat: ["tick", "x.x.x.x.x.x.x.x."],
    bass: { sound: "sub", line: [[0, 3, 0], [3, 3, 0], [10, 4, 0]] },
    chords: { sound: "strings", low: 50, line: [[0, 3], [10, 1], [12, 2]] },
    lead: "pluck",
    bars: [
      ["Cm7", "C4.2 -.2 D#4.2 C4.2 G3.4 A#3.4", "G4.4 F4.2 D#4.2 C4.8"],
      ["Cm7", "C4.2 -.2 D#4.2 F4.2 D#4.8", "A#3.2 C4.2 D#4.4 C4.8"],
      ["G#maj7", "D#4.3 C4.1 G#3.4 C4.8", "G#3.2 C4.2 D#4.4 G4.8"],
      ["G7", "B3.4 D4.4 G3.8", "F4.2 D4.2 B3.4 G3.8"],
    ],
  },
  {
    // Rain, long chords and a flute
    name: "Rainy Window",
    bpm: 72, swing: 0.2, room: "rain", level: 0.97, form: "c1b2",
    kick: ["deep", "x.....x..x......"], snare: ["rim", "....x.......x..."], hat: ["tick", "..x...x...x...x."],
    bass: { sound: "bass", line: [[0, 8, 0], [11, 2, -5], [13, 3, 0]] },
    chords: { sound: "rhodes", low: 52, line: [[0, 15]] },
    lead: "flute",
    bars: [
      ["Dm9", "F4.6 E4.2 D4.8", "A4.6 G4.2 F4.8"],
      ["G7", "B3.4 D4.4 F4.8", "D4.4 F4.4 G4.8"],
      ["Cmaj9", "E4.6 D4.2 B3.8", "G4.6 E4.2 D4.8"],
      ["Am7", "C4.4 E4.4 A3.8", "C4.2 B3.2 A3.12"],
    ],
  },
  {
    // The classic: lazy keys over a boom-bap loop
    name: "Midnight Homework",
    bpm: 80, swing: 0.22, room: "crackle", level: 0.9, form: "cb1b2",
    kick: ["deep", "x......x..x....."], snare: ["crack", "....x.......x..g"], hat: ["tick", "x.x.x.x.x.x.x.xx"],
    bass: { sound: "bass", line: [[0, 8, 0], [11, 2, -5], [13, 3, 0]] },
    chords: { sound: "rhodes", low: 52, line: [[0, 9], [10, 6]] },
    lead: "rhodes",
    bars: [
      ["Fmaj9", "A3.3 C4.3 E4.2 G4.8", "C4.2 -.2 C4.2 E4.2 C4.8"],
      ["Em7", "G4.3 E4.3 D4.2 B3.8", "B3.2 -.2 B3.2 D4.2 B3.8"],
      ["Dm9", "F4.3 D4.3 C4.2 A3.8", "A3.2 -.2 A3.2 C4.2 F4.8"],
      ["Cmaj7", "G3.3 B3.3 C4.2 E4.8", "E4.6 D4.2 C4.8"],
    ],
  },
  {
    // Half speed and haunted: low strings, a lonely piano
    name: "Ghost Bishop",
    bpm: 84, swing: 0.08, room: "crackle", level: 0.74, form: "c1d2b",
    kick: ["hard", "x.........x....."], snare: ["thud", "........x......."], hat: ["wash", "x...x...x...x..."],
    bass: { sound: "sub", line: [[0, 10, 0], [12, 4, 0]] },
    chords: { sound: "strings", low: 45, line: [[0, 16]] },
    lead: "piano",
    bars: [
      ["Em7", "E4.2 G4.2 E4.4 D4.2 B3.6", "B3.3 E4.3 G4.2 E4.8"],
      ["Em7", "B3.2 D4.2 E4.4 B3.8", "G4.2 E4.2 D4.2 B3.2 E4.8"],
      ["Cmaj7", "C4.2 E4.2 G4.4 E4.8", "E4.3 C4.3 B3.2 G3.8"],
      ["B7", "D#4.4 F#4.4 B3.8", "A3.4 B3.4 D#4.8"],
    ],
  },
  {
    // Slowest: chords picked one note at a time
    name: "Slow Gambit",
    bpm: 64, swing: 0.18, room: "quiet", level: 0.67, form: "c1b2",
    kick: ["deep", "x.......x.x....."], snare: ["rim", "....x.......x..."], hat: ["wash", "....x.......x..."],
    bass: { sound: "sub", line: [[0, 7, 0], [8, 2, 0], [10, 6, 0]] },
    chords: { sound: "rhodes", low: 50, line: [[0, 6, 0], [2, 6, 1], [4, 6, 2], [8, 6, 3], [10, 6, 2], [12, 4, 1]] },
    lead: "flute",
    bars: [
      ["Bm7", "D4.6 C#4.2 B3.8", "F#4.4 E4.4 D4.8"],
      ["Gmaj7", "B3.4 D4.4 F#4.8", "D4.2 B3.2 G3.4 B3.8"],
      ["Em9", "G4.6 F#4.2 D4.8", "G3.4 B3.4 D4.8"],
      ["F#7", "C#4.4 A#3.4 F#3.8", "E4.4 C#4.4 A#3.8"],
    ],
  },
  {
    // Keeps rolling: double-time hats and chopped keys
    name: "Last Train Endgame",
    bpm: 92, swing: 0.06, room: "crackle", level: 0.88, form: "db1b2",
    kick: ["deep", "x.x...x.x.x....."], snare: ["crack", "....x.......x..."], hat: ["tick", "xxxxxxxxxxxxxxxx"],
    bass: { sound: "bass", line: [[0, 2, 0], [2, 2, 0], [6, 2, 0], [8, 2, 12], [10, 4, 7]] },
    chords: { sound: "rhodes", low: 55, line: [[0, 1], [3, 1], [6, 2], [8, 1], [11, 1], [14, 2]] },
    lead: "pluck",
    bars: [
      ["Gm9", "A#3.3 D4.3 F4.2 A4.8", "D4.2 -.2 D4.2 F4.2 D4.8"],
      ["D#maj7", "G4.4 D#4.4 D4.8", "D#4.2 -.2 D4.2 A#3.2 G3.8"],
      ["Cm7", "D#4.3 C4.3 A#3.2 G3.8", "C4.2 D#4.2 G4.4 F4.8"],
      ["D7", "F#3.4 A3.4 C4.8", "D4.4 C4.4 A3.8"],
    ],
  },
  {
    // Off-beat piano chords and scruffy drums
    name: "Dusty Rook",
    bpm: 86, swing: 0.2, room: "crackle", level: 0.72, form: "b1d2b",
    kick: ["hard", "x.x.......x..x.."], snare: ["crack", "....x..g.g..x..x"], hat: ["wash", "x.xxx.x.x.xxx.x."],
    bass: { sound: "sub", line: [[0, 8, 0], [11, 2, -5], [13, 3, 0]] },
    chords: { sound: "piano", low: 48, line: [[2, 2], [6, 2], [11, 3]] },
    lead: "rhodes",
    bars: [
      ["Fm7", "F4.2 G#4.2 F4.2 D#4.2 C4.8", "C4.4 D#4.4 F4.8"],
      ["C#maj7", "C#4.4 F4.4 G#3.8", "G#4.4 F4.4 C4.8"],
      ["A#m7", "A#3.3 C#4.3 F4.2 C#4.8", "C#4.2 F4.2 G#4.4 F4.8"],
      ["C7", "E4.4 G4.4 C4.8", "G4.2 E4.2 C4.4 A#3.8"],
    ],
  },
  {
    // No snare to speak of: soft plucks, keys and space
    name: "Cold Noodles",
    bpm: 76, swing: 0.14, room: "rain", level: 0.95, form: "a1b2",
    kick: ["deep", "x.........x....."], snare: ["rim", "............x..."], hat: ["tick", "....x.......x.x."],
    bass: { sound: "bass", line: [[0, 3, 0], [3, 3, 0], [8, 2, 12], [10, 5, 7]] },
    chords: { sound: "pluck", low: 52, line: [[0, 2, 0], [3, 2, 1], [6, 2, 2], [9, 2, 3], [12, 4, 1]] },
    lead: "rhodes",
    bars: [
      ["Am9", "C4.6 B3.2 G3.8", "E4.3 G4.3 E4.2 C4.8"],
      ["D7", "F#3.4 A3.4 C4.8", "D4.3 C4.3 A3.2 F#3.8"],
      ["Gmaj9", "B3.6 D4.2 F#4.8", "A3.3 B3.3 D4.2 B3.8"],
      ["Cmaj7", "E4.4 B3.4 G3.8", "G3.4 C4.4 E4.8"],
    ],
  },
  {
    // Menacing: strings that crawl, bass that answers
    name: "Queen in the Basement",
    bpm: 90, swing: 0.12, room: "quiet", level: 0.65, form: "d1b21",
    kick: ["hard", "x..x..x...x....."], snare: ["thud", "....x.......x..."], hat: ["tick", "..x...x...x...xx"],
    bass: { sound: "sub", line: [[0, 4, 0], [6, 2, 0], [8, 2, 3], [10, 2, 0], [14, 2, -2]] },
    chords: { sound: "strings", low: 52, line: [[0, 2], [2, 2], [4, 2], [6, 10]] },
    lead: "flute",
    bars: [
      ["C#m7", "G#3.3 C#4.3 E4.2 C#4.8", "E4.2 F#4.2 E4.2 C#4.2 B3.8"],
      ["Amaj7", "E4.4 C#4.4 A3.8", "C#4.2 E4.2 G#4.4 E4.8"],
      ["F#m7", "A3.3 C#4.3 F#4.2 E4.8", "F#4.4 E4.2 C#4.2 A3.8"],
      ["G#7", "D#4.4 C4.4 G#3.8", "C4.4 D#4.4 F#4.8"],
    ],
  },
];
