"use client";

import Script from "next/script";
import { useSyncExternalStore } from "react";
import { GA_ID } from "@/lib/consent";

const KEY = "analytics-consent";
const listeners = new Set<() => void>();

/** "open" outside the EU and friends, else what they chose, or "ask" until they do. Null on the server. */
function choice(): "open" | "yes" | "no" | "ask" {
  if (!document.cookie.split("; ").includes("region=ask")) return "open";
  const saved = localStorage.getItem(KEY);
  return saved === "yes" || saved === "no" ? saved : "ask";
}

function choose(value: "yes" | "no") {
  localStorage.setItem(KEY, value);
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener));

/** Google Analytics on the live site, after a yes where the law wants one. */
export function Analytics() {
  const state = useSyncExternalStore(subscribe, choice, () => null);
  if (process.env.NEXT_PUBLIC_VERCEL_ENV !== "production" || state === null || state === "no") return null;
  if (state === "ask") {
    return (
      <div className="consent" role="dialog" aria-label="Analytics">
        <p>Can we count visits with Google Analytics? It helps us see what people play. Nothing else is tracked.</p>
        <div className="controls">
          <button className="button primary" onClick={() => choose("yes")}>Allow</button>
          <button className="button" onClick={() => choose("no")}>No thanks</button>
        </div>
      </div>
    );
  }
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
      <Script id="ga" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${GA_ID}');`}
      </Script>
    </>
  );
}
