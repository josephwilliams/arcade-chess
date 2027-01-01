"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { send, subscribe } from "@/lib/socket";
import { prepareAudio } from "@/lib/sound";
import { dareFor, today } from "@/shared/dares";
import { castLook } from "@/shared/story";
import { BOT_LEVELS, TIME_CONTROLS, VARIANTS, type BotLevel, type ClientMessage, type LiveGame, type Profile, type TimeControlId, type TopGame, type Variant } from "@/shared/protocol";
import { rankOf } from "@/shared/ranks";
import { BOT_PLAYERS, START_RATING } from "@/shared/tuning";
import { SignInButton } from "./Account";
import { Blurb } from "./Blurb";
import { PixelBot } from "./PixelBot";
import { RankCard, RankEmblem } from "./RankEmblem";
import { TopBoard } from "./TopBoard";

const ids = Object.keys(TIME_CONTROLS) as TimeControlId[];
const LIVE_MS = 8_000;

interface Terms {
  timeControl: TimeControlId;
  variant: Variant;
}

/** Where the stylesheet goes to two columns, which is when there's room for the top game. */
const WIDE = "(width >= 64rem)";

/** The lobby's tiles. `hero` leads the play tile; `children` are the small print at the bottom. */
export function LobbyPanel({ hero, children }: { hero: ReactNode; children: ReactNode }) {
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
  const guest = profile ? !profile.member : false;
  const others = live.filter(({ id }) => id !== top?.id);
  const dare = profile && dareFor(today());
  const { done, streak } = profile?.dare ?? { done: false, streak: 0 };
  const days = streak === 1 ? "1 day" : `${streak} days`;
  const looking = (
    <div className="looking">
      <p role="status">{online ? `Looking for a ${seeking?.timeControl}${seeking?.variant === "chess960" ? " Chess960" : ""} opponent…` : "Reconnecting…"}</p>
      <button className="button" onClick={() => seek(null)}>Stop looking</button>
    </div>
  );
  const choose = (
    <>
      {/* The label sits above the box, not on its edge as a legend would. */}
      <div className="time-choice">
        <span id="time-choice-label">Minutes + seconds per move</span>
        <fieldset className="times" aria-labelledby="time-choice-label">
          {ids.map((id) => (
            <label key={id}>
              <input type="radio" name="time" checked={timeControl === id} onChange={() => setTimeControl(id)} />
              <span>{id}</span>
            </label>
          ))}
        </fieldset>
      </div>
      {guest ? (
        <SignInButton>
          <button className="button primary play">Find an opponent</button>
        </SignInButton>
      ) : (
        <button className="button primary play" onClick={() => seek(terms)}>Find an opponent</button>
      )}
      <div className="pair">
        {guest ? (
          <SignInButton>
            <button className="button">Invite a friend</button>
          </SignInButton>
        ) : (
          <button className="button" onClick={() => start("invite", { t: "create", ...terms })}>{starting === "invite" ? "Starting…" : "Invite a friend"}</button>
        )}
        <button
          className="button"
          aria-pressed={variant === "chess960"}
          title="Back row shuffled, the same for both sides"
          onClick={() => setVariant(variant === "chess960" ? "standard" : "chess960")}
        >
          {VARIANTS.chess960}
        </button>
      </div>
    </>
  );

  return (
    <>
      <section className="tile play-tile" aria-label="Play">
        {hero}
        {seeking ? looking : choose}
        {!online && <p className="offline" role="status">Can’t reach the game server. Retrying…</p>}
      </section>
      <RankTile profile={profile} timeControl={timeControl} />
      <section className="tile dare-tile">
        {dare && (
          <Blurb icon="Dares" color={done ? "#6dff8f" : "#ffd400"} title={done ? "Dare done" : "Today’s dare"}>
            {done ? `${days} in a row${streak < STAFF_DAYS ? `, ${streak} of ${STAFF_DAYS} toward the Wizard’s staff` : ""}. New dare tomorrow.` : `${dare.text}. ${dareWhy(streak)}`}
          </Blurb>
        )}
      </section>
      <Link className="tile story-tile" href="/story">
        <PixelBot {...castLook("zorp")} />
        <span>
          <strong>Story mode</strong>
          <span>Aliens have invaded. Beat them one board at a time.</span>
        </span>
      </Link>
      <section className="tile bots-tile" aria-labelledby="bots">
        <h2 id="bots">
          <PixelBot {...BOT_PLAYERS.medium} />
          Play the bot
        </h2>
        <div>
          {BOT_LEVELS.map((level, i) => (
            <button key={level} className="button" onClick={() => start(level, { t: "bot", ...terms, level })}>
              {/* How hard, at a glance: one pip to three. */}
              <span className="pips" aria-hidden>
                {BOT_LEVELS.map((_, pip) => <i key={pip} className={pip <= i ? "on" : ""} />)}
              </span>
              <strong>{starting === level ? "Starting…" : BOT_PLAYERS[level].name}</strong>
              <small>{level[0].toUpperCase() + level.slice(1)}</small>
            </button>
          ))}
        </div>
      </section>
      <TopBoard game={top} />
      <div className="small-print">{children}</div>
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

/** Days of dares in a row that earn the Wizard's staff. */
const STAFF_DAYS = 7;

/** What doing today's dare earns. */
function dareWhy(streak: number): string {
  if (streak >= STAFF_DAYS) return `Earns a badge, and keeps your ${streak}-day run going.`;
  if (streak > 0) return `Earns a badge, and makes ${streak + 1} of ${STAFF_DAYS} days toward the Wizard’s staff.`;
  return `Earns a badge. Do ${STAFF_DAYS} days running for the Wizard’s staff.`;
}

/** Your rank at the clock you've picked, or for a guest, what signing in gets you. */
function RankTile({ profile, timeControl }: { profile: Profile | null; timeControl: TimeControlId }) {
  if (!profile) return <section className="tile rank-tile" aria-hidden />;
  if (!profile.member) {
    return (
      <section className="tile rank-tile">
        <RankEmblem rank={rankOf(START_RATING)} size={72} />
        <div>
          <strong>Get a rank</strong>
          <p>Sign in and play people to climb from Bronze to Arcade Legend.</p>
          <SignInButton>
            <button className="button">Sign in</button>
          </SignInButton>
        </div>
      </section>
    );
  }
  const standing = profile.ranked[timeControl];
  return (
    <section className="tile rank-tile">
      <RankCard rating={standing?.rating ?? START_RATING} place={standing?.place} label={standing ? `Your ${timeControl} rank` : `Your ${timeControl} rank, once you play`} size={88} />
    </section>
  );
}
