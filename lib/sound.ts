import type { EffectName } from "@/shared/protocol";
import { frequency, noise, tone, type Output } from "./chip";
import { filtered } from "./instruments";
import { chordNote } from "./music";
import { effectChord, TRACKS, trackUrl } from "./tracks";

// ——— Mixer ———

export type Channel = "music" | "sound";
const LEVELS: Record<Channel, number> = { music: 0.45, sound: 0.75 };
const storageKey = (channel: Channel) => `arcade-chess-${channel}-off`;

let mixer: { ctx: AudioContext; music: GainNode; sound: GainNode } | null = null;
const settingListeners = new Set<() => void>();

export const isOn = (channel: Channel) => localStorage.getItem(storageKey(channel)) !== "1";
export function setOn(channel: Channel, on: boolean) {
  localStorage.setItem(storageKey(channel), on ? "0" : "1");
  if (mixer) mixer[channel].gain.setTargetAtTime(on ? LEVELS[channel] : 0, mixer.ctx.currentTime, 0.01);
  // No point downloading music nobody hears.
  if (channel === "music" && player) {
    if (!on) player.pause();
    else if (wanted) void player.play().catch(() => {});
  }
  settingListeners.forEach((listener) => listener());
}
export function onSettingChange(listener: () => void) {
  settingListeners.add(listener);
  return () => settingListeners.delete(listener);
}

/** Sets up audio. Browsers keep it silent until the first interaction. Safe to call repeatedly. */
export function prepareAudio() {
  if (mixer) return mixer;
  const ctx = new AudioContext();
  const limiter = ctx.createDynamicsCompressor();
  limiter.connect(ctx.destination);
  const channel = (name: Channel) => {
    const gain = ctx.createGain();
    gain.gain.value = isOn(name) ? LEVELS[name] : 0;
    gain.connect(limiter);
    return gain;
  };
  mixer = { ctx, music: channel("music"), sound: channel("sound") };
  const resume = () => void ctx.resume();
  addEventListener("pointerdown", resume);
  addEventListener("keydown", resume);
  return mixer;
}

// ——— Music ———

let player: HTMLAudioElement | null = null;
/** Whether a game (or the song picker) wants music right now. */
let wanted = false;
let duckable: GainNode | null = null;
/** Shuffled once per visit, then played in order across games. */
const playlist = TRACKS.map((track) => ({ track, order: Math.random() }))
  .sort((a, b) => a.order - b.order)
  .map(({ track }) => track);
let track = 0;

/** The one song a player always wants, or null to keep rotating. */
const PINNED_KEY = "arcade-chess-song";
export const pinnedSong = () => localStorage.getItem(PINNED_KEY);
const jumpTo = (name: string | null) => {
  const index = playlist.findIndex((song) => song.name === name);
  if (index >= 0) track = index;
  return index >= 0;
};
export function pinSong(name: string | null) {
  if (name) localStorage.setItem(PINNED_KEY, name);
  else localStorage.removeItem(PINNED_KEY);
  jumpTo(name);
  settingListeners.forEach((listener) => listener());
}

/** One audio element for the whole visit, played through the music channel so it can be muted and ducked. */
function musicPlayer() {
  if (player) return player;
  const { ctx, music } = prepareAudio();
  player = new Audio();
  player.preload = "auto";
  const bus = ctx.createGain();
  ctx.createMediaElementSource(player).connect(bus);
  bus.connect(music);
  duckable = bus;
  player.addEventListener("ended", () => {
    if (playlist[track].name !== pinnedSong()) advance();
    load();
  });
  // Browsers refuse to play before the first click.
  const retry = () => {
    if (wanted && player?.paused && isOn("music")) void player.play().catch(() => {});
  };
  addEventListener("pointerdown", retry);
  addEventListener("keydown", retry);
  return player;
}

function load() {
  const audio = musicPlayer();
  audio.src = trackUrl(playlist[track]);
  if (wanted && isOn("music")) void audio.play().catch(() => {});
}

let gamesPlayed = 0;
/** Every game opens with the next song, unless the player pinned one. */
export function startMusic() {
  if (!jumpTo(pinnedSong()) && gamesPlayed) advance();
  gamesPlayed++;
  settingListeners.forEach((listener) => listener());
  playFromHere();
}

/** Plays from the start of the current song until stopped. */
export function playFromHere() {
  wanted = true;
  duckable?.gain.cancelScheduledValues(0);
  duckable?.gain.setValueAtTime(1, 0);
  load();
}

function advance() {
  track = (track + 1) % playlist.length;
  settingListeners.forEach((listener) => listener());
}

export const currentSong = () => playlist[track].name;
export function nextSong() {
  advance();
  if (wanted) load();
}

export function stopMusic() {
  wanted = false;
  player?.pause();
}

