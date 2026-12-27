import type { Color, EffectName, EndReason, GameResult } from "@/shared/protocol";
import { isProfane, PROFANE } from "./profanity";

/** `good` is for whoever did it and anyone watching, `bad` for whoever it was done to. */
interface Told {
  good: string[];
  bad: string[];
}

/** Moves with no effect of their own, by what they did. */
export type Quiet = "quiet" | "capture" | "check" | "castle" | "promotion";
/** A piece that turns into an animal for a moment: a rook on their second rank, both rooks there, or a knight planted deep. */
export type Critter = "hog" | "pigs" | "octopus";

export interface Phrasebook {
  quiet: Record<Quiet, Told>;
  banners: Partial<Record<EffectName, Told>>;
  shouts: Partial<Record<EffectName, Told>>;
  endings: Partial<Record<EndReason, Told>>;
  draws: string[];
  /** For two captures running, then three, and so on. */
  combos: string[];
  /** Once the combo words run out. */
  overflow: string;
  /** Banners for a blunder only one or two moves punish, to whoever gets to try. */
  hunts: string[];
  /** For finding it. */
  solved: string[];
  /** The same side blundering two, three, then four or more moves running. Credited like a crack. */
  blunderCombos: [Told, Told, Told];
  critters: Record<Critter, Told>;
}

/**
 * Full-size banners, one word a line, so keep them to three short words.
 * Review before a public launch: some echo another game's catchphrases.
 */
const BANNERS: Partial<Record<EffectName, Told>> = {
  brutality: {
    good: [
      "BRUTALITY", "SAVAGE", "NO MERCY", "TOTAL CARNAGE", "ABSOLUTE UNIT", "DEMOLISHED", "CALL THE COPS", "EXTRA CRISPY", "OVERKILL",
      "THAT'S ILLEGAL", "SOMEBODY STOP THEM", "ZERO CHILL", "PURE VIOLENCE", "MAXIMUM VOLTAGE", "EMOTIONAL DAMAGE",
    ],
    bad: [
      "WRECKED", "OOF", "SEND HELP", "BIG YIKES", "THIS IS FINE", "WALK IT OFF", "MAN DOWN", "CALL MOM", "FLATTENED", "EXTRA FRIED",
      "SYSTEM FAILURE", "TILT", "WHY THOUGH", "NOT GREAT", "PAIN",
    ],
  },
  // Only the queen gets one. Shown once it's taken.
  sacrifice: {
    good: [
      "QUEEN SAC", "OOOOOF", "ALL IN", "LEGENDARY", "NO FEAR", "GOODBYE QUEEN", "HOLY MOLY", "BIG BRAIN", "SHE'S GONE", "ROYAL GIFT",
      "GALAXY BRAIN", "BRILLIANT", "UNHINGED", "PURE COURAGE", "TRUST ME",
    ],
    bad: [
      "FREE QUEEN?", "A TRAP?", "SUSPICIOUS", "OH NO", "WHY THOUGH", "TOO EASY", "WHAT'S THE CATCH", "TOOK THE BAIT", "UH OH", "SCARY GIFT",
      "WAIT WHAT", "NOPE NOPE", "HMMMM", "OH NO, NO", "SOMETHING'S UP",
    ],
  },
  finish_him: {
    good: [
      "FINISH THEM", "END IT", "SMELL BLOOD", "KING HUNT", "GO GO GO", "CLOSE THE COFFIN", "NO ESCAPE", "THEY'RE COOKED", "LIGHTS OUT",
      "MATE IS COMING", "RELEASE THE HOUNDS", "SEAL THE DEAL", "DINNER IS SERVED", "IT'S OVER", "BRING IT HOME",
    ],
    bad: [
      "YOU'RE COOKED", "RUN", "UH OH", "SAY GOODBYE", "PANIC", "DOOMED", "HIDE THE KING", "STAND BACK", "ANY LAST WORDS", "ABANDON SHIP",
      "NOWHERE TO HIDE", "TOAST", "PRAY", "WRITE YOUR WILL", "STALL FOR TIME",
    ],
  },
  fatality: {
    good: [
      "FATALITY", "CHECKMATE", "FLAWLESS", "K.O.", "DESTROYED", "BOW DOWN", "KING SLAYER", "SIT DOWN", "EXTERMINATED", "OBLITERATED",
      "WINNER WINNER", "VAPORIZED", "THE END", "CROWN ACQUIRED", "ELECTROCUTED",
    ],
    bad: [
      "GAME OVER", "YOU DIED", "DETHRONED", "K.O.'D", "UNPLUGGED", "R.I.P.", "INSERT COIN", "CONTINUE?", "SKILL ISSUE", "DELETED",
      "BLUE SCREEN", "WELL THAT HAPPENED", "REST IN PIECES", "OUT OF ORDER", "FRIED",
    ],
  },
};

