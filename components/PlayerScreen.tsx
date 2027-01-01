"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { send, subscribe } from "@/lib/socket";
import type { EndReason, HistoryGame, PublicProfile, TimeControlId } from "@/shared/protocol";
import { SignInWall, useAccount } from "./Account";
import { Badge } from "./Badge";
import { Octopus } from "./Octopus";
import { PixelBot } from "./PixelBot";
import { RankCard } from "./RankEmblem";

interface Props {
  name: string;
  feats: { id: string; name: string; how: string; group: string; big: boolean }[];
}

const HOW: Record<EndReason, string> = {
  checkmate: "checkmate",
  timeout: "on time",
  resign: "resignation",
  stalemate: "stalemate",
  threefold: "repetition",
  fifty: "the fifty-move rule",
  material: "too little to mate",
  mission: "the mission",
  aborted: "abort",
};

const RESULT = { won: "Won", lost: "Lost", draw: "Drew" } as const;

const when = (at: number) => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** A member's page, for other signed-in players: their goo, ranks, badges and every game they've finished. */
export function PlayerScreen({ name, feats }: Props) {
  const account = useAccount();
  const [state, setState] = useState<"loading" | "sign-in" | "missing" | "ready">("loading");
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [games, setGames] = useState<HistoryGame[]>([]);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const signedIn = Boolean(account?.pass);

  useEffect(
    () =>
      subscribe({
        onMessage: (message) => {
          if (message.t !== "player" || message.name !== name) return;
          if (message.signIn) return setState("sign-in");
          if (!message.profile) return setState("missing");
          setProfile(message.profile);
          // The first page replaces whatever was there; older pages join the end.
          setGames((current) => (message.before === null ? message.games : [...current, ...message.games]));
          setMore(message.more);
          setLoadingMore(false);
          setState("ready");
        },
        onOpen: () => send({ t: "player", name }),
      }),
    // Asked again when someone signs in or out, since the answer depends on it.
    [name, signedIn],
  );

  const older = () => {
    const last = games.at(-1);
    if (!last) return;
    setLoadingMore(true);
    send({ t: "player", name, before: last.endedAt });
  };

  if (state === "sign-in") {
    return (
      <main className="profile">
        <SignInWall title={`Sign in to see ${name}’s page`}>Players’ pages, with their ranks, badges and games, are for signed-in players.</SignInWall>
      </main>
    );
  }
  if (state === "missing" || state === "loading") {
    return (
      <main className="profile">
        <div className="empty">
          <Octopus />
          <p role="status">{state === "loading" ? "Loading…" : `Nobody here goes by ${name}.`}</p>
          {state === "missing" && <Link className="button primary" href="/leaderboard">See the leaderboard</Link>}
        </div>
      </main>
    );
  }

  const found = profile!.found;
  const badges = feats.filter(({ id }) => found[id]);
  const openings = Object.keys(found).filter((id) => id.startsWith("opening:")).length;
  const ranked = Object.keys(profile!.ranked) as TimeControlId[];

  return (
    <main className="profile player-page">
      <section className="me">
        <PixelBot {...profile!} mood="dance" />
        <div>
          <h1>{profile!.name}</h1>
          <p>
            {profile!.wins} {profile!.wins === 1 ? "win" : "wins"} in {profile!.games} {profile!.games === 1 ? "rated game" : "rated games"}.
            {profile!.bestStreak > 1 && ` Best streak: ${profile!.bestStreak} wins.`}
          </p>
        </div>
      </section>

      <section>
        <h2>Ranks</h2>
        <div className="rank-cards">
          {ranked.map((id) => (
            <RankCard key={id} rating={profile!.ranked[id]!.rating} place={profile!.ranked[id]!.place} label={`Ranked ${id}`} />
          ))}
          <RankCard rating={profile!.rating} label="Friends and bots" />
        </div>
      </section>

      <section>
        <h2>Badges</h2>
        {badges.length || openings ? (
          <>
            <ul className="badges">
              {badges.map((feat) => (
                <li key={feat.id}>
                  <Badge {...feat} />
                  <span>
                    <strong>{feat.name}</strong> {found[feat.id]! > 1 && `x${found[feat.id]}`}
                    <small>{feat.how}</small>
                  </span>
                </li>
              ))}
            </ul>
            {openings > 0 && <p>And {openings} {openings === 1 ? "opening" : "openings"} played.</p>}
          </>
        ) : (
          <p>No badges yet.</p>
        )}
      </section>

      <section>
        <h2>Games</h2>
        {games.length ? (
          <ol className="history">
            {games.map((game) => (
              <li key={game.id} className={game.result}>
                <b>{RESULT[game.result]}</b>
                <span>
                  vs{" "}
                  {game.opponentPage ? <Link href={`/player/${encodeURIComponent(game.opponent.name)}`}>{game.opponent.name}</Link> : game.opponent.name}
                  <small>
                    By {HOW[game.reason]} · {Math.ceil(game.moves / 2)} {Math.ceil(game.moves / 2) === 1 ? "move" : "moves"} · {game.timeControl}
                    {game.chess960 && " · Chess960"} · {when(game.endedAt)}
                  </small>
                </span>
                <Link className="button" href={`/game/${encodeURIComponent(game.id)}`}>Replay</Link>
              </li>
            ))}
          </ol>
        ) : (
          <p>No finished games yet.</p>
        )}
        {more && (
          <button className="button" onClick={older} disabled={loadingMore}>
            {loadingMore ? "Loading…" : "Older games"}
          </button>
        )}
      </section>
    </main>
  );
}
