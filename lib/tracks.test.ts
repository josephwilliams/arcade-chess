import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { chordNote } from "./music";
import { effectChord, TRACKS, trackUrl } from "./tracks";

test("every track is there, with a chord effects can play in", () => {
  assert.equal(new Set(TRACKS.map(({ name }) => name)).size, TRACKS.length);
  for (const track of TRACKS) {
    assert.ok(existsSync(`public${trackUrl(track)}`), track.name);
    assert.ok(Number.isFinite(chordNote(effectChord(track), 0, 55)), track.name);
  }
  assert.equal(effectChord({ name: "", file: "", key: "D" }), "Bm7");
  assert.equal(effectChord({ name: "", file: "", key: "C#m" }), "Emaj7");
});
