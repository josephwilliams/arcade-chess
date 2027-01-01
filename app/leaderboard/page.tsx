import type { Metadata } from "next";
import { Leaderboard } from "@/components/Leaderboard";

export const metadata: Metadata = {
  title: "Leaderboard",
  description: "The top 100 players at 1+1, 3+0 and 3+2, ranked by Elo from games against people.",
  alternates: { canonical: "/leaderboard" },
};

export default function LeaderboardPage() {
  return <Leaderboard />;
}