/** Small shouts that pop up where it happened. */
const SHOUTS: Partial<Record<EffectName, Told>> = {
  // A crack is credited to the side that can now punish it.
  crack: {
    good: [
      "BLUNDER!", "PUNISH IT!", "FREE STUFF!", "THEY SLIPPED!", "GIFT!", "GET 'EM!", "YOUR CHANCE!", "CHRISTMAS!", "THEY DID WHAT?!", "POUNCE!",
      "FREE LUNCH!", "WEAK SPOT!",
    ],
    bad: [
      "OOPS!", "UH-OH!", "YIKES!", "SHORTED!", "D'OH!", "BRUH!", "NOT THAT!", "UNDO! UNDO!", "MY FINGER SLIPPED!", "RUH-ROH!", "WHOOPSIE!",
      "REGRET!",
    ],
  },
  // An escape is credited to the side that blundered and got away with it.
  escaped: {
    good: ["ESCAPED!", "PHEW!", "GOT AWAY!", "DODGED IT!", "CLOSE ONE!", "NOT TODAY!", "LUCKY!", "SAVED!", "HOUDINI!", "OFF THE HOOK!"],
    bad: ["THEY ESCAPED!", "MISSED IT!", "SO CLOSE!", "WHIFF!", "BLEW IT!", "NOOO!", "THEY GOT AWAY!", "ARGH!", "AIRBALL!", "IT WAS THERE!"],
  },
  // Shown once it's taken, credited to the side that gave the material away.
  sacrifice: {
    good: ["SACRIFICE!", "BOLD!", "ALL IN!", "NO FEAR!", "FOR GLORY!", "BRAVE!", "SPICY!", "BIG BRAIN!", "WORTH IT!", "TRUST ME!", "OOOF!", "YOLO!"],
    bad: ["WAS IT A TRAP?!", "FREEBIE?!", "SUSPICIOUS!", "WHAT'S THE CATCH?", "TOOK THE BAIT!", "TOO GOOD?", "FREE? REALLY?", "TRAP?!", "SKETCHY!", "WHY?!", "UH OH...", "LOOKS FISHY!"],
  },
  pulse: {
    good: ["ZAP!", "BZZT!", "TAG!", "NICE!", "BOOP!", "YOINK!", "GOTCHA!", "SNACK!", "CRISPY!", "TASTY!", "MINE!", "SLICK!"],
    bad: ["OW!", "OUCH!", "HEY!", "ZAPPED!", "RUDE!", "OOF!", "ACK!", "STATIC!", "EXCUSE ME?!", "TINGLY!", "NOT COOL!", "EEK!"],
  },
  explosion: {
    good: [
      "KABLAM!", "SHOCKING!", "KA-ZAP!", "TOASTED 'EM!", "BOOM!", "KAPOW!", "GET WRECKED!", "SIZZLE!", "THUNDER!", "DIRECT HIT!", "CRITICAL HIT!",
      "SEND IT!", "HIGH VOLTAGE!", "BARBECUE!",
    ],
    bad: [
      "YOWCH!", "FRIED!", "MEDIC!", "THAT HURT!", "MY FACE!", "AAAAAH!", "SMOKE?!", "I'M HIT!", "MAYDAY!", "MY EYEBROWS!", "CRISPED!", "NOOOO!",
      "INSURANCE!", "HOT HOT HOT!",
    ],
  },
};

