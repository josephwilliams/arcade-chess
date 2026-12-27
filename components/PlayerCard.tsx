import type { Role } from "chessops/types";
import { comboWord } from "@/lib/phrases";
import { streakColor, type Mood } from "@/lib/pixelbot";
import type { Color, PlayerInfo, RatingChange } from "@/shared/protocol";
import { THROWABLES, type ThrowId } from "@/shared/emotes";
import type { Material } from "@/shared/pieces";
import { Clock } from "./Clock";
import { PixelBot } from "./PixelBot";
import { PixelEmoji } from "./PixelEmoji";

export interface Bubble {
  key: number;
  text: string;
  emoji?: string;
  mood?: Mood;
}

export interface Splat {
  key: number;
  item: ThrowId;
}

const LETTERS: Record<Role, string> = { pawn: "P", knight: "N", bishop: "B", rook: "R", queen: "Q", king: "K" };

interface Props {
  color: Color;
  /** Plays from the bottom of the board. */
  first: boolean;
  isYou: boolean;
  player: PlayerInfo | null;
  mood: Mood;
  clockMs: number;
  running: boolean;
  material: Material;
  /** Blunders in a row, until the other side replies. 0 for none. */
  blunders: number;
  /** It's this player's move, and one or two moves punish the blunder. */
  hunting: boolean;
  /** Their latest badge, shown briefly. */
  latest: { key: number; name: string } | null;
  rating: RatingChange | null;
  /** Games won against each other, once there's more than one to count. */
  score: number | null;
  bubble: Bubble | null;
  splats: Splat[];
  /** Captures in a row, shown here when there's no room for the counter beside the board. */
  combo?: number;
}

export function PlayerCard({ color, first, isYou, player, mood, clockMs, running, material: { taken, lead }, blunders, hunting, latest, rating, score, bubble, splats, combo = 0 }: Props) {
  const streak = rating?.streak ?? player?.streak ?? 0;
  const fire = streakColor(streak);
  return (
    <section className={`player ${color} ${isYou ? "you" : "opponent"}`}>
      <div className="avatar">
        {player ? <PixelBot {...player} streak={streak} mood={bubble?.mood ?? mood} /> : <div className="pixelbot" />}
        {fire && (
          <span className="streak tip" tabIndex={0} style={{ color: fire[0] }} data-tip={`${streak} wins in a row`} aria-label={`${streak} wins in a row`}>
            x{streak}
          </span>
        )}
        {splats.map(({ key, item }) => (
          <span key={key} className="splat">
            <PixelEmoji>{THROWABLES[item]}</PixelEmoji>
          </span>
        ))}
      </div>
      <div className="who">
        <strong>{player?.name ?? "Waiting…"}</strong>
        <span>
          <b>{first ? "1P" : "2P"}</b> {isYou && "You "}
          {rating?.rating ?? player?.rating}
          {rating && rating.change !== 0 && (
            <b className={rating.change > 0 ? "up" : "down"}> {rating.change > 0 ? `+${rating.change}` : rating.change}</b>
          )}
          {score !== null && <b> Won {score}</b>}
        </span>
        {blunders ? (
          <em className="blunder">{blunders > 1 ? `BLUNDER x${blunders}!` : "BLUNDER!"}</em>
        ) : hunting ? (
          <em className="blunder hunt">FIND THE KILL!</em>
        ) : (
          latest && <em key={latest.key}>{latest.name}</em>
        )}
      </div>
      {bubble && (
        <p key={bubble.key} className="bubble">
          {bubble.emoji && <span className="emoji">{bubble.emoji}</span>}
          <span>{bubble.text}</span>
        </p>
      )}
      <div className="taken" role="img" aria-label={taken.length ? `Took ${taken.join(", ")}${lead ? `. Ahead by ${lead}` : ""}` : "Nothing taken yet"}>
        {taken.map((role, i) => (
          <i
            key={i}
            className={role === taken[i - 1] ? "same" : ""}
            style={{ backgroundImage: `url("/piece/${color === "white" ? "b" : "w"}${LETTERS[role]}.svg")` }}
          />
        ))}
        {lead > 0 && <b>+{lead}</b>}
      </div>
      {combo >= 2 && (
        <b key={combo} className="combo" data-level={Math.min(combo, 5)}>
          x{combo} <small>{comboWord(combo)}</small>
        </b>
      )}
      <Clock ms={clockMs} running={running} warn={isYou} />
    </section>
  );
}
