import type { ReactNode } from "react";
import { iconImage } from "@/lib/badge";

/** A pixel icon, a title and one short line. */
export function Blurb({ icon, color, title, children }: { icon: string; color: string; title: string; children: ReactNode }) {
  return (
    <section className="blurb">
      <i style={{ backgroundImage: `url("${iconImage(icon, color)}")` }} />
      <h2>{title}</h2>
      <p>{children}</p>
    </section>
  );
}
