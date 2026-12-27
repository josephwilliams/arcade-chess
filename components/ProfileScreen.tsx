"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { onSettingChange, pinnedSong, pinSong, playFromHere, stopMusic } from "@/lib/sound";
import { TRACKS } from "@/lib/tracks";
import { send, subscribe } from "@/lib/socket";
import type { Profile, TimeControlId } from "@/shared/protocol";
import { isUnlocked, WARDROBE, type Item, type Slot } from "@/shared/wardrobe";
import { Badge } from "./Badge";
import { PixelBot } from "./PixelBot";
import { ProfaneButton } from "./ProfaneButton";

interface Props {
  feats: { id: string; name: string; how: string; group: string; big: boolean }[];
  openings: { name: string; lines: number }[];
}

export function ProfileScreen({ feats, openings }: Props) {
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(
    () =>
      subscribe({
        onMessage: (message) => {
          if (message.t === "profile") setProfile(message.profile);
        },
        onOpen: () => send({ t: "profile" }),
      }),
    [],
  );

  const found = profile?.found ?? {};
  /** How many lines of each opening you've played. */
  const played = new Map<string, number>();
  for (const id of Object.keys(found)) {
    if (!id.startsWith("opening:")) continue;
    const family = id.slice("opening:".length).split(":")[0];
    played.set(family, (played.get(family) ?? 0) + 1);
  }
  const earned = feats.filter(({ id }) => found[id]).length + played.size;
  const groups = [...new Set(feats.map(({ group }) => group))];

  return (
    <main className="profile">
      <section className="me">
        {profile ? <PixelBot {...profile} mood="dance" /> : <div className="pixelbot" />}
        <div>
          <h1>{profile?.name ?? "Your goo and badges"}</h1>
          {profile && (
            <p>
              {(Object.keys(profile.ranked) as TimeControlId[]).map((id) => `Ranked ${id}: ${profile.ranked[id]!.rating}. `)}
              Friends and bots: {profile.rating}. {profile.wins} {profile.wins === 1 ? "win" : "wins"} in {profile.games}{" "}
              {profile.games === 1 ? "rated game" : "rated games"}.
              {profile.bestStreak > 1 && ` Best streak: ${profile.bestStreak} wins.`}
            </p>
          )}
          <div className="controls">
            <button className="button primary" onClick={() => send({ t: "reroll", what: "bot" })}>New colour</button>
            <button className="button" onClick={() => send({ t: "reroll", what: "name" })}>New name</button>
          </div>
        </div>
      </section>
      {profile && (["goo", "piece", "hat", "dance"] as const).map((slot) => <Wardrobe key={slot} slot={slot} profile={profile} />)}
      <MusicPicker />
      <section>
        <h2>Language</h2>
        <p>Profane mode makes the call-outs and bots swear. Only you see it.</p>
        <div className="controls">
          <ProfaneButton />
        </div>
      </section>
      <p>
        {earned} of {feats.length + openings.length} badges. There’s no login, so this browser is your key to them. Clear its data and you start again.
      </p>
      {groups.map((group) => (
        <section key={group}>
          <h2>{group}</h2>
          <ul className="badges">
            {feats.filter((feat) => feat.group === group).map((feat) => (
              <li key={feat.id} className={found[feat.id] ? "" : "locked"}>
                <Badge {...feat} />
                <span>
                  <strong>{feat.name}</strong> {found[feat.id] > 1 && `x${found[feat.id]}`}
                  <small>{feat.how}</small>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section>
        <h2>Openings</h2>
        <ul className="badges">
          {openings.map(({ name, lines }) => (
            <li key={name} className={played.has(name) ? "" : "locked"}>
              <Badge id={`opening:${name}`} group="Openings" big={false} />
              <span>
                <strong>{name}</strong>
                <small>{played.get(name) ?? 0} of {lines} {lines === 1 ? "line" : "lines"}</small>
              </span>
            </li>
          ))}
        </ul>
      </section>
      <footer>
        <Link href="/credits">Credits and source code</Link>
      </footer>
    </main>
  );
}

function Wardrobe({ slot, profile }: { slot: Slot; profile: Profile }) {
  const need = ({ how, badges = 0 }: Item) => how ?? `Find ${badges} badges`;
  const wearing = profile[slot] ?? (slot === "piece" ? "pawn" : null);
  const option = (id: string | null, name: string, locked: string | null) => (
    <button
      key={id ?? "none"}
      aria-pressed={wearing === id}
      disabled={locked !== null}
      onClick={() => send({ t: "wear", slot, id })}
    >
      <PixelBot bot={profile.bot} goo={slot === "goo" ? id : profile.goo} piece={slot === "piece" ? id : profile.piece} hat={slot === "hat" ? id : slot === "dance" ? profile.hat : null} dance={slot === "dance" ? id : null} mood={slot === "dance" && !locked ? "dance" : "float"} />
      <strong>{name}</strong>
      <small>{locked ?? (wearing === id ? "On" : slot === "goo" ? "Be this" : slot === "piece" ? "Hold this" : "Put it on")}</small>
    </button>
  );
  return (
    <section>
      <h2>{{ goo: "Goos", piece: "Inside your goo", hat: "Hats", dance: "Dances" }[slot]}</h2>
      {slot === "goo" && <p>Ratings count in games from Find an opponent. Once you’ve reached one, its goo is yours for good.</p>}
      <div className="wardrobe">
        {(slot === "hat" || slot === "dance") && option(null, slot === "hat" ? "No hat" : "Plain wiggle", null)}
        {WARDROBE[slot].map((item) => option(item.id, item.name, isUnlocked(item, profile.found) ? null : need(item)))}
      </div>
    </section>
  );
}

/** Pick one song for every game, or let them rotate. Picking one plays it. */
function MusicPicker() {
  const pinned = useSyncExternalStore(onSettingChange, pinnedSong, () => null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => stopMusic, []);
  const option = (name: string | null) => (
    <button
      key={name ?? "rotate"}
      className="button"
      aria-pressed={pinned === name}
      onClick={() => {
        pinSong(name);
        if (name) playFromHere();
        else stopMusic();
        setPlaying(name !== null);
      }}
    >
      {name ?? "New song every game"}
    </button>
  );
  return (
    <section>
      <h2>Music</h2>
      <div className="controls">
        {option(null)}
        {TRACKS.map(({ name }) => option(name))}
        {playing && (
          <button
            className="button"
            onClick={() => {
              stopMusic();
              setPlaying(false);
            }}
          >
            Stop
          </button>
        )}
      </div>
    </section>
  );
}
