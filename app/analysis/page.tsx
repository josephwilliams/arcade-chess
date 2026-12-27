import type { Metadata } from "next";
import { AnalysisScreen } from "@/components/AnalysisScreen";

export const metadata: Metadata = {
  title: "Analysis",
  description: "Go through a finished game of Arcade Chess with Stockfish, right in your browser.",
  robots: { index: false },
};

export default function AnalysisPage() {
  return <AnalysisScreen />;
}