/** Small words for ordinary moves. The engine isn't asked, so keep them light: they mustn't hint at how good the move was. */
const QUIETS: Record<Quiet, Told> = {
  quiet: {
    good: ["NICE!", "SMOOTH!", "SNEAKY!", "CLEAN!", "COOL!", "EASY!", "FANCY!", "GROOVY!", "SLICK!", "CLASSY!", "STYLISH!", "OH YEAH!", "LET'S GO!", "WATCH THIS!"],
    bad: ["HMM!", "SUS!", "WATCH OUT!", "WHAT'S THAT?", "HERE THEY COME!", "STAY SHARP!", "INTERESTING!", "OH REALLY?", "WHAT'S THE PLAN?", "YOUR TURN!", "LOOK ALIVE!", "SUSPICIOUS!"],
  },
  capture: {
    good: ["YUM!", "CHOMP!", "GOT IT!", "YOINK!", "THANK YOU!", "MINE NOW!"],
    bad: ["BYE BYE!", "I LIKED THAT ONE!", "HEY, THAT'S MINE!", "GIVE IT BACK!", "SO LONG!", "RUDE!"],
  },
  check: {
    good: ["CHECK!", "KNOCK KNOCK!", "HELLO, KING!", "GOT YOU!"],
    bad: ["CHECK!", "PROTECT THE KING!", "WATCH YOUR KING!", "KING IN DANGER!"],
  },
  castle: {
    good: ["COZY!", "TUCKED IN!", "SAFE AND SOUND!", "HOME SWEET HOME!"],
    bad: ["THEY'RE HIDING!", "CHICKEN!", "NICE FORT!", "COME OUT!"],
  },
  promotion: {
    good: ["LEVEL UP!", "PROMOTED!", "ALL HAIL!", "POWER UP!"],
    bad: ["ANOTHER ONE?!", "NOT FAIR!", "OH GREAT!", "THAT'S CHEATING!"],
  },
};

/** Run along your edge of the board when a game ends without a checkmate. */
const ENDINGS: Partial<Record<EndReason, Told>> = {
  resign: {
    good: ["They rage quit", "White flag", "They ran away", "Smart choice", "Too scary", "They want their mommy", "Surrender accepted", "Unplugged themselves"],
    bad: ["Live to fight again", "Tactical retreat", "I had a thing anyway", "We don't talk about this", "Strategic nap", "Off to bed", "Rage quit", "Dignity intact"],
  },
  timeout: {
    good: ["Out of time", "Tick tock", "They fell asleep", "Beat the clock", "Too slow", "Time's up, pal", "Outrun by a clock", "Clock K.O."],
    bad: ["The clock got you", "Time flies", "Think faster", "You blinked", "Out of quarters", "Should have premoved", "The clock wins", "Zzzz"],
  },
};
/** How a game ended, after "You win" or "Draw". */
export const REASONS: Record<EndReason, string> = {
  checkmate: "by checkmate",
  timeout: "on time",
  resign: "by resignation",
  stalemate: "by stalemate",
  threefold: "by repetition",
  fifty: "by the 50-move rule",
  material: "by insufficient material",
  mission: "",
  aborted: "",
};

const DRAWS = ["Nobody wins", "Kiss and make up", "Call it even", "Both of you, go home", "Well, that was pointless", "Peace treaty", "Tie game", "Sparks fizzled"];

const COMBOS = ["DOUBLE", "TRIPLE", "SUPER", "HYPER", "MEGA", "ULTRA", "INSANE", "UNREAL"];

const HUNTS = ["FIND IT", "ONE MOVE WINS", "FIND THE KILL", "PUNISH IT", "MAKE THEM PAY", "DON'T MISS", "SPOT IT", "HUNT IT DOWN"];
const SOLVED = ["SOLVED!", "FOUND IT!", "NAILED IT!", "PUNISHED!"];

const BLUNDER_COMBOS: [Told, Told, Told] = [
  {
    good: ["AGAIN?!", "OMG!", "DOUBLE BLUNDER!", "THEY DID IT AGAIN!", "TWO IN A ROW!", "OMG, AGAIN!"],
    bad: ["NOT AGAIN!", "OMG NO!", "WHY?!", "NOOOO!", "OH NO, NO, NO!", "NOT AGAIN?!"],
  },
  {
    good: ["OMG NOT AGAIN!", "TRIPLE BLUNDER!", "HAT TRICK!", "IS THIS REAL?!", "THREE?!", "OMG OMG!"],
    bad: ["NOOOOOO!", "STOP IT!", "MAKE IT STOP!", "OMG WHY?!", "I CAN'T!", "WHY ME?!"],
  },
  {
    good: ["BLUNDER FRENZY!", "OMG OMG OMG!", "IT'S RAINING GIFTS!", "BLUNDER PARTY!", "UNBELIEVABLE!", "SOMEONE STOP THEM!"],
    bad: ["NOOOOOOOOO!", "SEND HELP!", "I GIVE UP!", "UNPLUG ME!", "WHAT IS HAPPENING?!", "MAKE IT STOP!!"],
  },
];

