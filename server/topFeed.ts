import type { ServerMessage } from "../shared/protocol";
import type { Connection, Game } from "./game";
import { TOP_HOLD_MS } from "./tuning";

/** Running clocks go stale, so someone who arrives mid-think gets a copy no older than this. */
const FRESH_MS = 1_000;

/** Both sides have moved, so it isn't about to be called off. */
const underway = (game: Game | null): game is Game => game?.status === "playing" && game.moves.length >= 2;
/** A house game is there only for want of anything else: any real game beats it. */
const strength = (game: Game) => (game.options.house ? -Infinity : (game.cast().white.rating + game.cast().black.rating) / 2);

/**
 * Keeps the lobby up to date with the strongest quick-match game. Each change is worked out once,
 * and the same message goes to everyone following, so the cost hardly grows with the crowd.
 */
export class TopFeed {
  private game: Game | null = null;
  private endedAt = 0;
  private followers = new Set<Connection>();
  private message: ServerMessage = { t: "top", game: null };
  private madeAt = 0;

  /** `games` are the ones in progress or just over, of any kind. */
  constructor(private games: () => Iterable<Game>) {}

  follow(connection: Connection) {
    this.followers.add(connection);
    connection.send(this.latest());
  }

  unfollow(connection: Connection) {
    this.followers.delete(connection);
  }

  /** Called after every move, and when a game ends. */
  changed = (game: Game) => {
    if (game === this.game) {
      this.publish();
      if (game.status !== "over") return;
      this.endedAt = Date.now();
      setTimeout(this.next, TOP_HOLD_MS).unref();
    } else if (game.options.open && game.moves.length === 2 && underway(game)) {
      const takesOver = underway(this.game) ? strength(game) > strength(this.game) : Date.now() - this.endedAt >= TOP_HOLD_MS;
      if (takesOver) this.show(game);
    }
  };

  /** With nothing else on, the finished game stays up. */
  private next = () => {
    if (underway(this.game)) return;
    let best: Game | null = null;
    for (const game of this.games()) {
      if (game.options.open && underway(game) && (!best || strength(game) > strength(best))) best = game;
    }
    if (best) this.show(best);
  };

  private show(game: Game) {
    this.game = game;
    this.publish();
  }

  private publish() {
    this.madeAt = 0;
    if (!this.followers.size) return;
    const message = this.latest();
    for (const connection of this.followers) connection.send(message);
  }

  private latest(): ServerMessage {
    if (this.game && Date.now() - this.madeAt >= FRESH_MS) {
      this.message = { t: "top", game: this.game.top() };
      this.madeAt = Date.now();
    }
    return this.message;
  }
}
