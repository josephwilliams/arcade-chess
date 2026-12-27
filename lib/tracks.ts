/**
 * The music: lofi by HoliznaCC0, released as CC0 (public domain) on OpenGameArt.
 * Keys were measured from the audio. Sound effects play in a neighbouring key: the relative minor of a major song.
 */
export interface Track {
  name: string;
  file: string;
  /** Like "D" for D major, or "C#m" for C sharp minor. Sharps only. */
  key: string;
}

export const TRACKS: Track[] = [
  { name: "City In The Rearview", file: "city-in-the-rearview", key: "D" },
  { name: "Families", file: "families", key: "A#" },
  { name: "Opinions", file: "opinions", key: "G" },
  { name: "Old Age", file: "old-age", key: "D#" },
  { name: "Dream Pop", file: "dream-pop", key: "C" },
  { name: "Autumn", file: "autumn", key: "A#" },
  // Could be A major or C sharp minor. Its relative minor fits both.
  { name: "Poor, But Happy", file: "poor-but-happy", key: "A" },
  { name: "Blue Skies", file: "blue-skies", key: "C" },
  { name: "Letting Go Of The Past", file: "letting-go-of-the-past", key: "D" },
  { name: "Puppy Love", file: "puppy-love", key: "F" },
  { name: "Clouds", file: "clouds", key: "D" },
  { name: "Happy, But A Little Off", file: "happy-but-a-little-off", key: "C" },
  { name: "New Shoes", file: "new-shoes", key: "F" },
];

const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
/** The chord sound effects play in during this track: the relative minor of a major key, or the relative major of a minor one. */
export function effectChord({ key }: Track): string {
  const minor = key.endsWith("m");
  const root = NOTES.indexOf(minor ? key.slice(0, -1) : key);
  return minor ? `${NOTES[(root + 3) % 12]}maj7` : `${NOTES[(root + 9) % 12]}m7`;
}

export const trackUrl = ({ file }: Track) => `/music/${file}.m4a`;
