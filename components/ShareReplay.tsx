"use client";

import { useState } from "react";
import { encodeReplay, type Replay } from "@/shared/replay";

export function ShareReplay({ replay }: { replay: Replay }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = `${location.origin}/replay#${encodeReplay(replay)}`;
    // Phones get their share sheet. Backing out of it is fine.
    if (navigator.share && matchMedia("(pointer: coarse)").matches) return navigator.share({ title: "Killcam", url }).catch(() => {});
    await navigator.clipboard.writeText(url);
    setCopied(true);
  }
  return <button className="button" onClick={() => void share()}>{copied ? "Link copied" : "Share killcam"}</button>;
}
