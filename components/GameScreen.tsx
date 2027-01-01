"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { makeSquare, parseSquare } from "chessops/util";
import { BotBrain } from "@/lib/brain";
import { lineFor } from "@/lib/chatter";
import { rememberBot } from "@/lib/myBot";
import { endingFor, nodLine, openingNod, REASONS, solvedLine, type Nod } from "@/lib/phrases";
import type { Mood } from "@/lib/pixelbot";
import { playSound, prepareAudio, startMusic, stopMusic } from "@/lib/sound";
import { send, subscribe } from "@/lib/socket";
import { fromGame, type Study } from "@/lib/study";
import { captureChain, positionAfter, STANDARD, type Line } from "@/shared/chess";
import { EMOTES, THROWABLES, type EmoteId, type ThrowId } from "@/shared/emotes";
import { material, pieceDeeds } from "@/shared/pieces";
import type { Balance, Color, Find, Fx, GameResult, GameState, RatingChange, ServerMessage } from "@/shared/protocol";
import { PUZZLE } from "@/shared/tuning";
import { missionById } from "@/shared/story";
import { NO_SPAM, SignInButton } from "./Account";
import { Analysis } from "./Analysis";
import { AudioButtons } from "./AudioButtons";
import { Board, type BoardHandle } from "./Board";
import { Crowd, type Shout } from "./Crowd";
import { Effects, type EffectsHandle } from "./Effects";
import { EmojiRain, lob, rain, type Drop } from "./EmojiRain";
import { EmotePad } from "./EmotePad";
import { GameOver } from "./GameOver";
import { GamePanel, type FeedItem } from "./GamePanel";
import { GooUnlocked } from "./GooUnlocked";
import { MissionEnd } from "./MissionEnd";
import { Octopus } from "./Octopus";
import { PieceBadges } from "./PieceBadges";
import { PlayerCard, type Bubble, type Splat } from "./PlayerCard";
import { ProfaneButton } from "./ProfaneButton";
import { ShareReplay } from "./ShareReplay";
import { critterOn, moveNod, showMove, showQuiet } from "./showMove";
import { useKillcam } from "./useKillcam";

const other = (color: Color): Color => (color === "white" ? "black" : "white");
const BUBBLE_MS = 2_600;
const MUTED_KEY = "arcade-chess-emotes-off";
/** A piece with this many kills is mourned when it falls. */
const FAMOUS = 3;

function describe({ winner, reason }: GameResult, you: Color, watching: boolean): string {
  if (reason === "aborted") return "Game cancelled";
  if (!winner) return `Draw ${REASONS[reason]}`;
  if (watching) return `${winner === "white" ? "1P" : "2P"} wins ${REASONS[reason]}`;
  return `${winner === you ? "You win" : "You lose"} ${REASONS[reason]}`;
}

const kingSquare = ({ start, moves }: Line, color: Color) => makeSquare(positionAfter(moves, start).board.kingOf(color)!);
const NOTHING = { white: null, black: null };