const CRITTERS: Record<Critter, Told> = {
  hog: {
    good: ["HOG OF WAR!", "OINK!", "HOG WILD!", "PIGGY'S IN!", "SQUEAL!", "HOG ON THE LOOSE!"],
    bad: ["HOG IN THE HOUSE!", "OINK?!", "GET THAT PIG OUT!", "PIG ALERT!", "LOOSE HOG!", "WHO LET THE PIG IN?!"],
  },
  pigs: {
    good: ["HOGS OF WAR!", "PIGS ON THE 7TH!", "WHEN PIGS FLY!", "DOUBLE OINK!", "PIG PILE!", "SQUEAL SQUEAL!"],
    bad: ["TWO PIGS?!", "STAMPEDE!", "PIGS EVERYWHERE!", "OINK OINK NO!", "HOG STAMPEDE!", "BACON BRIGADE!"],
  },
  octopus: {
    good: ["OCTOPUS!", "RELEASE THE KRAKEN!", "TENTACLES!", "EIGHT ARMS!", "INK 'EM!", "SUCKERS!"],
    bad: ["OCTOPUS?!", "KRAKEN!", "TENTACLES?!", "GET IT OFF ME!", "SO MANY ARMS!", "SLIMY!"],
  },
};

const CLEAN: Phrasebook = {
  quiet: QUIETS, banners: BANNERS, shouts: SHOUTS, endings: ENDINGS, draws: DRAWS, combos: COMBOS, overflow: "BROKEN!", hunts: HUNTS, solved: SOLVED,
  blunderCombos: BLUNDER_COMBOS, critters: CRITTERS,
};
const book = () => (isProfane() ? PROFANE : CLEAN);

export const comboWord = (count: number) => book().combos[count - 2] ?? book().overflow;

const lastFrom = new WeakMap<string[], string>();
/** A random line, never the same one twice running. */
function say(lines: string[]): string {
  const fresh = lines.filter((line) => line !== lastFrom.get(lines));
  const line = fresh[Math.floor(Math.random() * fresh.length)];
  lastFrom.set(lines, line);
  return line;
}

/** `viewer` is the side being played, or null for someone watching. */
const told = (phrases: Told | undefined, side: Color, viewer: Color | null) =>
  phrases ? say(phrases[viewer && viewer !== side ? "bad" : "good"]) : null;
export const bannerFor = (effect: EffectName, side: Color, viewer: Color | null) => told(book().banners[effect], side, viewer);
export const shoutFor = (effect: EffectName, side: Color, viewer: Color | null) => told(book().shouts[effect], side, viewer);
export const huntLine = () => say(book().hunts);
export const blunderComboFor = (count: number, side: Color, viewer: Color | null) =>
  told(book().blunderCombos[Math.min(count, 4) - 2], side, viewer)!;
export const critterLine = (critter: Critter, side: Color, viewer: Color | null) => told(book().critters[critter], side, viewer)!;
export const solvedLine = () => say(book().solved);
export const quietFor = (kind: Quiet, side: Color, viewer: Color | null) => told(book().quiet[kind], side, viewer)!;
export function endingFor({ winner, reason }: GameResult, viewer: Color | null) {
  if (winner) return told(book().endings[reason], winner, viewer);
  return reason === "aborted" ? null : say(book().draws);
}

/**
 * Nods to famous chess moments and the people who made them famous, never named. Everyone sees the same words.
 * The Bongcloud and en passant have badges with headlines of their own.
 */
export type Nod = "rook" | "queen" | "b4" | "stafford" | "c4" | "f6";
/** Full-size banners. The rest are shouts over the square. */
export const BANNER_NODS: Nod[] = ["rook", "queen", "b4", "stafford"];
const NODS: Record<Nod, string[]> = {
  // A rook sacrifice, once it's taken.
  rook: ["THE ROOOOOK", "THE ROOOOOOOK"],
  // Now and then for a queen sacrifice, once it's taken.
  queen: ["OH NO, MY QUEEN"],
  // The Evans Gambit.
  b4: ["B4!!", "PAWN TO B4", "ALWAYS B4"],
  stafford: ["OH NO, MY PAWN"],
  // A pawn landing on c4.
  c4: ["C4!", "KABOOM!", "FIRE IN THE HOLE!"],
  // Black's f-pawn, one step.
  f6: ["NEVER PLAY F6!"],
};
export const nodLine = (nod: Nod) => (NODS[nod].length > 1 ? say(NODS[nod]) : NODS[nod][0]);
/** The nod for an opening the game just reached, by its name. */
export function openingNod(name: string): Nod | null {
  if (name.includes("Evans Gambit")) return "b4";
  return name.includes("Stafford Gambit") ? "stafford" : null;
}
