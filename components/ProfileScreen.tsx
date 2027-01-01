"use client";

import { useClerk, useUser } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { onSettingChange, pinnedSong, pinSong, playFromHere, stopMusic } from "@/lib/sound";
import { TRACKS } from "@/lib/tracks";
import { send, subscribe } from "@/lib/socket";
import type { Profile, TimeControlId } from "@/shared/protocol";
import { LOOK_CHOICES, MEMBERS_ONLY, TINTS, type Choice, type LookKind } from "@/shared/looks";
import { isUnlocked, WARDROBE, type Item, type Slot } from "@/shared/wardrobe";
import { SignInWall, useAccount, UsernameForm } from "./Account";
import { Badge } from "./Badge";
import { PixelBot } from "./PixelBot";
import { ProfaneButton } from "./ProfaneButton";
import { RankCard, RankLadder } from "./RankEmblem";

interface Props {
  feats: { id: string; name: string; how: string; group: string; big: boolean }[];
  openings: { name: string; lines: number }[];
}

export function ProfileScreen({ feats, openings }: Props) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const account = useAccount();
  const { signOut } = useClerk();
  const [renaming, setRenaming] = useState(false);
  const member = profile?.member ?? false;
  /** Signed in, but without an allowed username yet: nothing else until they pick one. */
  const nameless = member && account?.pass && !account.name;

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
          <h1>{member && !nameless ? profile!.name : "Your goo and badges"}</h1>
          {profile && member && !nameless && (
            <p>
              {profile.wins} {profile.wins === 1 ? "win" : "wins"} in {profile.games} {profile.games === 1 ? "rated game" : "rated games"}.
              {profile.bestStreak > 1 && ` Best streak: ${profile.bestStreak} wins.`}
            </p>
          )}
          {member && !nameless && (
            <div className="controls">
              <button className="button primary" onClick={() => send({ t: "reroll", what: "bot" })}>New colour</button>
              {account?.canRename && <button className="button" onClick={() => setRenaming(!renaming)}>Change username</button>}
              <Link className="button" href={`/player/${encodeURIComponent(profile!.name)}`}>Your public page</Link>
              <button className="button" onClick={() => void signOut()}>Sign out</button>
            </div>
          )}
          {member && (nameless || renaming) && <UsernameForm current={nameless ? null : profile!.name} onDone={() => setRenaming(false)} />}
        </div>
      </section>
      {profile && !member && (
        <SignInWall title="Sign in to dress up and level up">
          Guests can play the bots. Sign in to play people, get a rating, keep badges, unlock goos, and pick a hat, a weapon, a dance and
          your board’s colours.
        </SignInWall>
      )}
      {profile && member && !nameless && (
        <section>
          <h2>Ranks</h2>
          <div className="rank-cards">
            {(Object.keys(profile.ranked) as TimeControlId[]).map((id) => (
              <RankCard key={id} rating={profile.ranked[id]!.rating} place={profile.ranked[id]!.place} label={`Ranked ${id}`} />
            ))}
            <RankCard rating={profile.rating} label="Friends and bots" />
          </div>
          <details>
            <summary>Every rank and the rating it takes</summary>
            <RankLadder />
          </details>
        </section>
      )}
      {profile && member && !nameless && (["goo", "piece", "hat", "weapon", "dance"] as const).map((slot) => <Wardrobe key={slot} slot={slot} profile={profile} />)}
      {profile && !nameless && <LooksPicker profile={profile} />}
      <MusicPicker />
      <section>
        <h2>Language</h2>
        <p>Profane mode makes the call-outs and bots swear. Only you see it.</p>
        <div className="controls">
          <ProfaneButton />
        </div>
      </section>
      <p>
        {earned} of {feats.length + openings.length} badges.{!member && " Sign in to start collecting them."}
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
      {member && <DeleteAccount />}
      <footer>
        <Link href="/credits">Credits and source code</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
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
      <PixelBot bot={profile.bot} goo={slot === "goo" ? id : profile.goo} piece={slot === "piece" ? id : profile.piece} hat={slot === "hat" ? id : slot === "dance" ? profile.hat : null} weapon={slot === "weapon" ? id : null} dance={slot === "dance" ? id : null} mood={slot === "dance" && !locked ? "dance" : "float"} />
      <strong>{name}</strong>
      <small>{locked ?? (wearing === id ? "On" : slot === "goo" ? "Be this" : slot === "piece" ? "Hold this" : "Put it on")}</small>
    </button>
  );
  return (
    <section>
      <h2>{{ goo: "Goos", piece: "Inside your goo", hat: "Hats", weapon: "Weapons", dance: "Dances" }[slot]}</h2>
      {slot === "weapon" && <p>For the rarest things anyone does on a board.</p>}
      {slot === "goo" && <p>Ratings count in games from Find an opponent. Once you’ve reached one, its goo is yours for good.</p>}
      <div className="wardrobe">
        {(slot === "hat" || slot === "weapon" || slot === "dance") && option(null, { hat: "No hat", weapon: "Empty-handed", dance: "Plain wiggle" }[slot], null)}
        {WARDROBE[slot].map((item) => option(item.id, item.name, isUnlocked(item, profile.found) ? null : need(item)))}
      </div>
    </section>
  );
}

