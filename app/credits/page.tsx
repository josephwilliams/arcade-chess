import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Credits and source code",
  description: "The open source work Arcade Chess is built on, and the source code of the version running here.",
  alternates: { canonical: "/credits" },
};

const CREDITS = [
  ["chessground and chessops", "Lichess and Niklas Fiekas", "GPL-3.0-or-later", "https://github.com/lichess-org/chessground"],
  ["Pieces", "therealqtpi, from Lichess", "AGPL-3.0-or-later", "https://github.com/lichess-org/lila/tree/master/public/piece/pixel"],
  ["Opening names", "Lichess", "CC0-1.0", "https://github.com/lichess-org/chess-openings"],
  ["Stockfish 19", "The Stockfish developers", "GPL-3.0", "https://stockfishchess.org"],
  ["Stockfish.js 19, for bot games in your browser", "Nathan Rugg and the Stockfish developers", "GPL-3.0", "https://github.com/nmrugg/stockfish.js"],
  ["Jersey 10", "Sarah Cadigan-Fried", "OFL-1.1", "https://fonts.google.com/specimen/Jersey+10"],
  ["Dela Gothic One", "artakana", "OFL-1.1", "https://fonts.google.com/specimen/Dela+Gothic+One"],
  ["Music", "HoliznaCC0", "CC0-1.0", "https://opengameart.org/content/happy-lo-fi-lofi-collection"],
];

export default function Credits() {
  // The archive is made from the same files as this build, so it always matches what's running.
  const source = process.env.NEXT_PUBLIC_SOURCE_URL ?? "/source.tar.gz";
  return (
    <main className="credits">
      <h1>Credits</h1>
      <p>
        Arcade Chess is free software under the AGPL-3.0-or-later.{" "}
        <a href={source}>Get the source code.</a> It isn’t affiliated with Lichess.
      </p>
      <p>
        <a href="/privacy">Privacy</a> and <a href="/terms">terms</a>.
      </p>
      <ul>
        {CREDITS.map(([name, author, licence, url]) => (
          <li key={name}>
            <a href={url}>{name}</a> by {author}, {licence}
          </li>
        ))}
      </ul>
    </main>
  );
}
