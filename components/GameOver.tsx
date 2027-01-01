"use client";

import { useEffect, type ReactNode } from "react";
import type { Balance, Color, EndReason, GameResult, PlayerInfo, RatingChange } from "@/shared/protocol";
import { SignInButton } from "./Account";
import { PixelBot } from "./PixelBot";
import { RankProgress } from "./RankEmblem";

/** What happened, told to the winner and to the loser. */
const WON: Partial<Record<EndReason, string>> = {
  checkmate: "Checkmate. Their king is toast.",
  timeout: "Their clock ran out.",
  resign: "They gave up.",
};
const LOST: Partial<Record<EndReason, string>> = {
  checkmate: "Checkmate. They got your king.",
  timeout: "Your clock ran out.",
  resign: "You resigned.",
};
const DREW: Partial<Record<EndReason, string>> = {
  stalemate: "Stalemate. No legal moves left.",
  threefold: "The same position came up three times.",
  fifty: "Fifty moves without a capture or a pawn move.",
  material: "Not enough pieces left to checkmate.",
  timeout: "Time ran out, but there weren’t enough pieces left to checkmate.",
};

/** How the board looked when time ran out: from the side that was ahead, then from the other. */
const STOOD: Record<Balance["lead"], [string, string]> = {
  even: ["The board was dead even.", "The board was dead even."],
  slight: ["You were slightly better.", "You were slightly worse."],
  clear: ["You were clearly better.", "You were clearly worse."],
  winning: ["You were winning.", "You were losing."],
  crushing: ["You were crushing them.", "They were crushing you."],
  mate: ["You had a forced checkmate.", "They had a forced checkmate."],
};

interface Props {
  result: GameResult;
  balance?: Balance;
  you: Color;
  player: PlayerInfo;
  rating: RatingChange | null;
  onClose: () => void;
  /** The buttons for what to do next. */
  children: ReactNode;
}

export function GameOver({ result: { winner, reason }, balance, you, player, rating, onClose, children }: Props) {
  const outcome = !winner ? "drew" : winner === you ? "won" : "lost";
  const title = { won: "You win!", lost: "You lose", drew: "Draw" }[outcome];

  useEffect(() => {
    const onKey = ({ key }: KeyboardEvent) => key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className={`game-over ${outcome}`} role="dialog" aria-label={title}>
      <PixelBot {...player} streak={rating?.streak ?? player.streak} mood={{ won: "dance", lost: "cry", drew: "float" }[outcome] as "dance" | "cry" | "float"} />
      <h2>{title}</h2>
      <p>{{ won: WON, lost: LOST, drew: DREW }[outcome][reason]} {balance && STOOD[balance.lead][balance.ahead === you ? 0 : 1]}</p>
      {rating && <RankProgress before={rating.rating - rating.change} after={rating.rating} />}
      {rating && rating.streak > 1 && <p className="rating">{rating.streak} wins in a row</p>}
      {player.guest && (
        <p className="rating">
          Guest games aren’t rated.{" "}
          <SignInButton>
            <button className="link">Sign in to get a rating and keep badges</button>
          </SignInButton>
        </p>
      )}
      <div className="controls">
        {children}
        <button className="button" onClick={onClose}>See the board</button>
      </div>
    </div>
  );
}
