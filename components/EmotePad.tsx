import { useEffect, useRef, useState } from "react";
import { EMOTES, tauntSent, tauntWait, THROWABLES, type EmoteId, type ThrowId } from "@/shared/emotes";
import type { Color } from "@/shared/protocol";

interface Props {
  /** Who can be hit: your opponent, or either player if you're watching. */
  targets: { color: Color; name: string }[];
  muted: boolean;
  onMute: (muted: boolean) => void;
  onEmote: (id: EmoteId) => void;
  onThrow: (item: ThrowId, at: Color) => void;
}

/** Rests a touch longer than the server asks, so nothing you press is lost on the way. */
const SLACK_MS = 250;

export function EmotePad({ targets, muted, onMute, onEmote, onThrow }: Props) {
  const [open, setOpen] = useState(false);
  /** Resting after a taunt; "long" once the burst is used up. */
  const [resting, setResting] = useState<false | "short" | "long">(false);
  const sent = useRef<number[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  // A press anywhere else, or Escape, puts the pad away.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  /** `now` is the click's own time: taunts are timed against each other, so any steady clock will do. */
  function fire(now: number, action: () => void) {
    if (resting || tauntWait(sent.current, now) > 0) return;
    action();
    sent.current = tauntSent(sent.current, now);
    const wait = tauntWait(sent.current, now) + SLACK_MS;
    setResting(wait > 1000 ? "long" : "short");
    timer.current = setTimeout(() => setResting(false), wait);
  }

  return (
    <div className="emotes" ref={root}>
      <button className="button" aria-expanded={open} onClick={() => setOpen(!open)}>Taunt</button>
      {open && (
        <div className={`emote-pad ${resting ? "resting" : ""}`}>
          <div className="emote-grid">
            {(Object.keys(EMOTES) as EmoteId[]).map((id) => (
              <button key={id} title={EMOTES[id].text} aria-label={EMOTES[id].text} onClick={(event) => fire(event.timeStamp, () => onEmote(id))}>
                <span className="emoji">{EMOTES[id].emoji}</span>
              </button>
            ))}
          </div>
          {targets.map(({ color, name }) => (
            <div key={color}>
              <p>Throw at {name}</p>
              <div className="emote-grid">
                {(Object.keys(THROWABLES) as ThrowId[]).map((item) => (
                  <button key={item} aria-label={`Throw a ${item} at ${name}`} onClick={(event) => fire(event.timeStamp, () => onThrow(item, color))}>
                    <span className="emoji">{THROWABLES[item]}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          {resting === "long" && <p role="status">Cooling down. Taunt again in a few seconds.</p>}
          <label>
            <input type="checkbox" checked={muted} onChange={(event) => onMute(event.target.checked)} /> Hide everyone else’s
          </label>
        </div>
      )}
    </div>
  );
}