/** Dips the music so a big moment cuts through. */
function duck(seconds: number) {
  if (!duckable || !mixer) return;
  const now = mixer.ctx.currentTime;
  duckable.gain.cancelScheduledValues(now);
  duckable.gain.setTargetAtTime(0.25, now, 0.015);
  duckable.gain.setTargetAtTime(1, now + seconds, 0.12);
}

// ——— Sounds ———

/** Every sound is written against a start time, so they can be layered and tested offline. */
type Sound = (out: Output, at: number, note: Tuned) => void;
/** The frequency of the current chord's nth note, counting up from `low`. */
type Tuned = (index: number, low?: number) => number;
const LOW = 55;

const vary = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;

/** The house sound: a laser. `size` from 0 to 1 makes it longer, louder and deeper. */
function pew(out: Output, at: number, size: number, high = 2_400) {
  const top = high * vary(0.08);
  const seconds = 0.07 + size * 0.14;
  tone(out, { at, seconds, volume: 0.16 + size * 0.14, from: top, to: 260 - size * 130, wave: 0.25 });
  tone(out, { at: at + 0.012, seconds: seconds * 0.9, volume: 0.07 + size * 0.07, from: top * 1.5, to: 320, wave: 0.125 });
}

/** A soft, round pluck that sits in with the keys. */
function pluck(out: Output, at: number, hertz: number, seconds = 0.16, volume = 0.3) {
  const warm = filtered(out, "lowpass", 1_800);
  tone(warm, { at, seconds, volume, from: hertz, wave: "triangle", hold: 0.05 });
  tone(warm, { at, seconds: seconds * 0.7, volume: volume * 0.3, from: hertz, wave: 0.25, hold: 0.05 });
}

/** Low and quiet, felt more than heard. */
function bassNote(out: Output, at: number, hertz: number, seconds: number) {
  const dark = filtered(out, "lowpass", 420);
  tone(dark, { at, seconds, volume: 0.22, from: hertz, wave: "triangle", hold: 0.1, attack: 0.015 });
  tone(dark, { at, seconds: seconds * 0.8, volume: 0.06, from: hertz, wave: 0.5, hold: 0.1, attack: 0.015 });
}

let lastStep = 0;
/** Wanders up and down the chord without repeating itself, so moves make a bit of a tune. */
function nextStep() {
  lastStep = (lastStep + 1 + Math.floor(Math.random() * 4)) % 5;
  return lastStep;
}

function boom(out: Output, at: number, size: number) {
  const seconds = 0.2 + size * 0.7;
  noise(out, { at, seconds, volume: 0.2 + size * 0.18, from: 1.8, to: 0.12, hold: 0.15 });
  tone(out, { at, seconds: seconds * 0.6, volume: 0.35, from: 240, to: 35, wave: "triangle", hold: 0.3 });
}

