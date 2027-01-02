"use client";

import { useEffect, useRef, useState } from "react";
import { nextSong, playCombo, playSound, prepareAudio, startMusic, stopMusic } from "@/lib/sound";
import type { Color, EffectName } from "@/shared/protocol";
import { DANCES, GOOS, HATS, PIECES } from "@/shared/wardrobe";
import { TRACKS } from "@/lib/tracks";
import { Board, type BoardHandle } from "./Board";
import { Effects, type EffectsHandle } from "./Effects";
import { GooUnlocked } from "./GooUnlocked";
import { PixelBot } from "./PixelBot";
import { RankProgress } from "./RankEmblem";
import { Splatter } from "./Splatter";
import { gooColor } from "@/lib/goos";

const EFFECTS: [EffectName, number][] = [
  ["crack", 1],
  ["crack", 2],
  ["escaped", 1],
  ["pulse", 1],
  ["explosion", 2],
  ["explosion", 5],
  ["brutality", 5],
  ["sacrifice", 2],
  ["sacrifice", 4],
  ["sacrifice", 5],
  ["finish_him", 4],
  ["fatality", 5],
];
const LINE = "e2e4 e7e5 g1f3 d8g5 f3g5".split(" ");
const ignore = () => {};
/** Every dance move, each on the piece that opens with it in a game. */
const HOVERS: [label: string, piece: string, dance: string | null, swagger: number][] = [
  ["Wiggle", "wP", null, 1],
  ["Has eaten 3", "wP", null, 1.3],
  ["Flip", "wN", "flip", 1],
  ["Two-step", "wR", "twostep", 1],
  ["Bounce", "wP", "bounce", 1],
  ["Spin", "wQ", "spin", 1],
  ["Shimmy", "wB", "shimmy", 1],
  ["Bow", "wK", "bow", 1],
];

/** A piece wiggling as if pointed at, breaking into its dance move every few seconds as it does in a game. */
function HoverPiece({ piece, dance, swagger }: { piece: string; dance: string | null; swagger: number }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = box.current!;
    element.style.setProperty("--swagger", String(swagger));
    if (!dance) return;
    element.dataset.dance = dance;
    const stop = () => element.classList.remove("showoff");
    element.addEventListener("animationend", stop);
    const timer = setInterval(() => element.classList.add("showoff"), 2400);
    return () => {
      clearInterval(timer);
      element.removeEventListener("animationend", stop);
    };
  }, [dance, swagger]);
  return <div ref={box} className="splat-piece dance-demo" style={{ backgroundImage: `url("/piece/${piece}.svg")` }} />;
}

