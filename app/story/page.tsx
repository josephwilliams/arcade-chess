import type { Metadata } from "next";
import { StoryScreen } from "@/components/StoryScreen";

export const metadata: Metadata = {
  title: "Story mode",
  description: "Aliens can take any planet they beat at chess. Twenty-six missions of boss fights and pawn puzzles say they can't have this one.",
  alternates: { canonical: "/story" },
};

export default function StoryPage() {
  return <StoryScreen />;
}
