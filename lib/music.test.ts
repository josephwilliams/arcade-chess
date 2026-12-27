import assert from "node:assert/strict";
import { test } from "node:test";
import { parse, pitch } from "./chip";
import { chordNote, readChord } from "./music";
import { SONGS } from "./songs";

test("note names map to pitches", () => {
  assert.equal(pitch("A4"), 69);
  assert.equal(pitch("C#5"), 73);
  assert.throws(() => pitch("H2"));
});

test("every melody fills its bar, starts on its chord and stays low", () => {
  for (const { name, bars } of SONGS) {
    for (const [chord, ...melodies] of bars) {
      const { root, tones } = readChord(chord);
      const inChord = [0, ...tones].map((up) => (pitch(`${root}4`) + up) % 12);
      for (const melody of melodies) {
        const notes = parse(melody);
        const where = `${name} (${chord}): ${melody}`;
        assert.equal(notes.reduce((sum, { length }) => sum + length, 0), 16, where);
        assert.ok(inChord.includes(notes[0].midi! % 12), `off-chord start: ${where}`);
        assert.ok(notes.every(({ midi }) => midi === null || midi <= pitch("A4")), `too high: ${where}`);
      }
    }
  }
});

test("move sounds use the chord's own notes, climbing from a low start", () => {
  for (const chord of new Set(SONGS.flatMap(({ bars }) => bars.map(([name]) => name)))) {
    const { root, tones } = readChord(chord);
    const inChord = [0, ...tones].map((up) => (pitch(`${root}4`) + up) % 12);
    const notes = Array.from({ length: 5 }, (_, i) => chordNote(chord, i, 55));
    assert.ok(notes.every((midi) => inChord.includes(midi % 12)), chord);
    assert.ok(notes.every((midi, i) => i === 0 || midi > notes[i - 1]), chord);
    assert.ok(notes[0] >= 55 && notes[4] < 79, chord);
  }
});

test("every song has its own arrangement", () => {
  for (const { name, kick, snare, hat } of SONGS) {
    for (const [drum, pattern] of [kick, snare, hat]) assert.match(pattern, /^[.xg]{16}$/, `${name}: ${drum}`);
  }
  const unique = (what: string, of: (song: (typeof SONGS)[number]) => unknown) =>
    assert.equal(new Set(SONGS.map((song) => JSON.stringify(of(song)))).size, SONGS.length, what);
  unique("drums", ({ kick, snare, hat }) => [kick, snare, hat]);
  unique("chords", ({ chords }) => chords);
  unique("speeds", ({ bpm }) => bpm);
});

test("there are enough songs to cycle through", () => {
  assert.ok(SONGS.length >= 5);
  assert.equal(new Set(SONGS.map(({ name }) => name)).size, SONGS.length);
});