const LOOK_TITLES: Record<LookKind, string> = { board: "Board", pieces: "Pieces", tint: "Piece colours" };

/** A little of what each choice looks like. */
function LookSample({ kind, choice }: { kind: LookKind; choice: Choice }) {
  if (kind === "board") {
    const { light, dark } = choice as Choice & { light: string; dark: string };
    return <span className="look-sample" style={{ background: `repeating-conic-gradient(${dark} 0 25%, ${light} 0 50%) 0 0 / 50% 50%` }} />;
  }
  if (kind === "pieces") return <span className="look-sample">{(["wN", "bQ"] as const).map((piece) => <img key={piece} src={`/piece/${choice.id === "crisp" ? "crisp/" : ""}${piece}.svg`} alt="" />)}</span>;
  const tinted = "white" in (TINTS.find(({ id }) => id === choice.id) ?? {});
  return (
    <span className="look-sample">
      {(["white", "black"] as const).map((side) => (
        <img key={side} src={`/piece/${side[0]}N.svg`} alt="" style={tinted ? { filter: `url(#tint-${choice.id}-${side})` } : undefined} />
      ))}
    </span>
  );
}

/** How the board and pieces look, everywhere. Crisp pieces are for everyone; colours are for members. */
function LooksPicker({ profile }: { profile: Profile }) {
  return (
    <section>
      <h2>Board and pieces</h2>
      {!profile.member && <p>Anyone can switch to crisp pieces. Sign in to pick board and piece colours.</p>}
      {(Object.keys(LOOK_CHOICES) as LookKind[]).map((kind) => {
        const locked = MEMBERS_ONLY[kind] && !profile.member;
        return (
          <fieldset key={kind} className="looks" disabled={locked}>
            <legend>{LOOK_TITLES[kind]}</legend>
            {LOOK_CHOICES[kind].map((choice) => (
              <button key={choice.id} className="button" aria-pressed={profile.looks[kind] === choice.id} onClick={() => send({ t: "look", kind, id: choice.id })}>
                <LookSample kind={kind} choice={choice} />
                {choice.name}
              </button>
            ))}
          </fieldset>
        );
      })}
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

/** Deletes the account for good. Clerk then tells the website, which erases the ranks, finds and looks too. */
function DeleteAccount() {
  const { user } = useUser();
  const router = useRouter();
  const [stage, setStage] = useState<"idle" | "sure" | "deleting" | "failed">("idle");
  const remove = async () => {
    setStage("deleting");
    try {
      await user!.delete();
      router.push("/");
    } catch {
      setStage("failed");
    }
  };
  return (
    <section className="delete-account">
      <h2>Delete your account</h2>
      {stage === "idle" ? (
        <button className="button" onClick={() => setStage("sure")}>Delete account</button>
      ) : (
        <>
          <p>This deletes your account, ranks, badges, goos and story progress. It can’t be undone. Games you played stay, under “Deleted player”.</p>
          {stage === "failed" && <p role="alert">That didn’t work. Try again, or sign out and back in first.</p>}
          <div className="controls">
            <button className="button danger" disabled={stage === "deleting"} onClick={() => void remove()}>
              {stage === "deleting" ? "Deleting…" : "Delete for good"}
            </button>
            <button className="button" disabled={stage === "deleting"} onClick={() => setStage("idle")}>Keep my account</button>
          </div>
        </>
      )}
    </section>
  );
}