export function EffectsPreview() {
  const board = useRef<BoardHandle>(null);
  const effects = useRef<EffectsHandle>(null);
  const [side, setSide] = useState<Color>("white");
  const [chain, setChain] = useState(0);
  const [bots, setBots] = useState(1);
  const [level, setLevel] = useState<0 | 1 | 2>(1);
  const [goo, setGoo] = useState<string | null>(null);
  const [rated, setRated] = useState({ before: 720, after: 800, run: 0 });

  useEffect(() => {
    prepareAudio();
    board.current?.show(LINE, false);
    return stopMusic;
  }, []);

  return (
    <main className="preview">
      {goo && <GooUnlocked id={goo} bot={bots} onClose={() => setGoo(null)} />}
      <div className="controls">
        {GOOS.slice(1).map(({ id, name }) => <button key={id} className="button" onClick={() => setGoo(id)}>Unlock {name}</button>)}
      </div>
      <div className="controls">
        <button className="button" onClick={startMusic}>Play music</button>
        <button className="button" onClick={nextSong}>Next song ({TRACKS.length})</button>
        <button className="button" onClick={stopMusic}>Stop music</button>
        {(["move", "ready", "emote", "toss", "splat", "ring", "rewind", "zap", "chance", "badge", "newBadge", "lowTime", "victory", "defeat", "draw"] as const).map((name) => (
          <button key={name} className="button" onClick={() => playSound(name)}>{name}</button>
        ))}
      </div>
      <div className="controls">
        <button className="button" onClick={() => setSide(side === "white" ? "black" : "white")}>Side: {side}</button>
        {([0, 1, 2] as const).map((value) => (
          <button key={value} className="button" aria-pressed={level === value} onClick={() => setLevel(value)}>Glow {value}</button>
        ))}
      </div>
      <Effects ref={effects} orientation="white" advantage={side} level={level}>
        <Board ref={board} orientation="white" onMove={ignore} />
      </Effects>
      <div className="controls">
        <button
          className="button"
          onClick={() => {
            playSound("capture");
            effects.current?.move("f3", "g5", side, true, null, 1);
          }}
        >
          capture
        </button>
        <button
          className="button"
          onClick={() => {
            playSound("check");
            effects.current?.move("b5", "e8", side, false, "e8", 0);
          }}
        >
          check
        </button>
        <button className="button" onClick={() => effects.current?.doom({ square: "e8", by: side })}>doomed king</button>
        <button className="button" onClick={() => effects.current?.doom(null)}>free king</button>
        <button
          className="button"
          onClick={() => {
            const next = chain + 1;
            setChain(next);
            if (next >= 2) playCombo(next);
            effects.current?.move(next % 2 ? "f3" : "d8", "g5", next % 2 ? "white" : "black", true, null, next);
          }}
        >
          combo hit
        </button>
        <button
          className="button"
          onClick={() => {
            setChain(0);
            effects.current?.move("a2", "a3", side, false, null, 0);
          }}
        >
          break combo
        </button>
        <button className="button" onClick={() => effects.current?.headline("Smothered mate", side)}>headline</button>
        <button className="button" onClick={() => effects.current?.opening("Italian Game: Evans Gambit")}>opening</button>
        {(["rook", "queen", "b4", "stafford", "c4", "f6"] as const).map((nod) => (
          <button key={nod} className="button" onClick={() => effects.current?.nod(nod, "c4", side)}>nod: {nod}</button>
        ))}
        {([["hog", ["g5"]], ["pigs", ["c7", "f7"]], ["octopus", ["g5"]]] as const).map(([critter, squares]) => (
          <button key={critter} className="button" onClick={() => board.current?.hide([...squares], effects.current?.critter(critter, [...squares], side) ?? 0)}>{critter}</button>
        ))}
        {(["quiet", "capture", "check", "castle", "promotion"] as const).map((kind) => (
          <button key={kind} className="button" onClick={() => effects.current?.quiet(kind, "g5", side)}>word: {kind}</button>
        ))}
        {EFFECTS.map(([effect, intensity]) => (
          <button
            key={effect + intensity}
            className="button"
            onClick={() => effects.current?.play({ effect, side, intensity }, "g5")}
          >
            {effect} {intensity}
          </button>
        ))}
      </div>
      <div className="controls">
        <button className="button" onClick={() => setBots(bots + 24)}>More bots</button>
        {([["rank up", 720, 800], ["rank down", 770, 700], ["same rank", 780, 820]] as const).map(([label, before, after]) => (
          <button key={label} className="button" onClick={() => setRated({ before, after, run: rated.run + 1 })}>{label}</button>
        ))}
      </div>
      <div style={{ width: "26rem", padding: "1.25rem", background: "var(--box)" }}>
        <RankProgress key={rated.run} before={rated.before} after={rated.after} />
      </div>
      <div className="parade">
        {Array.from({ length: 24 }, (_, i) => (
          <PixelBot key={bots + i} bot={(bots + i) * 7919} mood={(["float", "dance", "panic", "laugh", "cry", "sleep"] as const)[i % 6]} />
        ))}
        {[...HATS.map(({ id }) => id), "bun", "cap", "eyestalks"].map((hat) => <PixelBot key={hat} bot={24} hat={hat} />)}
        {GOOS.map(({ id }, i) => <PixelBot key={id} goo={id} bot={bots + i} mood={(["float", "dance", "panic", "laugh", "cry", "sleep"] as const)[i % 6]} />)}
        {PIECES.map(({ id }) => <PixelBot key={id} goo="goo" piece={id} bot={24} />)}
        {HATS.map(({ id }) => <PixelBot key={`goo-${id}`} goo="goo" hat={id} bot={24} />)}
        {DANCES.map(({ id }) => <PixelBot key={id} bot={24} dance={id} mood="dance" />)}
        {[2, 4, 6, 8, 10].map((streak) => <PixelBot key={streak} bot={24} streak={streak} />)}
      </div>
      <div className="parade">
        {HOVERS.map(([label, piece, dance, swagger]) => (
          <figure key={label} className="splat-demo">
            <HoverPiece piece={piece} dance={dance} swagger={swagger} />
            <figcaption>{label}</figcaption>
          </figure>
        ))}
      </div>
      <div className="parade">
        {([["Just ate", 0.4], ["Wearing off", 0.15], ["Ate three", 1.2], ["Ate five", 2]] as const).map(([label, mess]) => (
          <figure key={label} className="splat-demo">
            <div className="splat-piece"><Splatter color={gooColor({ bot: 24, goo: "goo" })} mess={mess} seed={7} piece="wN" /></div>
            <figcaption>{label}</figcaption>
          </figure>
        ))}
        {GOOS.slice(0, 6).map(({ id, name }, i) => (
          <figure key={id} className="splat-demo">
            <div className="splat-piece"><Splatter color={gooColor({ bot: bots + i, goo: id })} mess={0.8} seed={i + 1} piece="wN" /></div>
            <figcaption>{name}</figcaption>
          </figure>
        ))}
      </div>
    </main>
  );
}
