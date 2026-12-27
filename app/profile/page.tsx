import type { Metadata } from "next";
import { ProfileScreen } from "@/components/ProfileScreen";
import { FEATS } from "@/server/feats";
import { openingNames } from "@/server/openings";

export const metadata: Metadata = {
  title: "Your bot and badges",
  description: "Change your goo, see your rating, and hunt for badges: feats like the smothered mate, and every named chess opening.",
  alternates: { canonical: "/profile" },
};

export default function ProfilePage() {
  const families = new Map<string, number>();
  for (const name of openingNames()) {
    const family = name.split(":")[0];
    families.set(family, (families.get(family) ?? 0) + 1);
  }
  // Only plain data crosses to the browser; the tests for each feat stay here.
  const feats = FEATS.map(({ id, name, how, group, big }) => ({ id, name, how, group, big }));
  return <ProfileScreen feats={feats} openings={[...families].map(([name, lines]) => ({ name, lines }))} />;
}
