import type { Metadata } from "next";
import { Suspense } from "react";
import { PlayerScreen } from "@/components/PlayerScreen";
import { FEATS } from "@/server/feats";

/** Only signed-in players see these, so there's nothing here for search engines. */
export const metadata: Metadata = { title: "Player", robots: { index: false } };

export default function PlayerPage({ params }: PageProps<"/player/[name]">) {
  // Only plain data crosses to the browser; the tests for each feat stay here.
  const feats = FEATS.map(({ id, name, how, group, big }) => ({ id, name, how, group, big }));
  return <Suspense>{params.then(({ name }) => <PlayerScreen key={name} name={decodeURIComponent(name)} feats={feats} />)}</Suspense>;
}
