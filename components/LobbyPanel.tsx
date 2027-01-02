"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { lastProfile, send, subscribe } from "@/lib/socket";
import { prepareAudio } from "@/lib/sound";
import { DARE_RUNS, dareFor, nextDareRun, today } from "@/shared/dares";
import { BOT_LEVELS, TIME_CONTROLS, VARIANTS, type BotLevel, type ClientMessage, type LiveGame, type Profile, type TimeControlId, type TopGame, type Variant } from "@/shared/protocol";
import { rankOf } from "@/shared/ranks";
import { BOT_PLAYERS, START_RATING } from "@/shared/tuning";
import { SignInButton } from "./Account";
import { Badge } from "./Badge";
import { Blurb } from "./Blurb";
import { PixelBot } from "./PixelBot";
import { RankCard, RankEmblem, RankLadder } from "./RankEmblem";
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
  const [profile, setProfile] = useState<Profile | null>(lastProfile);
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

  // The splash behind the cards: each card is told where it sits in the lobby, so together they show one picture.
  // After every render, as cards come and go, and whenever the lobby changes size.
  const playTile = useRef<HTMLElement>(null);
  const placeSplash = () => {
    const lobby = playTile.current?.closest<HTMLElement>(".lobby");
    if (!lobby) return;
    const box = lobby.getBoundingClientRect();
    lobby.style.setProperty("--splash-size", `${box.width}px ${box.height}px`);
    for (const tile of lobby.querySelectorAll<HTMLElement>(".tile")) {
      const at = tile.getBoundingClientRect();
      tile.style.setProperty("--splash-at", `${box.left - at.left}px ${box.top - at.top}px`);
    }
  };
  useLayoutEffect(placeSplash);
  useEffect(() => {
    const lobby = playTile.current?.closest(".lobby");
    if (!lobby) return;
    const watch = new ResizeObserver(() => placeSplash());
    watch.observe(lobby);
    return () => watch.disconnect();
  }, []);

  const terms = { timeControl, variant };
  const guest = profile ? !profile.member : false;
  const others = live.filter(({ id }) => id !== top?.id);
  const dare = profile && dareFor(today());
  const { done, streak } = profile?.dare ?? { done: false, streak: 0 };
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
      <section ref={playTile} className="tile play-tile" aria-label="Play">
        {hero}
        {seeking ? looking : choose}
        {!online && <p className="offline" role="status">Can’t reach the game server. Retrying…</p>}
      </section>
      <RankTile profile={profile} timeControl={timeControl} />
      <section className="tile dare-tile">
        {/* The dare, and big beside it, the badge it wins. */}
        {dare && (
          <div className="dare-today">
            <Blurb icon="Dares" color={done ? "#6dff8f" : "#ffd400"} title={done ? "Dare done" : "Today’s dare"}>
              {done ? "Done for today. New dare tomorrow." : `${dare.text}.`}
            </Blurb>
            <Badge id={dare.id} group="Dares" big />
          </div>
        )}
        {dare && <DareRun streak={profile.member ? streak : 0} profile={profile} />}
        {/* Until the profile comes, the card holds the space it will take, so nothing moves when it fills in. */}
        {!dare && (
          <div className="placeholder" aria-hidden>
            <div className="dare-today">
              <Blurb icon="Dares" color="#ffd400" title="Today’s dare">
                <br />
              </Blurb>
              <span className="badge" />
            </div>
            <div className="dare-run" />
          </div>
        )}
      </section>
      <Link className="tile story-tile" href="/story">
        {/* You, as you look right now: the story is yours to play. */}
        {profile ? <PixelBot {...profile} /> : <div className="pixelbot" />}
        <span>
          <strong>Story mode</strong>
          <span>Season 1: aliens have invaded. Beat them one board at a time.</span>
        </span>
      </Link>
      <section className="tile bots-tile" aria-labelledby="bots">
        {/* The bots are the octopus, charged up: all of him, arms trailing behind the buttons. */}
        <span className="bots-octopus" aria-hidden>
          <PixelBot {...BOT_PLAYERS.medium} whole />
        </span>
        <h2 id="bots">Play the bot</h2>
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

/** Dares done in a row, and how far that is toward the next weapon, shown in your goo's hand: a pip a day for a week, then a bar. */
function DareRun({ streak, profile }: { streak: number; profile: Profile }) {
  const next = nextDareRun(streak);
  if (!next) return <p className="dare-run">{streak} days in a row. You have every dare weapon.</p>;
  const from = DARE_RUNS[DARE_RUNS.indexOf(next) - 1]?.days ?? 0;
  const label = streak ? `Day ${streak} of ${next.days} for the ${next.name}` : `Do ${next.days} days in a row for the ${next.name}`;
  return (
    // A guest's run is the same, without their goo holding the prize.
    <div className={profile.member ? "dare-run" : "dare-run guest"}>
      {profile.member && <PixelBot bot={profile.bot} goo={profile.goo} piece={profile.piece} weapon={next.weapon} />}
      <p>{label}</p>
      {next.days <= 7 ? (
        <span className="days" role="img" aria-label={`${streak} of ${next.days} days`}>
          {Array.from({ length: next.days }, (_, day) => <i key={day} className={day < streak ? "on" : ""} />)}
        </span>
      ) : (
        <span className="rank-bar" role="img" aria-label={`${streak} of ${next.days} days`}>
          <i style={{ width: `${((streak - from) / (next.days - from)) * 100}%` }} />
        </span>
      )}
    </div>
  );
}

/** Your rank at the clock you've picked, or for a guest, what signing in gets you. */
function RankTile({ profile, timeControl }: { profile: Profile | null; timeControl: TimeControlId }) {
  const ranks = useRef<HTMLDialogElement>(null);
  // Until the profile comes, an unseen card holds the tile at the height the real one will have.
  if (!profile) {
    return (
      <section className="tile rank-tile" aria-hidden>
        <div className="placeholder">
          <RankCard rating={START_RATING} label="Your rank" size={88} />
        </div>
      </section>
    );
  }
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
  const rating = standing?.rating ?? START_RATING;
  const open = () => {
    ranks.current?.showModal();
    ranks.current?.querySelector(".here")?.scrollIntoView({ block: "center" });
  };
  return (
    <>
      <button className="tile rank-tile" onClick={open} aria-haspopup="dialog">
        <RankCard rating={rating} place={standing?.place} label={`${profile.name}’s ${timeControl} rank${standing ? "" : ", once you play"}`} size={88} />
      </button>
      {/* Every rank, with yours marked. Closes on Escape, the button, or a click outside it. */}
      <dialog ref={ranks} className="ranks-dialog" onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}>
        <div>
          <header>
            <h2>Ranks</h2>
            <button className="button" onClick={() => ranks.current?.close()}>Close</button>
          </header>
          <p>
            Your {timeControl} rating is <strong>{rating}</strong>{standing ? "." : ", where everyone starts."} Each time control has its own.
          </p>
          <RankLadder rating={rating} />
        </div>
      </dialog>
    </>
  );
}