export const SOUNDS = {
  move: (out, at, note) => pluck(out, at, note(nextStep())),
  // Still a laser, but a low one that lands on a note.
  capture: (out, at, note) => {
    const low = note(nextStep() % 3, LOW - 12);
    tone(filtered(out, "lowpass", 2_200), { at, seconds: 0.16, volume: 0.24, from: low * 4, to: low, wave: 0.25 });
    noise(out, { at: at + 0.03, seconds: 0.1, volume: 0.12, from: 1.2, to: 0.4 });
    pluck(out, at + 0.05, low * 2, 0.2);
  },
  check: (out, at, note) => {
    pluck(out, at, note(2), 0.14);
    pluck(out, at + 0.09, note(4), 0.3, 0.36);
  },
  // An opening just appeared: rising sparkle, then "go!".
  chance: (out, at, note) => {
    for (let i = 0; i < 6; i++) pluck(out, at + i * 0.05, note(i + 1), i === 5 ? 0.35 : 0.15);
    pew(out, at + 0.4, 0.5, 1_800);
  },
  badge: (out, at, note) => [3, 5].forEach((index, i) => pluck(out, at + i * 0.08, note(index), 0.25)),
  newBadge: (out, at, note) => [2, 3, 4, 5, 4, 6].forEach((index, i) => pluck(out, at + i * 0.07, note(index), i === 5 ? 0.5 : 0.18)),
  emote: (out, at) => {
    tone(out, { at, seconds: 0.09, volume: 0.16, from: 420 * vary(0.2), to: 900, wave: 0.5, hold: 0.5 });
    tone(out, { at: at + 0.09, seconds: 0.12, volume: 0.14, from: 900, to: 620 * vary(0.2), wave: 0.5 });
  },
  toss: (out, at) => tone(out, { at, seconds: 0.35, volume: 0.1, from: 500, to: 1_500, wave: 0.5, hold: 0.7 }),
  splat: (out, at) => {
    noise(out, { at, seconds: 0.18, volume: 0.28, from: 1.2, to: 0.2, hold: 0.2 });
    tone(out, { at, seconds: 0.14, volume: 0.25, from: 300, to: 60, wave: "triangle" });
  },
  ring: (out, at) => {
    for (const ring of [0, 0.45]) {
      for (let i = 0; i < 8; i++) tone(out, { at: at + ring + i * 0.04, seconds: 0.04, volume: 0.14, from: i % 2 ? 960 : 770, wave: 0.5, hold: 0.8 });
    }
  },
  // A tape slowing down, then a thud: the killcam starts.
  rewind: (out, at) => {
    tone(out, { at, seconds: 0.5, volume: 0.16, from: 1_800, to: 120, wave: 0.25, hold: 0.7, wobble: { depth: 0.1, speed: 30 } });
    boom(out, at + 0.5, 0.4);
  },
  zap: (out, at) => {
    for (let i = 0; i < 5; i++) pew(out, at + i * 0.04, 0.3, 1_400 + i * 450);
  },
  ready: (out, at, note) => [0, 1, 2, 3].forEach((index, i) => pluck(out, at + i * 0.09, note(index), i === 3 ? 0.45 : 0.18)),
  // Two soft low notes: 30 seconds left.
  hurry: (out, at) => {
    tone(out, { at, seconds: 0.12, volume: 0.12, from: 330, wave: 0.5, hold: 0.8 });
    tone(out, { at: at + 0.16, seconds: 0.16, volume: 0.12, from: 247, wave: 0.5, hold: 0.8 });
  },
  // A quiet low tick, every second of the last ten.
  tick: (out, at) => tone(out, { at, seconds: 0.04, volume: 0.09, from: 220, to: 180, wave: 0.5, hold: 0.5 }),
  lowTime: (out, at) => {
    for (let i = 0; i < 3; i++) tone(out, { at: at + i * 0.13, seconds: 0.08, volume: 0.16, from: 440, wave: 0.5, hold: 0.8 });
  },
  victory: (out, at, note) => {
    [0, 1, 2, 3, 2, 3].forEach((index, i) => pluck(out, at + i * 0.12, note(index), i === 5 ? 0.8 : 0.22));
    bassNote(out, at + 0.6, note(0, LOW - 24), 0.9);
  },
  // Lub-dub, low and soft: the clock is ticking on a puzzle.
  heartbeat: (out, at, note) => {
    bassNote(out, at, note(0, LOW - 24), 0.12);
    bassNote(out, at + 0.2, note(0, LOW - 24), 0.18);
  },
  // Two low snorts: a rook just turned into a pig.
  oink: (out, at) => {
    const snout = filtered(out, "lowpass", 900);
    [0, 0.14].forEach((start, i) => {
      tone(snout, { at: at + start, seconds: 0.11, volume: 0.22, from: (150 - i * 25) * vary(0.05), to: 85, wave: 0.25, hold: 0.3, wobble: { depth: 0.25, speed: 40 } });
      noise(snout, { at: at + start, seconds: 0.09, volume: 0.1, from: 0.5, to: 0.25 });
    });
  },
  // A low, wet bloop: a knight just turned into an octopus.
  bloop: (out, at) => {
    const deep = filtered(out, "lowpass", 600);
    tone(deep, { at, seconds: 0.16, volume: 0.24, from: 70, to: 190, wave: "triangle", attack: 0.01 });
    tone(deep, { at: at + 0.15, seconds: 0.32, volume: 0.18, from: 170, to: 60, wave: "triangle", hold: 0.3, wobble: { depth: 0.15, speed: 11 } });
  },
  // Two soft, low thumps: the floor dropping away.
  defeat: (out, at, note) => {
    bassNote(out, at, note(1, LOW - 24), 0.35);
    bassNote(out, at + 0.28, note(0, LOW - 24), 0.9);
  },
  draw: (out, at, note) => {
    pluck(out, at, note(1), 0.25, 0.22);
    pluck(out, at + 0.2, note(1), 0.4, 0.22);
  },
} satisfies Record<string, Sound>;

