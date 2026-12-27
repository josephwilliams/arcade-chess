import { badgeImage } from "@/lib/badge";

export function Badge({ id, group, big }: { id: string; group: string; big: boolean }) {
  return <span className="badge" aria-hidden style={{ backgroundImage: `url("${badgeImage(id, group, big)}")` }} />;
}
