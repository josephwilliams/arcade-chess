"use client";

import { useSyncExternalStore } from "react";
import { isProfane, onProfaneChange, setProfane } from "@/lib/profanity";

export function ProfaneButton() {
  const on = useSyncExternalStore(onProfaneChange, isProfane, () => false);
  return (
    <button className="button" aria-pressed={on} onClick={() => setProfane(!on)}>
      Profane mode {on ? "on" : "off"}
    </button>
  );
}
