import { notFound } from "next/navigation";
import { EffectsPreview } from "@/components/EffectsPreview";

/** Development only: trigger every effect by hand. */
export default function EffectsPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <EffectsPreview />;
}
