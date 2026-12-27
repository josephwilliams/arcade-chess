"use client";

import { useEffect } from "react";
import { playSound } from "@/lib/sound";
import { send } from "@/lib/socket";
import { GOOS } from "@/shared/wardrobe";
import { PixelBot } from "./PixelBot";

/** A goo that was just won, and a button to become it. Never show it over a game that's still going. */
export function GooUnlocked({ id, bot, onClose }: { id: string; bot: number; onClose: () => void }) {
  const { name, how } = GOOS.find((goo) => goo.id === id)!;

  useEffect(() => playSound("ready"), []);
  useEffect(() => {
    const onKey = ({ key }: KeyboardEvent) => key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="new-goo" role="dialog" aria-modal aria-labelledby="new-goo">
      <div>
        <p>New goo unlocked</p>
        <PixelBot bot={bot} goo={id} mood="dance" />
        <h2 id="new-goo">{name}</h2>
        <p>{how}</p>
        <div className="controls">
          <button className="button primary" autoFocus onClick={() => {
            send({ t: "wear", slot: "goo", id });
            onClose();
          }}>Be this</button>
          <button className="button" onClick={onClose}>Not now</button>
        </div>
      </div>
    </div>
  );
}
