import type { Metadata } from "next";
import { ReplayScreen } from "@/components/ReplayScreen";

export const metadata: Metadata = {
  title: "Killcam",
  description: "Watch the final blow of a game of Arcade Chess, in slow motion.",
  robots: { index: false },
};

export default function ReplayPage() {
  return <ReplayScreen />;
}
