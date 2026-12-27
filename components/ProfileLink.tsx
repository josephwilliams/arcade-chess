"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { onBotChange, savedBot } from "@/lib/myBot";
import type { PlayerInfo } from "@/shared/protocol";
import { PixelBot } from "./PixelBot";

/** Your goo, close up and standing still. */
export function ProfileLink() {
  const saved = useSyncExternalStore(onBotChange, savedBot, () => null);
  const look = saved && (JSON.parse(saved) as Pick<PlayerInfo, "bot" | "goo" | "hat">);
  return (
    <Link className="my-bot" href="/profile" aria-label="Your profile" title="Your profile">
      {look && <PixelBot {...look} goo={look.goo ?? "goo"} still />}
    </Link>
  );
}
