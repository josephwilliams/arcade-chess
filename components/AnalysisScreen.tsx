"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { send, subscribe } from "@/lib/socket";
import { fromGame, fromReplay, type Study } from "@/lib/study";
import { decodeReplay } from "@/shared/replay";
import { Analysis } from "./Analysis";
import { Octopus } from "./Octopus";
import { useHash } from "./useHash";

/** The analysis board's own page. After the # is a finished game's id, or a whole game packed the way killcams are. */
export function AnalysisScreen() {
  const hash = useHash();
  if (hash === null) return <Loading />;
  const params = new URLSearchParams(hash);
  const id = params.get("g");
  return id ? <Stored key={hash} id={id} black={params.get("v") === "b"} /> : <Packed key={hash} hash={hash} />;
}

function Loading({ children = "Loading the game…" }: { children?: string }) {
  return <main className="notice"><h1>Analysis</h1><p>{children}</p></main>;
}

function Missing({ children }: { children: string }) {
  return (
    <main className="notice">
      <Octopus />
      <h1>No finished game here</h1>
      <p>{children}</p>
      <Link className="button primary" href="/">Start a new game</Link>
    </main>
  );
}

function Packed({ hash }: { hash: string }) {
  const [study] = useState(() => {
    const replay = decodeReplay(hash);
    return replay && fromReplay(replay);
  });
  return study ? <Analysis study={study} /> : <Missing>Part of the link may have been cut off. Ask for it again.</Missing>;
}

function Stored({ id, black }: { id: string; black: boolean }) {
  /** Null once we know there isn't one. */
  const [study, setStudy] = useState<Study | null>();
  const [online, setOnline] = useState(true);
  const loaded = study !== undefined;
  useEffect(() => {
    if (loaded) return;
    const unsubscribe = subscribe({
      onMessage: (message) => {
        const past = message.t === "past" && message.game.id === id ? fromGame(message.game) : null;
        // The first answer counts. A second would reset the board.
        if (past) setStudy((current) => current ?? (black ? { ...past, view: "black" } : past));
        else if (message.t === "error" || message.t === "past") setStudy((current) => current ?? null);
      },
      onOpen: () => {
        setOnline(true);
        send({ t: "past", id });
      },
      onClose: () => setOnline(false),
    });
    return () => void unsubscribe();
  }, [id, black, loaded]);
  if (study === undefined) return <Loading>{online ? undefined : "Reconnecting…"}</Loading>;
  return study ? <Analysis study={study} /> : <Missing>The game may still be going, or the link may be wrong. You can analyze a game once it’s over.</Missing>;
}
