"use client";

import { useEffect, useState } from "react";
import { playVoice } from "@/lib/sound";
import type { Look } from "@/lib/pixelbot";
import { CAST, type CastId, type Place, type Say } from "@/shared/story";
import { PixelBot } from "./PixelBot";
import { Scene } from "./Scene";

const LETTER_MS = 26;

interface Props {
  place: Place;
  lines: Say[];
  /** Your own bot plays you. */
  me: Look;
  onDone: () => void;
}

/** A conversation between two bots in front of a backdrop. Click to finish a line, then to move on. */
export function Cutscene({ place, lines, me, onDone }: Props) {
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(0);
  const { who, text } = lines[index];
  const done = shown >= text.length;

  useEffect(() => {
    if (done) return;
    const timer = setTimeout(() => {
      if (shown % 2 === 0 && text[shown] !== " ") playVoice(CAST[who].voice);
      setShown(shown + 1);
    }, LETTER_MS);
    return () => clearTimeout(timer);
  }, [shown, done, text, who]);

  function next() {
    if (!done) return setShown(text.length);
    if (index === lines.length - 1) return onDone();
    setIndex(index + 1);
    setShown(0);
  }

  // You stand on the left. Whoever spoke most recently (or is about to) stands on the right.
  const heard = [...lines.slice(0, index + 1).toReversed(), ...lines.slice(index)].find((line) => line.who !== "you");
  const look = (id: CastId): Look => (id === "you" ? me : CAST[id]);
  return (
    <section className="cutscene" aria-label="Story">
      <div className="set">
        <Scene place={place} />
        <div className={`actor ${who === "you" ? "talking" : ""}`}>
          <PixelBot {...me} dance={null} mood={who === "you" && !done ? "dance" : "float"} />
        </div>
        {heard && (
          <div className={`actor right ${who !== "you" ? "talking" : ""}`}>
            <PixelBot {...look(heard.who)} dance={null} mood={who !== "you" && !done ? "dance" : "float"} />
          </div>
        )}
      </div>
      <button className="dialogue" autoFocus onClick={next}>
        <strong>{CAST[who].name}</strong>
        <span aria-hidden>{text.slice(0, shown)}</span>
        <span className="sr-only">{text}</span>
        <i aria-hidden>{done ? "▼" : ""}</i>
      </button>
      <button className="skip" onClick={onDone}>Skip</button>
    </section>
  );
}
