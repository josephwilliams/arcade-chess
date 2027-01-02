"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { iconImage } from "@/lib/badge";
import { drawMap, drawSpace, MAP } from "@/lib/map";
import { playSound, prepareAudio } from "@/lib/sound";
import { send, subscribe } from "@/lib/socket";
import type { Profile } from "@/shared/protocol";
import { ACTS, CAST, castLook, followUp, isOpen, MISSIONS, partOf, PARTS, type Mission } from "@/shared/story";
import { GOOS, HATS, DANCES } from "@/shared/wardrobe";
import { SignInWall } from "./Account";
import { Cutscene } from "./Cutscene";
import { PixelBot } from "./PixelBot";
import { StasisPuzzle } from "./StasisPuzzle";

/** The briefing, then the orders, then straight into the puzzle or the battle. */
type Stage = "map" | "brief" | "orders" | "puzzle" | "after";

export function StoryScreen() {
  const router = useRouter();
  const [me, setMe] = useState<Profile | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>("map");
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    prepareAudio();
    const unsubscribe = subscribe({
      onMessage: (message) => {
        if (message.t === "created") router.push(`/game/${message.id}`);
        if (message.t !== "profile") return;
        setMe(message.profile);
        // A battle's closing scene leads here with the next mission in the link. Go straight to its briefing.
        const follows = location.hash.slice(1);
        if (!follows) return;
        history.replaceState(null, "", "/story");
        if (!isOpen(follows, message.profile.found)) return;
        setPicked(follows);
        setStage("brief");
      },
      onOpen: () => send({ t: "profile" }),
    });
    return () => {
      unsubscribe();
      // Coming back from a battle, wait for fresh progress instead of showing the old map.
      setMe(null);
      setStage("map");
      setPicked(null);
      setStarting(false);
    };
  }, [router]);

  // Until there's progress to show, and for a guest, the page is laid out as the map will be, so nothing moves.
  if (!me) {
    return (
      <StoryFrame>
        <section className="job">
          <p role="status">Dialing Port Gambit…</p>
        </section>
      </StoryFrame>
    );
  }
  // Progress through the missions is kept on an account.
  if (!me.member) {
    return (
      <StoryFrame map>
        <SignInWall title="Sign in to save the planet">Aliens are taking Earth one chess game at a time. Sign in to fight them off, and keep your progress.</SignInWall>
      </StoryFrame>
    );
  }

  const { found } = me;
  const isDone = ({ id }: Mission) => Boolean(found[`story:${id}`]);
  const next = MISSIONS.find((mission) => !isDone(mission));
  const mission = MISSIONS.find(({ id }) => id === picked) ?? next ?? MISSIONS.at(-1)!;

  function begin() {
    if (mission.puzzle) return setStage("puzzle");
    setStarting(true);
    send({ t: "story", mission: mission.id });
  }
  /** Closes a puzzle, and opens the next mission if there's one waiting. */
  function moveOn() {
    const following = followUp(mission, found);
    setPicked(following?.id ?? null);
    setStage(following ? "brief" : "map");
  }

  if (stage === "brief") return <main className="story"><h1 className="sr-only">{mission.title}</h1><Cutscene key={`brief:${mission.id}`} place={mission.place} lines={mission.brief} me={me} onDone={() => setStage("orders")} /></main>;
  if (stage === "after") return <main className="story"><h1 className="sr-only">{mission.title}</h1><Cutscene key="after" place={mission.place} lines={mission.after} me={me} onDone={moveOn} /></main>;
  if (stage === "orders") {
    const { battle, puzzle } = mission;
    return (
      <main className="story">
        <section className="orders">
          <PixelBot {...castLook(battle ? battle.boss : mission.brief[0].who, me)} mood="dance" />
          <h1>{mission.title}</h1>
          <p className="goal">{mission.goal.text}</p>
          <p>
            {battle
              ? `Against ${CAST[battle.boss].name}, about ${battle.rating}. You’re ${battle.you === "white" ? "White" : "Black"}, ${battle.timeControl}.`
              : `${puzzle!.moves} moves, and the enemy is frozen.`}
          </p>
          <div className="controls">
            <button className="button primary" autoFocus disabled={starting} onClick={begin}>{starting ? "Starting…" : "Start"}</button>
            <button className="button" disabled={starting} onClick={() => setStage("map")}>Map</button>
          </div>
        </section>
      </main>
    );
  }
  if (stage === "puzzle") {
    return (
      <main className="story">
        <h1 className="sr-only">{mission.title}</h1>
        <StasisPuzzle
          mission={mission}
          onSolved={(moves) => {
            send({ t: "solve", mission: mission.id, moves });
            playSound("victory");
            setPicked(mission.id);
            setStage("after");
          }}
        />
        <button className="skip" onClick={() => setStage("map")}>Back to the map</button>
      </main>
    );
  }

  const caller = mission.brief[0].who;
  const part = partOf(mission);
  const missions = MISSIONS.filter((one) => partOf(one) === part);
  const rewards = [...GOOS, ...HATS, ...DANCES].filter(({ badge }) => badge === `story:${mission.id}`).map(({ name }) => name);
  return (
    <main className="story">
      <h1 className="sr-only">Story mode: {PARTS[part]}</h1>
      <div className="parts">
        {PARTS.map((name, i) => {
          const inPart = MISSIONS.filter((one) => partOf(one) === i);
          const open = isOpen(inPart[0].id, found);
          return (
            <button
              key={name}
              className="button"
              aria-pressed={i === part}
              disabled={!open}
              onClick={() => setPicked((inPart.find((one) => !isDone(one)) ?? inPart.at(-1)!).id)}
            >
              {open ? name : `${name}. Finish part one first`}
            </button>
          );
        })}
      </div>
      <div className="city">
        <StoryMap part={part} done={missions.filter(isDone).length} />
        {missions.map((one, i) => {
          const open = isOpen(one.id, found);
          const state = isDone(one) ? "done" : open ? "next" : "locked";
          return (
            <button
              key={one.id}
              className={`marker ${state}`}
              style={{ left: `${one.at[0]}%`, top: `${6 + one.at[1] * 0.9}%` }}
              aria-pressed={one.id === mission.id}
              aria-label={`Mission ${i + 1}: ${open ? one.title : "locked"}`}
              disabled={!open}
              onClick={() => {
                setPicked(one.id);
                playSound("emote");
              }}
            >
              {open && i + 1}
            </button>
          );
        })}
      </div>
      <section className="job">
        <div className="caller">
          <PixelBot {...castLook(caller, me)} mood={isDone(mission) ? "float" : "dance"} />
          <div>
            <p>Act {mission.act + 1}. {ACTS[mission.act]}</p>
            <h2>{mission.title}</h2>
          </div>
        </div>
        {rewards.length > 0 && <p>{isDone(mission) ? "Unlocked" : "Unlocks"} {rewards.join(" and ")}</p>}
        <button
          className="button primary"
          onClick={() => {
            playSound("ring");
            setPicked(mission.id);
            setStage("brief");
          }}
        >
          <i style={{ backgroundImage: `url("${iconImage("Call", "#1a1400", false)}")` }} />
          {isDone(mission) ? "Replay" : "Answer the call"}
        </button>
        {!next && <p>You’ve finished the whole story. Nice work.</p>}
        <Link href="/profile">See what you’ve unlocked</Link>
      </section>
    </main>
  );
}

/** The map screen's frame: its part buttons held in place unseen, the first part's map (seen only if `map`), and what's given beside it. */
function StoryFrame({ map = false, children }: { map?: boolean; children: React.ReactNode }) {
  return (
    <main className="story">
      <h1 className="sr-only">Story mode</h1>
      <div className="parts placeholder" aria-hidden>
        {PARTS.map((name) => <span key={name} className="button">{name}</span>)}
      </div>
      <div className={map ? "city" : "city placeholder"}>
        <StoryMap part={0} done={0} />
      </div>
      {children}
    </main>
  );
}

function StoryMap({ part, done }: { part: number; done: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current!.getContext("2d")!;
    let tick = 0;
    const draw = () => (part ? drawSpace(ctx, tick++) : drawMap(ctx, tick++, done));
    draw();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(draw, 120);
    return () => clearInterval(timer);
  }, [part, done]);
  return <canvas ref={canvas} width={MAP.width} height={MAP.height} aria-hidden />;
}
