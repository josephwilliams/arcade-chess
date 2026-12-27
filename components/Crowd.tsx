import { EMOTES, type EmoteId } from "@/shared/emotes";
import type { Spectator } from "@/shared/protocol";
import { PixelBot } from "./PixelBot";

export interface Shout {
  key: number;
  from: number;
  id: EmoteId;
}

/** Everyone watching, with whatever they're shouting floating up from them. */
export function Crowd({ crowd, shouts }: { crowd: Spectator[]; shouts: Shout[] }) {
  if (!crowd.length) return null;
  return (
    <section className="crowd" aria-label={`${crowd.length} watching`}>
      {crowd.map(({ id, ...look }) => {
        const mine = shouts.filter(({ from }) => from === id);
        return (
          <div key={id}>
            <PixelBot {...look} mood={mine.length ? EMOTES[mine.at(-1)!.id].mood : "float"} />
            {mine.map(({ key, id }) => (
              <span key={key} className="shout">
                <span className="emoji">{EMOTES[id].emoji}</span>
              </span>
            ))}
          </div>
        );
      })}
    </section>
  );
}
