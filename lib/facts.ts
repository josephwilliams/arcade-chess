import { DARE_RUNS } from "@/shared/dares";
import { FEATS } from "@/server/feats";
import { openingNames } from "@/server/openings";
import { BOT_PLAYERS, EXPLOSION_SWING, MIN_SWING, BRUTALITY_SWING, SETTLED_GAMES, START_RATING } from "@/server/tuning";
import { TIME_CONTROLS, type BotLevel } from "@/shared/protocol";
import { MISSIONS } from "@/shared/story";

/** Public facts about the game, shared by llms.txt and the MCP server. Never put live games or players here. */
export const DESCRIPTION =
  "Free online blitz chess where the board reacts to every blunder and every punishment. Play a friend, a stranger or a bot. No sign-up.";

export const timeControls = Object.entries(TIME_CONTROLS).map(([id, { initialMs, incrementMs }]) => ({
  id,
  minutes: initialMs / 60_000,
  incrementSeconds: incrementMs / 1_000,
}));

export const bots = (Object.keys(BOT_PLAYERS) as BotLevel[]).map((level) => ({
  level,
  name: BOT_PLAYERS[level].name,
  rating: BOT_PLAYERS[level].rating,
}));

export const badges = FEATS.map(({ name, how, group }) => ({ name, how, group }));

/** Opening families, with every named line in each. */
export const openings = new Map<string, string[]>();
for (const name of openingNames()) {
  const family = name.split(":")[0];
  openings.set(family, [...(openings.get(family) ?? []), name]);
}

export const RULES = `Standard chess rules, or Chess960 (the back rank is shuffled). Pre-set time controls: ${timeControls.map(({ id }) => id).join(", ")} (minutes + seconds added per move).
Clocks start after both sides have made their first move.
Threefold repetition, fifty moves without progress, stalemate and insufficient material are automatic draws. There are no draw offers.

Stockfish checks every position, on the server for games between people and in the browser for games against bots. Both players see the same effects at the same moment, worded for whoever is looking:
- Electric current surrounds the board and is taken over by whoever is ahead.
- Crack: a move that makes the mover's position worse by ${MIN_SWING} or more pawns.
- Puzzle: a crack that only one or two replies punish. The player to move is told to find the kill, and sees SOLVED if they do.
- Escaped: the reply to a crack lets the blunder go.
- Sacrifice: a move that gives away at least a rook for a knight's worth of material, or leaves the queen to be taken, without the engine calling it a blunder. It shows when the other side takes it, never before, so it doesn't hint whether to take. A queen sacrifice gets a full banner, and a rook sacrifice gets THE ROOOOOK.
- Hogs and octopus: from the board alone, no engine. A rook arriving on the opponent's second rank turns into a pig for a moment and charges off (two rooks there: HOGS OF WAR). A pawn-guarded knight landing on c6 to f6 (c3 to f3 for Black) turns into an octopus that reaches for every square it hits.
- Nods, from the board alone: the Evans Gambit (B4!!), the Stafford Gambit (OH NO, MY PAWN), a pawn landing on c4 (a small bang) and Black's f-pawn one step (NEVER PLAY F6!).
- Openings: the name shows big across the board once it's settled, when no named line goes further or the game has left them all.
- Pulse or explosion: a move that leaves the mover ${MIN_SWING} or ${EXPLOSION_SWING} pawns better off than before the opponent's last move.
- BRUTALITY: the same by ${BRUTALITY_SWING} pawns, when already winning.
- FINISH THEM: a forced checkmate exists, from move 20 on. The player facing it sees YOU'RE COOKED.
- FATALITY: checkmate. The loser sees GAME OVER.
In games between people, evaluations, best moves and lines are never sent to anyone.

Ratings are Elo and start at ${START_RATING}, in Bronze I, the bottom rank. They move fast for a player's first ${SETTLED_GAMES} games, so strong players reach their level quickly. Games against bots count, unless a move was taken back. Takebacks are only available against bots.
Games against people, found or invited, have a separate rating for each time control, and the top 100 of each are on the leaderboard.
Players earn badges for ${FEATS.length} feats and for playing any of ${openings.size} opening families. Every player is a goo with a chess piece floating inside: a pawn at first, and any other piece once they've checkmated with it. Badges and ratings unlock stranger goos, hats and dances, and there is a new dare every day (UTC). Doing it ${DARE_RUNS.map(({ days, name }) => `${days} days running earns the ${name.toLowerCase()}`).join(", ")}.
Profane mode, off by default, makes the call-outs and bots swear for whoever turns it on.
Players can send emotes and throw things. Anyone who opens the link to a game that already has two players watches it, and can do the same.
Story mode has ${MISSIONS.length} missions about an alien invasion settled by chess: boss battles, and puzzles where you build pawn shapes or checkmates while the enemy is frozen. It is unrated.`;
