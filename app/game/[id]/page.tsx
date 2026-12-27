import type { Metadata } from "next";
import { Suspense } from "react";
import { GameScreen } from "@/components/GameScreen";

/** What a friend sees when you send them the invite link. */
export const metadata: Metadata = {
  title: "You’ve been challenged",
  description: "Open the link to take your seat. Blunder and you get shorted.",
  robots: { index: false },
};

export default function GamePage({ params }: PageProps<"/game/[id]">) {
  return <Suspense>{params.then(({ id }) => <GameScreen key={id} id={id} />)}</Suspense>;
}
