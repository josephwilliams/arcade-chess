# Arcade Chess

Fast chess where the board reacts to the engine's view of the game. Both players see the same effects, on purpose, with call-outs worded for whoever is looking (`lib/phrases.ts`).

## Run it

Needs Node 22, pnpm and Stockfish 19 (`brew install stockfish`).

```
pnpm install
pnpm dev
```

The website is on http://localhost:3000 and the game server on port 3001. To play yourself, open the invite link in a private window: one browser is one player. In development, `/effects` triggers every effect by hand.

## How effects work

`shared/effects.ts` decides, `shared/tuning.ts` holds every threshold. `components/arena.ts` draws them, `lib/sound.ts` makes the sounds and plays the lofi tracks listed in `lib/tracks.ts` (sound effects follow each track's key), and `lib/phrases.ts` holds the shouts and banners.

| Effect | When |
|---|---|
| Current around the board | Always. The leader takes over three quarters of it at +1.5 (level 1) and all of it at +3 (level 2) |
| Crack | A move drops the mover's eval by 3+ |
| Puzzle | A crack that only one or two replies punish. The side to move gets a banner, a framed board and FIND THE KILL!, then SOLVED if they find one |
| Escaped | The reply to a crack doesn't punish it, without blundering anything new |
| Pulse, explosion | The mover is 3+, 5+ better than before the opponent's last move |
| BRUTALITY | Same, by 10+, when already winning |
| Sacrifice | A move gives away 2+ in material (a rook for a knight, a piece for a pawn, a queen) after trading it off, the engine doesn't mind, and the other side takes it straight away. Shown when it's taken, so it never tips off whether to take. Bigger for bigger pieces, and a queen gets a banner. It still shows if taking it was a blunder, as in Légal's mate, and letting that go afterwards is an escape. `shared/sacrifice.ts` |
| FINISH THEM | A forced mate appears, from move 20 on. Earlier, it's a crack |
| FATALITY | Checkmate |
| Hog, HOGS OF WAR | No engine: a rook arrives on the opponent's second rank and turns into a pig for a moment, then charges off. Both rooks there: hogs |
| Octopus | No engine: a pawn-guarded knight lands on c6–f6 (c3–f3 for Black) and reaches an arm to every square it hits |

- Nothing is credited to a side still losing by 5 or more.
- Each effect is sent 200ms after its move, quiet moves included, so timing reveals nothing. A search that misses that deadline shows nothing.
- In games between people, evals, best moves and lines never leave the server. `server.test.ts` checks every message sent in a game.
- Against a bot, Stockfish runs in the player's browser instead (`lib/brain.ts`, `lib/engine.ts`): it picks the bot's moves and works out the effects. The server still checks every move and keeps the clocks. Someone determined could fake a win over a bot, so bot ratings are only as honest as the player.

## Game modes

- 1+1, 3+0 and 3+2, as classic chess or Chess960.
- Anyone who opens the link to a full game watches it. Quick-match games are also listed in the lobby; invite games aren't.
- On desktop the lobby shows the top game move by move: the quick-match game with the highest average rating. When it ends, its result stays up until another game takes over.
- Story mode: `shared/story.ts` holds the cast and 26 missions, `shared/stasis.ts` the puzzle rules. Puzzles are checked on the server.
- Killcam links carry the whole game after the `#` (`shared/replay.ts`), so they need no storage.

## Finished games and analysis

- Every finished game is saved in SQLite, at about 500 bytes each, so its link works for good. Cancelled games aren't kept.
- The analysis board (`components/Analysis.tsx`, `lib/analysis.ts`) runs Stockfish in the visitor's browser. It opens from a finished game's id (`/analysis#g=<id>`, or `/game/<id>` once the game has left the server's memory) or from a game packed in the link, as killcams are.
- Games are only saved once they're over, so the server has nothing to hand out for analysis while one is still being played.

## Badges, ratings and bots

- `server/feats.ts` holds the 239 things to go for, `server/openings.json` the 3,177 named openings (149 families). Rebuild the openings with `scripts/build-openings.mts`.
- Badges come from the moves alone, never from the engine, so announcing them gives nothing away.
- Ratings are Elo, starting at 1200. Bot games count, at 1000, 1600 and 2200. Taking a move back makes a bot game unrated.
- Matched games ("Find an opponent") have their own rating for each time control, and only those make the leaderboard. Bot games can't count there: the player's browser sends the bot's moves, so they could be faked.
- Every player gets a random name and a goo (`lib/goos.ts`), changed on `/profile`. Badges and ratings unlock stranger goos, hats and dances (`shared/wardrobe.ts`). Bots and story bosses are robots (`lib/pixelbot.ts`). There is a new dare every day (`shared/dares.ts`).
- Profiles are saved in SQLite at `data/arcade.db`. There are no logins: a player is a secret token in their browser, and only its hash is stored.

Call-outs live in `lib/phrases.ts`. Profane mode (`lib/profanity.ts`) swaps in swearing ones. It is off by default and saved in the browser, so nobody else sees it.

## Commands

| Command | Does |
|---|---|
| `pnpm test` | Unit tests plus full games over real WebSockets (needs Stockfish) |
| `pnpm replay games.pgn` | Runs real games through the effects and reports how often each fires |
| `pnpm loadtest games.pgn 50 1` | 50 simulated blitz games on 1 engine |

Free games to use: https://database.lichess.org

## Measurements (Apple M3, December 2026)

100 rated blitz games from the Lichess database average 3.5 cracks, 1.2 pulses, 1.1 explosions, 0.6 FINISH THEM, 0.4 FATALITY and 0.2 BRUTALITY each.

In games between people, every move gets the full 5,000-node search, and a swing of 3 pawns or more also gets a 15,000-node search of the best three replies, to tell a puzzle from a plain blunder. There used to be a quick 500-node look first, with the full search only after a swing of 1.5 or more. That cut CPU to about a third, but the quick look missed tactical blunders, so a blunder sometimes showed nothing at all. Without it, one engine handles about 80 games at 3+0 instead of 240 (table below).

One engine, 3+0 pace:

| Games between people | Median | p95 | Late effects |
|---|---|---|---|
| 80, full search every move | 18ms | 55ms | 0.0% |
| 120, full search every move | 664ms | 1,120ms | 81.3% |
| 120 | 4ms | 25ms | 0.0% |
| 240 | 3ms | 30ms | 0.0% |
| 300 | 3ms | 36ms | 0.8% |

The Mac was busy with other work, so treat these as rough. Plan for 200 games per engine, and repeat this on the real host. Bot games need no engine on the server.

`scripts/find-puzzles.mts` finds story puzzles whose shortest solution is exactly as long as you ask for.

## Configuration

| Variable | Default |
|---|---|
| `NEXT_PUBLIC_WS_URL` | `ws://<current host>:3001`. Use `wss://` in production |
| `NEXT_PUBLIC_SOURCE_URL` | Unset. The AGPL requires a public site to link to its source |
| `DATABASE_PATH` | `data/arcade.db` |
| `PORT`, `STOCKFISH_PATH` | `3001`, `stockfish` |
| `EVAL_POOL_SIZE` | CPU cores minus 2 |

## Deploying

The website runs on Vercel and the game server on one Vercel Sandbox (`lib/gameServer.ts`). Deploy both when `shared/` changes. Restarting the game server ends games in progress; profiles and finished games are kept.

```
vercel deploy --prod
vercel env pull .env.local --environment development
pnpm deploy:server https://your-site.example
```

Run one game server: games live in its memory, and profiles in its SQLite file. Review the wording in `lib/phrases.ts` before promoting the site: it echoes another game's catchphrases.
