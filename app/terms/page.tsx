import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms",
  description: "The rules for playing Arcade Chess.",
  alternates: { canonical: "/terms" },
};

const CONTACT = "https://x.com/engravr2";

export default function Terms() {
  return (
    <main className="credits legal">
      <h1>Terms</h1>
      <p>Last updated 1 January 2027. By playing Arcade Chess you agree to these terms. Questions go to <a href={CONTACT}>@engravr2 on X</a>.</p>

      <h2>Playing fair</h2>
      <p>
        No engines, no help from anyone else, and no other cheating in games against people. Don’t pick a username
        that’s hateful, sexual or pretends to be someone else, and don’t use emotes or anything else to harass other
        players. Don’t try to break, overload or get into the site or the game server.
      </p>

      <h2>Your account</h2>
      <p>
        Keep your sign-in to yourself: what’s done with your account is on you. We may reset ratings, remove badges,
        rename, or close accounts that break these terms, and take down usernames we think aren’t allowed.
      </p>

      <h2>What’s yours and what’s ours</h2>
      <p>
        The game’s code is free software, under the licences on the <Link href="/credits">credits page</Link>. Your
        games are yours, but by playing you let us store them, show them on your player page, and let people replay
        them.
      </p>

      <h2>No guarantees</h2>
      <p>
        Arcade Chess is free and provided as it is. Games can be interrupted, ratings can be recalculated, and the site
        can change or go away. To the extent the law allows, we aren’t liable for any loss that comes from using it.
      </p>

      <h2>Law</h2>
      <p>These terms are governed by the laws of the United States. If part of them can’t be enforced, the rest still stands.</p>

      <h2>Changes</h2>
      <p>If these change, the date at the top will too, and playing after that means you accept them. See also the <Link href="/privacy">privacy policy</Link>.</p>
    </main>
  );
}