export function GameScreen({ id }: { id: string }) {
  const router = useRouter();
  const [game, setGame] = useState<GameState | null>(null);
  const [ratings, setRatings] = useState<Record<Color, RatingChange> | null>(null);
  const [line, setLine] = useState<Line>({ start: STANDARD, moves: [] });
  /** Whether the combo counter fits beside the board. On a phone it goes in the top bar instead. */
  const [roomy, setRoomy] = useState(true);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [blunderer, setBlunderer] = useState<Color | null>(null);
  /** How many moves running the blunderer has blundered. */
  const [blunders, setBlunders] = useState(0);
  /** Their blunder has one or two punishing replies, and it's your move to find one. */
  /** Puzzle time: how many moves punish their blunder, or 0 when there's no puzzle on. */
  const [hunting, setHunting] = useState(0);
  const [bubbles, setBubbles] = useState<Record<Color, Bubble | null>>(NOTHING);
  const [splats, setSplats] = useState<(Splat & { at: Color })[]>([]);
  const [shouts, setShouts] = useState<Shout[]>([]);
  const [drops, setDrops] = useState<Drop[]>([]);
  const [offer, setOffer] = useState<Color | null>(null);
  const [left, setLeft] = useState(false);
  /** The win, lose or draw screen. Waits for the last effects and the killcam. */
  const [verdict, setVerdict] = useState(false);
  /** Who stood better when time ran out in a bot game. Between people, the server says. */
  const [balance, setBalance] = useState<Balance>();
  const closeVerdict = useCallback(() => setVerdict(false), []);
  /** Goos won in this game. They wait for the same moment. */
  const [goos, setGoos] = useState<string[]>([]);
  const nextGoo = useCallback(() => setGoos((current) => current.slice(1)), []);
  const [missing, setMissing] = useState(false);
  /** Set when the game was already over and gone from the server's memory. */
  const [study, setStudy] = useState<Study | null>(null);
  const [online, setOnline] = useState(true);
  const [muted, setMuted] = useState(() => typeof localStorage !== "undefined" && localStorage.getItem(MUTED_KEY) === "1");
  const board = useRef<BoardHandle>(null);
  const effects = useRef<EffectsHandle>(null);
  /** What's on screen, including a move of ours the server hasn't confirmed yet. */
  const shown = useRef<Line>(line);
  /** The side FINISH THEM was last called against, until it wriggles free. */
  const doomed = useRef<Color | null>(null);
  const brain = useRef<BotBrain | null>(null);
  const nextKey = useRef(0);
  const mutedRef = useRef(muted);
  const viewRef = useRef<Color>("white");
  const { rolling, roll, stop } = useKillcam(board, effects);

  const you = game?.you ?? "white";
  const status = game?.status;
  const watching = game?.watching ?? false;
  const mission = game?.mission ? missionById(game.mission) : undefined;

  const say = useCallback((color: Color, bubble: Omit<Bubble, "key">) => {
    const key = nextKey.current++;
    setBubbles((current) => ({ ...current, [color]: { ...bubble, key } }));
    setTimeout(() => setBubbles((current) => (current[color]?.key === key ? { ...current, [color]: null } : current)), BUBBLE_MS);
  }, []);

  const drop = useCallback((added: Drop[]) => {
    setDrops((current) => [...current, ...added]);
    setTimeout(() => setDrops((current) => current.filter((one) => !added.includes(one))), 2_600);
  }, []);

  const splat = useCallback((at: Color, item: ThrowId) => {
    const key = nextKey.current++;
    drop([lob(THROWABLES[item], at === viewRef.current ? "bottom" : "top", nextKey.current++)]);
    playSound("toss");
    setTimeout(() => playSound("splat"), 350);
    setSplats((current) => [...current, { key, item, at }]);
    setTimeout(() => setSplats((current) => current.filter((one) => one.key !== key)), 2_500);
  }, [drop]);

  const showDoomed = useCallback(() => {
    const color = doomed.current;
    effects.current?.doom(color && { square: kingSquare(shown.current, color), by: other(color) });
  }, []);

  /** Story battles are puzzles, so their pieces have no past to show. */
  const inStory = useRef(false);
  const addMove = useCallback((uci: string) => {
    const before = shown.current;
    const next = { start: before.start, moves: [...before.moves, uci] };
    shown.current = next;
    setLine(next);
    setBlunderer(null);
    setHunting(0);
    showMove(next, effects.current);
    const mover = next.moves.length % 2 ? "white" : "black";
    const critter = critterOn(next);
    if (critter) board.current?.hide(critter.squares, effects.current?.critter(critter.critter, critter.squares, mover) ?? 0);
    const nod = !critter && moveNod(next);
    if (nod) effects.current?.nod(nod, uci.slice(2, 4), mover);
    showDoomed();
    const mourned = pieceDeeds(next).fallen.slice(pieceDeeds(before).fallen.length).find(({ kills }) => kills.length >= FAMOUS);
    if (mourned && !inStory.current) effects.current?.headline(`${mourned.name} is down`, other(mourned.color));
    brain.current?.moved(next);
  }, [showDoomed]);

  // A full state (first load, reconnect, takeback, rejected move) resets the board.
  const synced = game?.moves;
  useEffect(() => {
    if (synced) board.current?.show(shown.current.moves, status === "playing" && !watching);
  }, [synced, status, you, watching]);

  useEffect(() => {
    prepareAudio();
    let joined = false;
    let waiting = false;
    let state: GameState | null = null;
    let lastSaid = 0;
    /** The ply of the blunder you were set to punish. */
    let hunted: number | null = null;
    /** The latest blunder, and how many its side has made in a row. */
    let streak = { side: null as Color | null, ply: 0, count: 0 };
    /** Opening nods already made this game. */
    const nodded = new Set<Nod>();

    /** A bot talks, if it's a bot and it hasn't just said something. */
    function chatter(moment: "start" | "ouch" | "gloat" | "capture" | "won" | "lost", force = false) {
      if (!state?.bot || (!force && Date.now() - lastSaid < 5_000)) return;
      lastSaid = Date.now();
      const mood = { start: "float", ouch: "cry", gloat: "laugh", capture: "dance", won: "dance", lost: "cry" } as const;
      say(state.bot, { text: lineFor(state.mission, state.players[state.bot]!.name, moment), mood: mood[moment] });
    }

    function onFx(fx: Fx) {
      if (fx.effect === "finish_him") doomed.current = other(fx.side!);
      if (doomed.current && (fx.level < 2 || fx.advantage === doomed.current || fx.effect === "fatality")) doomed.current = null;
      showDoomed();
      setGame((current) => current && { ...current, advantage: fx.advantage, level: fx.level });
      const moves = shown.current.moves.slice(0, fx.ply);
      if (!fx.effect || !fx.side) return showQuiet({ start: shown.current.start, moves }, effects.current);
      const loser = other(fx.side);
      const solved = hunted === fx.ply - 1 && fx.side === state?.you && !["crack", "escaped", "fatality"].includes(fx.effect);
      hunted = null;
      if (fx.effect === "crack") streak = { side: loser, ply: fx.ply, count: streak.side === loser && streak.ply === fx.ply - 2 ? streak.count + 1 : 1 };
      // Only worth flagging until someone has replied.
      if (fx.effect === "crack" && fx.ply === shown.current.moves.length) {
        setBlunderer(loser);
        setBlunders(streak.count);
        if (fx.intensity === PUZZLE && fx.side === state?.you && !state.watching) {
          hunted = fx.ply;
          setHunting(fx.winners ?? 1);
        }
        chatter(loser === state?.bot ? "ouch" : "gloat");
        if (state?.bot && loser !== state.bot && Math.random() < 0.5) splat(loser, "tomato");
      } else if (state?.bot && fx.effect !== "fatality") chatter(loser === state.bot ? "ouch" : "gloat");
      // Everything lands on the moved piece, except that FINISH THEM and FATALITY go for the king.
      const onKing = fx.effect === "fatality" || fx.effect === "finish_him";
      // An escape shows where the blunder was.
      const square = onKing ? kingSquare({ start: shown.current.start, moves }, loser) : moves.at(fx.effect === "escaped" ? -2 : -1)!.slice(2, 4);
      effects.current?.play(fx, square, fx.effect === "crack" ? streak.count : 1, fx.effect === "sacrifice" ? sacrificeNod(moves, square) : undefined);
      if (solved) effects.current?.headline(solvedLine(), fx.side);
    }

    /** A rook sacrifice always gets its nod once it's taken, and a queen sacrifice now and then. */
    function sacrificeNod(moves: string[], square: string) {
      const role = positionAfter(moves.slice(0, -1), shown.current.start).board.getRole(parseSquare(square)!);
      return role === "rook" ? nodLine("rook") : role === "queen" && Math.random() < 1 / 3 ? nodLine("queen") : undefined;
    }

    function onFinds(side: Color, finds: Find[]) {
      const items = finds.map((find): FeedItem => ({ ...find, side, key: nextKey.current++ }));
      setFeed((current) => [...items.toReversed(), ...current]);
      setGoos((current) => [...current, ...finds.flatMap(({ goo }) => goo ?? [])]);
      for (const { big, name } of finds) if (big) effects.current?.headline(name, side);
      for (const { group, name } of finds) {
        const nod = group === "Openings" && openingNod(name);
        if (nod && !nodded.has(nod)) {
          nodded.add(nod);
          effects.current?.nod(nod, "", side);
        }
      }
      if (finds.some(({ isNew }) => isNew)) playSound("newBadge");
      else if (finds.some(({ big }) => big)) playSound("badge");
    }

    function onState(next: GameState) {
      const first = !joined;
      joined = true;
      state = next;
      viewRef.current = next.you;
      const me = next.players[next.you];
      if (me && !next.watching) rememberBot(me);
      inStory.current = next.mission !== null;
      shown.current = { start: next.start, moves: next.moves };
      doomed.current = null;
      streak = { side: null, ply: 0, count: 0 };
      setLine(shown.current);
      setBlunderer(null);
    setHunting(0);
      effects.current?.reset(captureChain(next.moves, next.start));
      setGame(next);
      if (waiting && next.status === "playing") playSound("ready");
      waiting = next.status === "waiting";
      if (!next.bot || next.status === "over") return;
      brain.current ??= new BotBrain({
        bot: next.bot,
        rating: next.players[next.bot]!.rating,
        play: next.watching ? undefined : (uci, ply) => send({ t: "move", uci, ply }),
        onFx,
      });
      brain.current.sync(shown.current, next.status === "playing");
      if (first && next.moves.length < 2) chatter("start", true);
    }

    function onMessage(message: ServerMessage) {
      if (message.t === "state" && message.state.id === id) return onState(message.state);
      if (message.t === "past" && message.game.id === id) {
        const past = fromGame(message.game);
        if (past) setStudy((current) => current ?? past);
        else setMissing(true);
      }
      if (message.t === "error") setMissing(true);
      // Until we've joined, messages may still belong to the previous game.
      if (!joined) return;

      switch (message.t) {
        case "move": {
          setGame((current) => current && { ...current, clocks: message.clocks });
          const ply = shown.current.moves.length;
          if (message.ply === ply + 1) {
            addMove(message.uci);
            board.current?.show(shown.current.moves, !state?.watching);
            board.current?.playPremove();
            const captured = captureChain(shown.current.moves, shown.current.start) > 0;
            if (captured && Math.random() < 0.3 && state?.bot === (message.ply % 2 ? "white" : "black")) chatter("capture");
          } else if (message.ply > ply + 1) send({ t: "join", id });
          return;
        }
        case "fx":
          return onFx(message);
        case "finds":
          return onFinds(message.side, message.finds);
        case "opening":
          return effects.current?.opening(message.name);
        case "emote": {
          const { from, id } = message;
          const mine = from === state?.you && !state.watching;
          if (mutedRef.current && !mine) return;
          playSound("emote");
          // Players get a downpour. The crowd gets a drizzle, so it can't bury the board.
          drop(rain(EMOTES[id].emoji, typeof from === "string" ? 12 : 3, () => nextKey.current++));
          if (typeof from === "string") {
            say(from, EMOTES[id]);
            // Bots always have an answer.
            if (mine && state?.bot && Math.random() < 0.7) {
              const ids = Object.keys(EMOTES) as EmoteId[];
              const { bot } = state;
              const reply = EMOTES[ids[Math.floor(Math.random() * ids.length)]];
              setTimeout(() => {
                say(bot, reply);
                drop(rain(reply.emoji, 12, () => nextKey.current++));
              }, 1_400);
            }
            return;
          }
          const shout = { key: nextKey.current++, from, id };
          setShouts((current) => [...current, shout]);
          setTimeout(() => setShouts((current) => current.filter(({ key }) => key !== shout.key)), 2_000);
          return;
        }
        case "throw": {
          const mine = message.from === state?.you && !state.watching;
          if (mutedRef.current && !mine) return;
          splat(message.at, message.item);
          // Throw food at a bot and it throws food back.
          if (mine && state?.bot === message.at) {
            const { you } = state;
            const items = Object.keys(THROWABLES) as ThrowId[];
            setTimeout(() => splat(you, items[Math.floor(Math.random() * items.length)]), 1_100);
          }
          return;
        }
        case "crowd":
          return setGame((current) => current && { ...current, crowd: message.crowd });
        case "rematch":
          setOffer(message.by);
          if (message.by !== state?.you) playSound("ready");
          return;
        case "left":
          return setLeft(true);
        case "created":
          return router.push(`/game/${message.id}`);
        case "end": {
          const { result, clocks, score } = message;
          setGame((current) => current && { ...current, status: "over", result, clocks, score });
          setRatings(message.ratings);
          if (result.reason === "timeout") void brain.current?.balance().then(setBalance);
          if (result.reason !== "aborted" && result.winner) chatter(result.winner === state?.bot ? "won" : "lost", true);
        }
      }
    }

    const unsubscribe = subscribe({
      onMessage,
      onOpen: () => {
        setOnline(true);
        send({ t: "join", id });
      },
      onClose: () => setOnline(false),
    });
    return () => {
      unsubscribe();
      brain.current?.stop();
      brain.current = null;
    };
  }, [id, addMove, showDoomed, say, splat, drop, router]);

  useEffect(() => {
    if (status !== "playing") return;
    startMusic();
    return stopMusic;
  }, [status]);

  const result = game?.result;
  /** Puzzle time: their blunder has one or two punishing replies, and it's your move. */
  const huntingNow = hunting > 0 && !result;
  useEffect(() => {
    if (!huntingNow) return;
    const beat = setInterval(() => playSound("heartbeat"), 900);
    return () => clearInterval(beat);
  }, [huntingNow]);
  useEffect(() => {
    if (!result) return;
    doomed.current = null;
    effects.current?.doom(null);
    const ending = endingFor(result, watching ? null : you);
    if (ending) effects.current?.headline(ending, result.winner ?? you);
    if (result.reason === "aborted") return;
    playSound(!result.winner ? "draw" : result.winner === you ? "victory" : "defeat");
    // A mate earns its replay, once FATALITY has had its moment. Missions end with their own scene.
    if (mission) return;
    const mate = result.reason === "checkmate";
    const replays = mate && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(async () => {
      if (replays) await roll(shown.current, result.winner);
      setVerdict(true);
    }, mate ? 3_200 : 1_600);
    return () => clearTimeout(timer);
  }, [result, you, watching, mission, roll]);

  const onMove = useCallback((uci: string) => {
    addMove(uci);
    send({ t: "move", uci, ply: shown.current.moves.length });
  }, [addMove]);

  function skipKillcam() {
    stop();
    board.current?.show(shown.current.moves, false);
  }

  const captures = useMemo(() => material(line), [line]);
  const targets = useMemo(() => {
    const sides = watching ? (["white", "black"] as const) : [other(you)];
    return sides.map((color) => ({ color, name: game?.players[color]?.name ?? "them" }));
  }, [watching, you, game?.players]);

  if (study) return <Analysis study={study} />;
  if (missing) {
    return (
      <main className="notice">
        <Octopus />
        <h1>We can’t find this game</h1>
        <p>The link may be wrong, or the game was called off before it ended. We only started keeping finished games recently, so older ones are gone.</p>
        <Link className="button primary" href="/">Start a new game</Link>
      </main>
    );
  }

  const clocks = game?.clocks;
  const moodOf = (color: Color): Mood => {
    if (result) return result.winner === color ? "dance" : result.winner ? "cry" : "float";
    if (blunderer) return blunderer === color ? "panic" : "dance";
    if (!game?.advantage) return "float";
    return game.advantage === color ? "dance" : game.level === 2 ? "panic" : "float";
  };
  const scored = game && !mission && game.score.white + game.score.black > 0;
  const card = (color: Color) => (
    <PlayerCard
      color={color}
      first={color === you}
      isYou={color === you && !watching}
      player={game?.players[color] ?? null}
      mood={moodOf(color)}
      clockMs={clocks?.[color] ?? 0}
      running={clocks?.running === color}
      material={captures[color]}
      blunders={blunderer === color ? blunders : 0}
      hunting={huntingNow && color === you}
      latest={feed.find(({ side }) => side === color) ?? null}
      rating={ratings?.[color] ?? null}
      score={scored ? game.score[color] : null}
      bubble={bubbles[color]}
      splats={splats.filter(({ at }) => at === color)}
      combo={color !== you && !roomy && !rolling ? captureChain(line.moves, line.start) : 0}
    />
  );
  const message = !online
    ? "Reconnecting…"
    : result
      ? describe(result, you, watching)
      : watching
        ? "You’re watching"
        : mission
          ? mission.goal.text
          : status === "playing" && !clocks?.running
            ? "Clocks start after both sides move"
            : game && !game.rated
              ? "Unrated after a takeback"
              : "";
  // With Black, the bot's first move can't be taken back.
  const canTakeBack = game?.bot && !watching && status === "playing" && line.moves.length >= (you === "white" ? 1 : 2);
  const played = result && result.reason !== "aborted" && line.moves.length > 0;
  const lost = result?.winner === other(you);
  const rematchLabel = left
    ? "They left"
    : offer === you
      ? "Waiting for them…"
      : offer
        ? lost ? "They want more. Get revenge!" : "They want revenge! Accept"
        : lost ? "Revenge!" : "Rematch";

  const rematch = (
    <button className="button primary" disabled={left || offer === you} data-offer={offer === other(you)} onClick={() => {
      setOffer((current) => current ?? you);
      send({ t: "rematch" });
    }}>
      {rematchLabel}
    </button>
  );

  const prize = goos.length > 0 && game?.players[you] ? <GooUnlocked key={goos[0]} id={goos[0]} bot={game.players[you].bot} onClose={nextGoo} /> : null;

  return (
    <main className="game" data-view={you} data-hunting={huntingNow || undefined}>
      <h1 className="sr-only">{watching ? "Watching a game" : "Your game"}</h1>
      <Effects ref={effects} orientation={you} watching={watching} advantage={game?.advantage ?? null} level={game?.level ?? 0} hunting={huntingNow} onRoomy={setRoomy}>
        <Board ref={board} orientation={you} start={game?.start} onMove={onMove} />
        {!rolling && <PieceBadges line={line} orientation={you} history={!mission} players={game?.players ?? null} />}
        <EmojiRain drops={drops} />
        {huntingNow && <PuzzleBanner winners={hunting} />}
        {status === "waiting" && (watching ? <JoinWall /> : <Invite />)}
      </Effects>
      {card(other(you))}
      <div className="panel-body">
        <GamePanel line={line} feed={feed} />
        {game && <Crowd crowd={game.crowd} shouts={shouts} />}
      </div>
      {card(you)}
      <div className="controls">
        <p role="status">{message}</p>
        {canTakeBack && (
          <button className="button" onClick={() => send({ t: "takeback" })}>Take back</button>
        )}
        {status === "playing" && !watching && (
          <button className="button" onClick={() => send({ t: "resign" })}>Resign</button>
        )}
        {status === "over" && !watching && !mission && rematch}
        {played && game && (
          <>
            <button className="button" onClick={rolling ? skipKillcam : () => {
              setVerdict(false);
              void roll(line, result.winner);
            }}>{rolling ? "Skip killcam" : "Killcam"}</button>
            <Link className="button" href={`/analysis#g=${id}${you === "black" ? "&v=b" : ""}`}>Analyze</Link>
            <ShareReplay replay={{ line, winner: result.winner, view: you, bots: { white: game.players.white!, black: game.players.black! } }} />
          </>
        )}
        {(status === "over" || watching) && <Link className="button" href={mission ? "/story" : "/"}>{mission ? "Map" : "New game"}</Link>}
        {status !== "waiting" && (
          <EmotePad
            targets={targets}
            muted={muted}
            onMute={(next) => {
              setMuted(next);
              mutedRef.current = next;
              localStorage.setItem(MUTED_KEY, next ? "1" : "0");
            }}
            onEmote={(id) => send({ t: "emote", id })}
            onThrow={(item, at) => send({ t: "throw", item, at })}
          />
        )}
        <AudioButtons />
        <ProfaneButton />
      </div>
      {verdict && played && !watching && !mission && !rolling && (prize ?? (
        <GameOver result={result} balance={result.balance ?? balance} you={you} player={game!.players[you]!} rating={ratings?.[you] ?? null} onClose={closeVerdict}>
          {rematch}
          <Link className="button" href="/">New game</Link>
        </GameOver>
      ))}
      {mission && result && !watching && <MissionEnd mission={mission} won={result.winner === you} prize={prize} onRetry={() => send({ t: "rematch" })} />}
    </main>
  );
}

/** Puzzle time, said so nobody can miss it: it lands big on the board, then waits at the top edge until they move. */
function PuzzleBanner({ winners }: { winners: number }) {
  return (
    <div className="puzzle-banner" role="status">
      <strong>Puzzle</strong>
      <span>{winners === 1 ? "One move wins. Find it." : "Two moves win. Find one."}</span>
    </div>
  );
}

/** A guest following an invite: playing people takes an account. Signing in says hello again, and they're seated. */
function JoinWall() {
  return (
    <div className="invite">
      <h2>Sign in to take this game</h2>
      <p>{NO_SPAM}</p>
      <SignInButton>
        <button className="button primary">Sign in or sign up</button>
      </SignInButton>
    </div>
  );
}

function Invite() {
  const [copied, setCopied] = useState(false);
  return (
    <div className="invite">
      <h2>Send this link to your opponent</h2>
      <input readOnly aria-label="Invite link" value={location.href} onFocus={(event) => event.target.select()} />
      <button
        className="button primary"
        onClick={() => void navigator.clipboard.writeText(location.href).then(() => setCopied(true))}
      >
        {copied ? "Link copied" : "Copy link"}
      </button>
      <p>The first to open it plays. Anyone after that can watch.</p>
    </div>
  );
}
