import { useEffect, useRef, useState } from "react";
import { EMOTES, THROWABLES, type EmoteId, type ThrowId } from "@/shared/emotes";
import type { Color } from "@/shared/protocol";

interface Props {
  /** Who can be hit: your opponent, or either player if you're watching. */
  targets: { color: Color; name: string }[];
  muted: boolean;
  onMute: (muted: boolean) => void;
  onEmote: (id: EmoteId) => void;
  onThrow: (item: ThrowId, at: Color) => void;
}

const GAP_MS = 600; // a touch longer than the server allows, so nothing you press is lost

export function EmotePad({ targets, muted, onMute, onEmote, onThrow }: Props) {
  const [open, setOpen] = useState(false);
  const [resting, setResting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function fire(action: () => void) {
    if (resting) return;
    action();
    setResting(true);
    timer.current = setTimeout(() => setResting(false), GAP_MS);
  }

  return (
    <div className="emotes">
      <button className="button" aria-expanded={open} onClick={() => setOpen(!open)}>Taunt</button>
      {open && (
        <div className={`emote-pad ${resting ? "resting" : ""}`}>
          <div className="emote-grid">
            {(Object.keys(EMOTES) as EmoteId[]).map((id) => (
              <button key={id} title={EMOTES[id].text} aria-label={EMOTES[id].text} onClick={() => fire(() => onEmote(id))}>
                <span className="emoji">{EMOTES[id].emoji}</span>
              </button>
            ))}
          </div>
          {targets.map(({ color, name }) => (
            <div key={color}>
              <p>Throw at {name}</p>
              <div className="emote-grid">
                {(Object.keys(THROWABLES) as ThrowId[]).map((item) => (
                  <button key={item} aria-label={`Throw a ${item} at ${name}`} onClick={() => fire(() => onThrow(item, color))}>
                    <span className="emoji">{THROWABLES[item]}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          <label>
            <input type="checkbox" checked={muted} onChange={(event) => onMute(event.target.checked)} /> Hide everyone else’s
          </label>
        </div>
      )}
    </div>
  );
}
