import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Arcade Chess keeps about you, why, who else handles it, and how to delete it.",
  alternates: { canonical: "/privacy" },
};

const CONTACT = "https://x.com/engravr2";

export default function Privacy() {
  return (
    <main className="credits legal">
      <h1>Privacy</h1>
      <p>Last updated 1 January 2027. Arcade Chess is run by its maker, who you can reach at <a href={CONTACT}>@engravr2 on X</a>.</p>

      <h2>The short version</h2>
      <p>
        We keep what the game needs: your username, your games, your rating and your badges. We don’t sell it, we don’t
        show ads, and we don’t send marketing email. You can delete your account, and its game data with it, whenever
        you like.
      </p>

      <h2>If you play as a guest</h2>
      <p>
        Your browser makes up a random token and keeps it. The game server keeps a scrambled (hashed) form of it, with a
        generated name, your goo and your rating against the bots. Clearing your browser’s storage starts you afresh.
      </p>

      <h2>If you have an account</h2>
      <p>
        Accounts are run by <a href="https://clerk.com/legal/privacy">Clerk</a>, which keeps your email address or
        username, your password (which we never see), and your Google details if you sign in with Google. The game
        server keeps your username, rating, games, badges, goo, hat and board colours, under a hash of your account id.
      </p>
      <p>
        Your username, goo, ranks, badges and finished games are shown to other signed-in players on your player page
        and in the leaderboard. The moves of finished games can be replayed by anyone with the game’s link.
      </p>

      <h2>Analytics and error reports</h2>
      <p>
        We count visits with <a href="https://policies.google.com/privacy">Google Analytics</a>. In the EU, the EEA, the
        UK and Switzerland it only runs if you say yes, and you can say no. When something breaks, a report goes to{" "}
        <a href="https://sentry.io/privacy/">Sentry</a>: what went wrong, the steps that led to it, your browser, and
        your account id and username if you’re signed in. Our host, <a href="https://vercel.com/legal/privacy-policy">Vercel</a>,
        keeps ordinary server logs, including IP addresses, for a short time.
      </p>

      <h2>Cookies and storage</h2>
      <p>
        Clerk’s cookies keep you signed in. One cookie of ours says whether analytics has to ask first where you are.
        Your browser also keeps your guest token, your sound and music settings, your board colours, and your analytics
        answer. Google Analytics sets its own cookies once it runs.
      </p>

      <h2>Deleting your data</h2>
      <p>
        Delete your account from your <Link href="/profile">profile</Link>. Your ranks, badges, goo and settings go with
        it, you disappear from the leaderboard and other players’ histories show your games against a deleted player.
        Anything else, ask us on X.
      </p>

      <h2>Children</h2>
      <p>Arcade Chess isn’t meant for children under 13, and we don’t knowingly keep data about them. If one has an account, tell us and we’ll delete it.</p>

      <h2>Changes</h2>
      <p>If this changes, the date at the top will too. See also the <Link href="/terms">terms</Link>.</p>
    </main>
  );
}
