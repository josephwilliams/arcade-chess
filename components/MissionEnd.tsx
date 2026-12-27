"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { send, subscribe } from "@/lib/socket";
import { followUp, type Mission } from "@/shared/story";
import type { Profile } from "@/shared/protocol";
import { Cutscene } from "./Cutscene";

const CURTAIN_MS = 2_800;

/** What follows a story battle: the verdict, the prize if there is one, then the closing scene. */
export function MissionEnd({ mission, won, prize, onRetry }: { mission: Mission; won: boolean; prize: ReactNode; onRetry: () => void }) {
  const [stage, setStage] = useState<"board" | "verdict" | "scene">("board");
  const router = useRouter();
  const [me, setMe] = useState<Profile | null>(null);

  useEffect(() => subscribe({ onMessage: (message) => message.t === "profile" && setMe(message.profile), onOpen: () => send({ t: "profile" }) }), []);
  // Let the final explosion play out first.
  useEffect(() => {
    const timer = setTimeout(() => setStage("verdict"), CURTAIN_MS);
    return () => clearTimeout(timer);
  }, []);

  if (stage === "board") return null;
  if (stage === "scene" && prize) return prize;
  if (stage === "scene" && me) {
    return (
      <div className="curtain">
        <Cutscene place={mission.place} lines={mission.after} me={me} onDone={() => {
          const next = followUp(mission, me.found);
          router.push(next ? `/story#${next.id}` : "/story");
        }} />
      </div>
    );
  }
  return (
    <div className="curtain" role="dialog" aria-label={won ? "Mission complete" : "Mission failed"}>
      <h2 className={won ? "passed" : "abducted"}>{won ? (mission.finale ?? "Mission complete") : "Abducted"}</h2>
      <p>{won ? `${mission.title}. Respect +` : "They beamed you up. They also beamed you back, so you can try again."}</p>
      <div className="controls">
        {won ? (
          <>
            <button className="button primary" autoFocus onClick={() => setStage("scene")}>Continue</button>
            {!prize && <Link className="button" href="/story">Back to the map</Link>}
          </>
        ) : (
          <>
            <button className="button primary" autoFocus onClick={onRetry}>Try again</button>
            <Link className="button" href="/story">Back to the map</Link>
          </>
        )}
      </div>
    </div>
  );
}
