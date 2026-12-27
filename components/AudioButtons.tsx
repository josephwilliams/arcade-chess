"use client";

import { useSyncExternalStore } from "react";
import { currentSong, isOn, nextSong, onSettingChange, setOn, type Channel } from "@/lib/sound";

function Toggle({ channel, label }: { channel: Channel; label: string }) {
  const on = useSyncExternalStore(onSettingChange, () => isOn(channel), () => true);
  return (
    <button className="button" onClick={() => setOn(channel, !on)}>
      {label} {on ? "on" : "off"}
    </button>
  );
}

export function AudioButtons() {
  const song = useSyncExternalStore(onSettingChange, currentSong, () => "");
  return (
    <>
      <button className="button song" aria-label={`Playing ${song}. Next song`} onClick={nextSong}>
        {/* The font has no note of its own */}
        <svg viewBox="0 0 6 8" width="12" height="16" shapeRendering="crispEdges" fill="currentColor" aria-hidden>
          <path d="M3 0h1v1h1v1h1v2h-1v-1h-1v4h-1v1h-2v-1h-1v-1h1v-1h2z" />
        </svg>
        {song}
      </button>
      <Toggle channel="music" label="Music" />
      <Toggle channel="sound" label="Sound" />
    </>
  );
}