export const EFFECT_SOUNDS: Record<EffectName, (out: Output, at: number, intensity: number) => void> = {
  // Powering down: wubwubwub.
  crack: (out, at) => {
    tone(out, { at, seconds: 0.45, volume: 0.22, from: 1_100, to: 110, wave: 0.5, hold: 0.6, wobble: { depth: 0.35, speed: 17 } });
    noise(out, { at, seconds: 0.1, volume: 0.12, from: 3.5, to: 1.5 });
  },
  // A low whoosh and a slide up: slipping away.
  escaped: (out, at) => {
    noise(out, { at, seconds: 0.3, volume: 0.1, from: 1.2, to: 0.3 });
    tone(out, { at: at + 0.05, seconds: 0.35, volume: 0.16, from: 98, to: 196, wave: "triangle", hold: 0.5 });
  },
  pulse: (out, at) => {
    [1_700, 2_300, 3_100].forEach((high, i) => pew(out, at + i * 0.075, 0.3, high));
  },
  explosion: (out, at, intensity) => {
    const shots = 2 + intensity;
    for (let i = 0; i < shots; i++) pew(out, at + i * 0.06, 0.4, 3_400 - i * 260);
    boom(out, at + shots * 0.06, intensity / 5);
  },
  brutality: (out, at) => {
    for (let i = 0; i < 12; i++) pew(out, at + i * 0.05, 0.35, i % 2 ? 3_600 : 2_400);
    boom(out, at + 0.15, 0.5);
    boom(out, at + 0.6, 1);
  },
  // A low organ chord swelling up, like something holy just happened. The queen gets a thump underneath.
  sacrifice: (out, at, intensity) => {
    const organ = filtered(out, "lowpass", 700);
    [55, 65.41, 82.41, 110].slice(0, 2 + Math.min(2, intensity - 2)).forEach((hertz, i) => {
      tone(organ, { at: at + i * 0.06, seconds: 0.9, volume: 0.12, from: hertz, wave: "triangle", hold: 0.6, attack: 0.15 });
      tone(organ, { at: at + i * 0.06, seconds: 0.8, volume: 0.04, from: hertz * 2, wave: 0.5, hold: 0.5, attack: 0.2 });
    });
    if (intensity >= 5) boom(out, at, 0.6);
  },
  // Alarm, charging up, shot.
  finish_him: (out, at) => {
    for (let i = 0; i < 4; i++) tone(out, { at: at + i * 0.1, seconds: 0.09, volume: 0.2, from: i % 2 ? 660 : 990, wave: 0.5, hold: 0.8 });
    tone(out, { at: at + 0.15, seconds: 0.4, volume: 0.14, from: 180, to: 2_800, wave: 0.125, hold: 0.9 });
    pew(out, at + 0.55, 1, 3_800);
    boom(out, at + 0.58, 0.5);
  },
  fatality: (out, at) => {
    for (let shot = 0; shot < 3; shot++) {
      const start = at + shot * 0.38;
      for (let i = 0; i < 4; i++) pew(out, start + i * 0.05, 0.6, 3_800 - shot * 500);
      boom(out, start + 0.1, 0.4 + shot * 0.3);
    }
    tone(out, { at: at + 1, seconds: 1, volume: 0.2, from: 1_800, to: 45, wave: 0.5, hold: 0.7, wobble: { depth: 0.2, speed: 22 } });
  },
};

/** Null while audio is locked, so sounds don't pile up and all play at the first click. */
function output(): (Output & { at: number }) | null {
  if (mixer?.ctx.state !== "running") return null;
  return { ctx: mixer.ctx, to: mixer.sound, at: mixer.ctx.currentTime };
}

/** Near the key of whatever is playing. Without music, A minor. */
export const tunedTo = (chord: string): Tuned => (index, low = LOW) => frequency(chordNote(chord, index, low));
const tuned = () => tunedTo(wanted && isOn("music") ? effectChord(playlist[track]) : "Am7");

export function playSound(name: keyof typeof SOUNDS) {
  const out = output();
  if (out) SOUNDS[name](out, out.at, tuned());
}

/** One syllable of a story character talking. */
export function playVoice(midi: number) {
  const out = output();
  // Everyone mumbles low and soft. `midi` only says who is higher than whom.
  const low = 43 + (midi - 40) * 0.4 + Math.floor(Math.random() * 4);
  if (out) tone(filtered(out, "lowpass", 700), { at: out.at, seconds: 0.06, volume: 0.13, from: frequency(low), wave: "triangle", hold: 0.3, attack: 0.008 });
}

/** Each hit in a row starts a step higher up the chord, with one more note. */
export function playCombo(count: number) {
  const out = output();
  if (!out) return;
  const note = tuned();
  const hits = Math.min(count, 6);
  SOUNDS.capture(out, out.at, note);
  for (let i = 0; i <= hits; i++) pluck(out, out.at + 0.05 + i * 0.05, note(hits - 2 + i), i === hits ? 0.35 : 0.14);
}

export function playEffectSound(effect: EffectName, intensity: number) {
  const out = output();
  if (!out) return;
  const small = effect === "crack" || effect === "escaped" || effect === "pulse" || (effect === "sacrifice" && intensity < 5);
  if (!small) duck(effect === "explosion" ? 0.5 : 1);
  EFFECT_SOUNDS[effect](out, out.at, intensity);
}
