"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { send, subscribe } from "@/lib/socket";
import { prepareAudio } from "@/lib/sound";
import { dareFor, today } from "@/shared/dares";
import { BOT_LEVELS, TIME_CONTROLS, VARIANTS, type BotLevel, type ClientMessage, type LiveGame, type Profile, type TimeControlId, type TopGame, type Variant } from "@/shared/protocol";
import { Blurb } from "./Blurb";
import { PixelBot } from "./PixelBot";
import { TopBoard } from "./TopBoard";

const ids = Object.keys(TIME_CONTROLS) as TimeControlId[];
const variants = Object.keys(VARIANTS) as Variant[];
const LIVE_MS = 8_000;

interface Terms {
  timeControl: TimeControlId;
  variant: Variant;
}

/** Where the stylesheet goes to two columns, which is when there's room for the top game. */
const WIDE = "(width >= 64rem)";

/** `children` go under the panel, after the dare. */
export function LobbyPanel({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [timeControl, setTimeControl] = useState<TimeControlId>("3+0");
  const [variant, setVariant] = useState<Variant>("standard");
  const [seeking, setSeeking] = useState<Terms | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [live, setLive] = useState<LiveGame[]>([]);
  const [top, setTop] = useState<TopGame | null>();
  const [online, setOnline] = useState(true);
  /** The button that was pressed. It says so itself, because an extra line would push everything else about. */
  const [starting, setStarting] = useState<"invite" | BotLevel | null>(null);
  const seekingRef = useRef<Terms | null>(null);

  function seek(next: Terms | null) {
    seekingRef.current = next;
    setSeeking(next);
    send(next ? { t: "seek", ...next } : { t: "unseek" });
  }

  function start(button: "invite" | BotLevel, message: ClientMessage) {
    setStarting(button);
    send(message);
  }

  useEffect(() => {
    prepareAudio();
    const wide = matchMedia(WIDE);
    let following = false;
    // Only while it can be seen.
    const followTop = () => {
      const on = wide.matches && !document.hidden;
      if (!wide.matches) setTop(undefined);
      if (on || following) send({ t: "top", on });
      following = on;
    };
    const unsubscribe = subscribe({
      onMessage: (message) => {
        if (message.t === "profile") setProfile(message.profile);
        if (message.t === "live") setLive(message.games);
        if (message.t === "top") setTop(message.game);
        if (message.t !== "created") return;
        seekingRef.current = null;
        setSeeking(null);
        setStarting(null);
        router.push(`/game/${message.id}`);
      },
      onOpen: () => {
        setOnline(true);
        send({ t: "profile" });
        send({ t: "live" });
        following = false;
        followTop();
        // The server forgets a search when the connection drops.
        if (seekingRef.current) send({ t: "seek", ...seekingRef.current });
      },
      onClose: () => setOnline(false),
    });
    wide.addEventListener("change", followTop);
    document.addEventListener("visibilitychange", followTop);
    const timer = setInterval(() => {
      if (!document.hidden) send({ t: "live" });
    }, LIVE_MS);
    return () => {
      clearInterval(timer);
      wide.removeEventListener("change", followTop);
      document.removeEventListener("visibilitychange", followTop);
      if (following) send({ t: "top", on: false });
      unsubscribe();
      if (!seekingRef.current) return;
      seekingRef.current = null;
      setSeeking(null);
      send({ t: "unseek" });
    };
  }, [router]);

  const terms = { timeControl, variant };
  const others = live.filter(({ id }) => id !== top?.id);
  const dare = profile && dareFor(today());
  const { done, streak } = profile?.dare ?? { done: false, streak: 0 };
  const days = streak === 1 ? "1 day" : `${streak} days`;
  const panel = seeking ? (
    <div className="panel looking">
      <p role="status">{online ? `Looking for a ${seeking.timeControl}${seeking.variant === "chess960" ? " Chess960" : ""} opponent…` : "Reconnecting…"}</p>
      <button className="button" onClick={() => seek(null)}>Stop looking</button>
    </div>
  ) : (
    <div className="panel">
      <fieldset className="times">
        <legend>Minutes + seconds per move</legend>
        {ids.map((id) => (
          <label key={id}>
            <input type="radio" name="time" checked={timeControl === id} onChange={() => setTimeControl(id)} />
            <span>{id}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="variants">
        <legend>{variant === "chess960" ? "Back row shuffled, same for both sides" : "Starting position"}</legend>
        {variants.map((id) => (
          <button key={id} className="button" aria-pressed={variant === id} onClick={() => setVariant(id)}>{VARIANTS[id]}</button>
        ))}
      </fieldset>
      <button className="button primary play" onClick={() => seek(terms)}>Find an opponent</button>
      <button className="button invite-button" onClick={() => start("invite", { t: "create", ...terms })}>{starting === "invite" ? "Starting…" : "Invite a friend"}</button>
      <Link className="button story-button" href="/story">Story mode: alien invasion</Link>
      <fieldset className="bots">
        <legend>Play the bot</legend>
        {BOT_LEVELS.map((level) => (
          <button key={level} className="button" onClick={() => start(level, { t: "bot", ...terms, level })}>
            {starting === level ? "Starting…" : level[0].toUpperCase() + level.slice(1)}
          </button>
        ))}
      </fieldset>
      {!online && <p className="offline" role="status">Can’t reach the game server. Retrying…</p>}
    </div>
  );

  return (
    <>
      {panel}
      <TopBoard game={top} />
      <div className="below">
        {dare && (
          <Blurb icon="Dares" color={done ? "#6dff8f" : "#ffd400"} title={done ? "Dare done" : "Today’s dare"}>
            {done ? `${days} in a row. New dare tomorrow.` : `${dare.text}.${streak ? ` Keep your ${streak}-day run going.` : ""}`}
          </Blurb>
        )}
        {children}
      </div>
      {others.length > 0 && (
        <section className="live">
          <h2>Watch live</h2>
          <ul>
            {others.map(({ id, players: { white, black }, moves, watching }) => (
              <li key={id}>
                <Link href={`/game/${id}`}>
                  <PixelBot {...white} />
                  <span>
                    {white.name} vs {black.name}
                    <small>Move {Math.ceil((moves + 1) / 2)}{watching > 0 && `, ${watching} watching`}</small>
                  </span>
                  <PixelBot {...black} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
