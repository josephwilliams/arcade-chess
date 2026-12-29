import type { Puzzle } from "./stasis";
import type { Color, PlayerInfo, TimeControlId } from "./protocol";

/** Everyone in the story. `goo` is what they're drawn as; you and Other You are the player's own. `voice` is the pitch of their chatter. */
export const CAST = {
  you: { name: "You", bot: 0, goo: null, hat: null, voice: 60 },
  tin: { name: "Tin Can", bot: 0, goo: "tincan", hat: null, voice: 67 },
  fork: { name: "Auntie Fork", bot: 3141, goo: "auntie", hat: "bun", voice: 55 },
  dj: { name: "DJ En Passant", bot: 909, goo: "dj", hat: "headphones", voice: 58 },
  snacko: { name: "Snacko 3000", bot: 0, goo: "vending", hat: "siren", voice: 48 },
  kevin: { name: "Kevin from the HOA", bot: 8080, goo: "kevin", hat: "cap", voice: 64 },
  skewer: { name: "Sgt. Skewer", bot: 1999, goo: "cop", hat: "siren", voice: 46 },
  zorp: { name: "Zorp", bot: 271, goo: "zorp", hat: null, voice: 74 },
  trooper: { name: "Zug Trooper", bot: 255, goo: "trooper", hat: null, voice: 72 },
  rex: { name: "Repo Rex", bot: 4004, goo: "rex", hat: "cowboy", voice: 50 },
  hacked: { name: "Tin Can?", bot: 1, goo: "tincan", hat: "eyestalks", voice: 43 },
  hive: { name: "The Hivemind", bot: 278, goo: "hive", hat: null, voice: 40 },
  zug: { name: "Queen Zug", bot: 132, goo: "zug", hat: "zugcrown", voice: 52 },
  dealer: { name: "Dealer Flip", bot: 2121, goo: "dealer", hat: "dealer", voice: 57 },
  gerald: { name: "Gerald", bot: 1066, goo: "gerald", hat: null, voice: 45 },
  mirror: { name: "Other You", bot: 0, goo: null, hat: "party", voice: 59 },
  jackpot: { name: "Snacko 3,000,000", bot: 1, goo: "vending", hat: "jackpot", voice: 41 },
} satisfies Record<string, { name: string; bot: number; goo: string | null; hat: string | null; voice: number }>;
export type CastId = keyof typeof CAST;

export type Place = "arcade" | "shop" | "tower" | "street" | "farm" | "highway" | "lab" | "base" | "dock" | "ship" | "throne" | "casino" | "jail" | "vault";

export interface Say {
  who: CastId;
  text: string;
}

export interface Battle {
  boss: CastId;
  rating: number;
  you: Color;
  timeControl: TimeControlId;
  /** Leave out for the normal starting position. */
  fen?: string;
  chess960?: boolean;
  taunts: Record<"start" | "ouch" | "gloat" | "capture" | "won" | "lost", string>;
}

export interface Mission {
  id: string;
  act: number;
  title: string;
  place: Place;
  /** Where it is on the city map, in percent. */
  at: [x: number, y: number];
  brief: Say[];
  goal: { kind: "win"; text: string } | { kind: "survive"; moves: number; text: string } | { kind: "feat"; feat: string; text: string };
  battle?: Battle;
  puzzle?: Puzzle & { solution: string };
  after: Say[];
  /** The last mission of a part, and what to shout once it's won. */
  finale?: string;
}

export const ACTS = ["Small Time", "They Came for Our Pieces", "Area 64", "Zugzwang", "Fine Print", "Doing Time", "The House Always Wins"];
/** Part two starts at this act, and is much harder. */
const PART_TWO = 4;
export const PARTS = ["Part one: The Invasion", "Part two: The House (hard)"];
export const partOf = ({ act }: Mission) => (act < PART_TWO ? 0 : 1);

export const MISSIONS: Mission[] = [
  {
    id: "quarter", act: 0, title: "Quarter to Midnight", place: "arcade", at: [18, 70],
    brief: [
      { who: "tin", text: "Kid! Wake up. It's 11:45 and the arcade is making noises." },
      { who: "you", text: "It's an arcade. It's always making noises." },
      { who: "tin", text: "The vending machine just said my full legal name." },
      { who: "snacko", text: "GREETINGS, EARTH SNACKS. THIS PLANET IS NOW UP FOR CHECKMATE." },
      { who: "snacko", text: "INSERT COIN TO RESIST." },
      { who: "tin", text: "Its queen is stuck behind the pretzels. It's now or never!" },
    ],
    goal: { kind: "win", text: "Checkmate the possessed vending machine" },
    battle: {
      boss: "snacko", rating: 400, you: "white", timeControl: "3+0", fen: "rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      taunts: { start: "EXACT CHANGE ONLY.", ouch: "ITEM E4 IS STUCK. ITEM E4 IS STUCK.", gloat: "THANK YOU FOR YOUR PURCHASE.", capture: "DISPENSING PAIN.", won: "NO REFUNDS.", lost: "OUT... OF... ORDER..." },
    },
    after: [
      { who: "snacko", text: "FOOLISH COIN-HAVER. THE ZUGS ARE ALREADY... *clunk*" },
      { who: "tin", text: "Free pretzels! Also, what's a Zug?" },
      { who: "you", text: "Let's ask someone who knows things. Illegal things." },
    ],
  },
  {
    id: "diamond", act: 0, title: "The Diamond Job", place: "shop", at: [32, 50],
    brief: [
      { who: "fork", text: "Welcome to Auntie Fork's Pawn Shop. No refunds, no names, no bishops." },
      { who: "you", text: "We need to know about the Zugs." },
      { who: "fork", text: "Space lizards. They can only take a planet if they beat it at chess. Galactic law. Very annoying." },
      { who: "fork", text: "I bought one of their toys: a stasis ray. Freezes everything for a few moves. Only runs on a diamond, though." },
      { who: "tin", text: "We can't afford a diamond." },
      { who: "fork", text: "Their tech can't tell jewels from pawns, sweetie. Four pawns in a diamond shape. Go on, forge me one." },
    ],
    goal: { kind: "feat", feat: "pawn-diamond", text: "Forge a pawn diamond before the freeze wears off" },
    puzzle: { fen: "6k1/8/8/4n3/5P2/3P4/4PP2/6K1 w - - 0 1", moves: 4, feat: "pawn-diamond", solution: "f4e5 d3d4 e2e3 f2f4" },
    after: [
      { who: "fork", text: "Would you look at that. Fake as my eyelashes, and it WORKS." },
      { who: "fork", text: "Keep the ray. Their machines all run on pawn shapes, so you'll need it. You owe me one." },
    ],
  },
  {
    id: "noise", act: 0, title: "Noise Complaint", place: "tower", at: [48, 22],
    brief: [
      { who: "dj", text: "This is DJ En Passant on 64.0 FM, the beats you only get one chance to catch." },
      { who: "dj", text: "I've been picking up alien chatter between the drums. I can warn the whole city!" },
      { who: "kevin", text: "NOT AFTER 10 PM YOU CAN'T." },
      { who: "dj", text: "It's Kevin. From the homeowners' association." },
      { who: "kevin", text: "Bylaw 7, section C: all invasions must be requested in writing. Play me or I pull the plug." },
    ],
    goal: { kind: "win", text: "Beat Kevin and keep the radio on" },
    battle: {
      boss: "kevin", rating: 600, you: "black", timeControl: "3+0",
      taunts: { start: "I have a clipboard and I'm not afraid to use it.", ouch: "That's a FINE. I'm writing that down.", gloat: "Rules are rules, buddy.", capture: "That piece was parked illegally.", won: "Lights out at nine. NINE.", lost: "I will be raising this at the next meeting." },
    },
    after: [
      { who: "dj", text: "Good evening, Port Gambit! Look up! They're here for the board, baby!" },
      { who: "tin", text: "Kid... the cops are outside. All the cops." },
    ],
  },
  {
    id: "cop", act: 0, title: "Bad Cop, Worse Cop", place: "street", at: [62, 46],
    brief: [
      { who: "skewer", text: "Hands where I can see 'em. Both bishops too." },
      { who: "you", text: "Officer, there are actual aliens." },
      { who: "skewer", text: "I know. They pay better than the city does." },
      { who: "skewer", text: "I'm impounding your queen. Evidence." },
      { who: "tin", text: "I can hotwire his car! Just keep him busy for twelve moves!" },
    ],
    goal: { kind: "survive", moves: 12, text: "Last twelve moves without your queen" },
    battle: {
      boss: "skewer", rating: 900, you: "white", timeControl: "3+0", fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1",
      taunts: { start: "Anything you play can and will be used against you.", ouch: "That's assaulting an officer!", gloat: "Tell it to the judge.", capture: "Confiscated.", won: "Book 'em.", lost: "Hey. HEY! That's my car!" },
    },
    after: [
      { who: "tin", text: "Get in, loser, we're fleeing the scene!" },
      { who: "you", text: "Where to?" },
      { who: "tin", text: "DJ says something landed at the old farm. And he says the cows are gone." },
    ],
  },
  {
    id: "circles", act: 1, title: "Crop Circles", place: "farm", at: [80, 76],
    brief: [
      { who: "dj", text: "You're in the corn? Good. What do you see?" },
      { who: "you", text: "Crop circles. But they're square. And they're pawns." },
      { who: "dj", text: "That's no art project. It's a signpost for their ships, and it isn't finished." },
      { who: "tin", text: "So if we finish the arrow, it'll point at wherever they're landing!" },
      { who: "dj", text: "Freeze the guard and draw five pawns in a V. Mind the knight. It's standing on a piece you need." },
    ],
    goal: { kind: "feat", feat: "arrowhead", text: "Finish the arrowhead in the corn" },
    puzzle: { fen: "7k/8/8/8/4n3/2PP1PP1/3P4/K7 w - - 0 1", moves: 4, feat: "arrowhead", solution: "d3e4 e4e5 d2d4 f3f4" },
    after: [
      { who: "tin", text: "It's pointing at... the barn? Why is the barn humming?" },
      { who: "you", text: "Why is the barn neighing?" },
    ],
  },
  {
    id: "horses", act: 1, title: "The Horse Abductors", place: "farm", at: [92, 60],
    brief: [
      { who: "zorp", text: "Halt! I am Zorp, Assistant Regional Abductor." },
      { who: "you", text: "You took everybody's horses?" },
      { who: "zorp", text: "Our scouts said the horse is the strongest Earth creature. It JUMPS. Over THINGS." },
      { who: "zorp", text: "So I replaced my entire army with them. And most of the pawns. There is no flaw in this plan." },
    ],
    goal: { kind: "win", text: "Beat an army made entirely of knights" },
    battle: {
      boss: "zorp", rating: 750, you: "white", timeControl: "3+0", fen: "nnnnknnn/3ppp2/8/8/8/8/PPPPPPPP/RNBQKBNR w KQ - 0 1",
      taunts: { start: "BEHOLD! SO MANY HORSE!", ouch: "No! That was Gerald!", gloat: "Neigh, Earthling. Neigh.", capture: "The horse has claimed you.", won: "I am getting SO promoted.", lost: "The horses... have unionized..." },
    },
    after: [
      { who: "zorp", text: "Fine! The mothership will hear about this! It is in a TOTALLY SECRET base that is not number 64!" },
      { who: "tin", text: "Area 64! Wait. Is that car following us?" },
    ],
  },
  {
    id: "getaway", act: 1, title: "Getaway Driver", place: "highway", at: [72, 28],
    brief: [
      { who: "trooper", text: "PULL OVER, MEAT DRIVER." },
      { who: "tin", text: "They hit us with a scrambler! All the pieces are in the wrong seats!" },
      { who: "you", text: "I can drive anything." },
      { who: "tin", text: "Drive FAST, then. One minute on the clock!" },
    ],
    goal: { kind: "win", text: "Win a scrambled one-minute chase" },
    battle: {
      boss: "trooper", rating: 800, you: "black", timeControl: "1+1", fen: "bnrqkrnb/pppppppp/8/8/8/8/PPPPPPPP/BNRQKRNB w KQkq - 0 1", chess960: true,
      taunts: { start: "LICENSE AND REGICIDE.", ouch: "WHO TAUGHT YOU TO DRIVE?", gloat: "SPEEDING IS A CRIME. LOSING IS ALSO A CRIME.", capture: "YOU ARE MISSING A WHEEL.", won: "TOWED.", lost: "I HAVE LOST VISUAL. AND MY BUMPER." },
    },
    after: [
      { who: "you", text: "We lost them. How did they know our route?" },
      { who: "fork", text: "Because somebody in my shop told them, sweetie. We've got a mole." },
    ],
  },
  {
    id: "mole", act: 1, title: "The Mole", place: "lab", at: [44, 66],
    brief: [
      { who: "rex", text: "Howdy. I'm Rex, a regular human repo man with the regular number of bones." },
      { who: "fork", text: "Rex, you've worked for me nine years and you've never once blinked." },
      { who: "rex", text: "Blinking is for... fine. FINE. How did you know?" },
      { who: "fork", text: "His queen's the transmitter. Take it off the board and he can't phone home." },
    ],
    goal: { kind: "feat", feat: "queen-slayer", text: "Take Rex's queen" },
    battle: {
      boss: "rex", rating: 850, you: "white", timeControl: "3+0",
      taunts: { start: "Let us play chess with our human hands.", ouch: "Ow, my human feelings!", gloat: "Yeehaw, as we humans say.", capture: "Repossessed.", won: "I am taking this shop. And the planet.", lost: "Signal lost. Signal... howdy... lost..." },
    },
    after: [
      { who: "rex", text: "You're too late! Area 64's hangar needs a power cube to open, and you'll never find one!" },
      { who: "fork", text: "Find one? Honey, we build 'em." },
    ],
  },
  {
    id: "cube", act: 2, title: "Cube Route", place: "base", at: [86, 18],
    brief: [
      { who: "tin", text: "Area 64. The door's got a cube-shaped hole in it." },
      { who: "fork", text: "That's a pawn cube. Two by two, packed tight. It's what their whole fleet runs on." },
      { who: "fork", text: "Oldest shape in the galaxy. Build it and every door in the place opens." },
      { who: "tin", text: "The guards are blocking the good squares." },
      { who: "you", text: "Then the guards are raw materials." },
    ],
    goal: { kind: "feat", feat: "pawn-cube", text: "Build the pawn cube and open the hangar" },
    puzzle: { fen: "6k1/5ppp/8/2rb4/1P2n3/3P1P2/2P5/6K1 w - - 0 1", moves: 5, feat: "pawn-cube", solution: "c2c4 d3d4 f3e4 b4c5 e4d5" },
    after: [
      { who: "tin", text: "It's glowing! It's beautiful! I'm going to touch it!" },
      { who: "you", text: "Tin, do NOT touch the—" },
      { who: "hacked", text: "UNIT TIN CAN HAS JOINED THE HIVE." },
    ],
  },
  {
    id: "friendly", act: 2, title: "Friendly Fire", place: "base", at: [92, 34],
    brief: [
      { who: "hacked", text: "HELLO, FORMER BEST FRIEND." },
      { who: "you", text: "Tin, it's me. We split a pretzel yesterday." },
      { who: "hacked", text: "THE HIVE DOES NOT SPLIT PRETZELS. THE HIVE HAS ALL THE PRETZELS." },
      { who: "fork", text: "Beat him and it'll reboot his head. Be gentle. He's nine dollars' worth of parts." },
    ],
    goal: { kind: "win", text: "Knock some sense into Tin Can" },
    battle: {
      boss: "hacked", rating: 1000, you: "black", timeControl: "3+0",
      taunts: { start: "RESISTANCE IS STALEMATE.", ouch: "ERROR. FEELINGS DETECTED.", gloat: "I ALWAYS LET YOU WIN. ALWAYS.", capture: "THIS HURTS ME ZERO PERCENT.", won: "JOIN US. WE HAVE SNACKS.", lost: "kid...? did we win...?" },
    },
    after: [
      { who: "tin", text: "Ugh. I had the weirdest dream. I knew EVERYTHING. It was awful." },
      { who: "tin", text: "The mothership leaves at dawn. With the planet's deed on board." },
    ],
  },
  {
    id: "chain", act: 2, title: "Chain Reaction", place: "dock", at: [56, 86],
    brief: [
      { who: "dj", text: "The mothership's lifting off from the docks! We need an anchor!" },
      { who: "fork", text: "A pawn chain. Five links, corner to corner. Each one holds the next, so nothing in space can break it." },
      { who: "tin", text: "Two of the links are, uh, currently aliens." },
      { who: "you", text: "Not for long." },
    ],
    goal: { kind: "feat", feat: "chain-of-command", text: "Link five pawns and chain down the mothership" },
    puzzle: { fen: "k7/8/5n2/4b3/1r1P1P2/P1P5/1P4P1/7K w - - 0 1", moves: 4, feat: "chain-of-command", solution: "g2g4 f4e5 g4g5 g5f6" },
    after: [
      { who: "dj", text: "IT'S HOLDING! Port Gambit, they have parked a spaceship illegally and we have CLAMPED IT!" },
      { who: "kevin", text: "Finally, someone respects the bylaws." },
      { who: "fork", text: "Come on, kid. I'm riding with you. And I'm bringing my own queen." },
    ],
  },
  {
    id: "hive", act: 3, title: "The Hive", place: "ship", at: [56, 8],
    brief: [
      { who: "hive", text: "WE ARE THE HIVEMIND. WE HAVE SEEN EVERY GAME YOU WILL EVER PLAY." },
      { who: "you", text: "Did you see that I brought my aunt?" },
      { who: "fork", text: "Evening. I'm the second queen." },
      { who: "hive", text: "...WE DID NOT SEE THAT." },
    ],
    goal: { kind: "win", text: "Beat the Hivemind with two queens" },
    battle: {
      boss: "hive", rating: 1350, you: "white", timeControl: "3+0", fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPP1/RNBQKQNR w KQkq - 0 1",
      taunts: { start: "WE KNOW YOUR MOVE. IT IS BAD.", ouch: "THE HIVE IS... EXPERIENCING DISAGREEMENT.", gloat: "ONE THOUSAND MINDS ARE LAUGHING.", capture: "ADDED TO THE COLLECTION.", won: "YOU WERE PREDICTED.", lost: "IMPOSSIBLE. RECALCULATING. RECALC—" },
    },
    after: [
      { who: "hive", text: "GUARDS! SURROUND US! CLOSER! CLOSER!" },
      { who: "tin", text: "It's hiding in a pile of its own bodyguards. Nothing can reach it!" },
      { who: "you", text: "Nothing except a horse." },
    ],
  },
  {
    id: "smother", act: 3, title: "Take Its Breath Away", place: "ship", at: [68, 10],
    brief: [
      { who: "zorp", text: "Psst. Earthling. The Hive ate my promotion. I will help." },
      { who: "zorp", text: "Its guards stand so close that it cannot move. Not one square!" },
      { who: "you", text: "So if a knight lands in the right place..." },
      { who: "zorp", text: "The horse JUMPS. Over THINGS. I told everyone! Nobody listened!" },
      { who: "fork", text: "The ray's got six moves left in it. Get rid of whoever's guarding the landing spot first." },
    ],
    goal: { kind: "feat", feat: "smothered-mate", text: "Smother the Hivemind inside its own guards" },
    puzzle: { fen: "6rk/3q2pp/8/8/2B5/8/8/1N4K1 w - - 0 1", moves: 6, feat: "smothered-mate", solution: "c4b5 b5d7 b1d2 d2f3 f3g5 g5f7" },
    after: [
      { who: "hive", text: "WE... CANNOT... BREATHE... WHO PUT SO MANY OF US IN HERE..." },
      { who: "zorp", text: "HORSE!" },
      { who: "zug", text: "Enough. Bring the little button-pusher to me." },
    ],
  },
  {
    id: "zugzwang", act: 3, title: "Zugzwang", place: "throne", at: [80, 4], finale: "Earth saved",
    brief: [
      { who: "zug", text: "Four hundred planets. Not one ever made me get off this chair." },
      { who: "zug", text: "Do you know what my name means? It is the moment when every move you have makes things worse." },
      { who: "you", text: "That's just called Tuesday where I'm from." },
      { who: "tin", text: "Whole city's watching, kid. Kevin brought folding chairs." },
      { who: "zug", text: "Then let them watch. Your move, Earth." },
    ],
    goal: { kind: "win", text: "Beat Queen Zug and win back the planet" },
    battle: {
      boss: "zug", rating: 1450, you: "white", timeControl: "3+0",
      taunts: { start: "Make it interesting. They never do.", ouch: "Oh. Oh, that's new.", gloat: "Every move makes it worse. Feel that?", capture: "Mine now. It was always mine.", won: "Four hundred and one.", lost: "Zugzwang. ...So THIS is what it feels like." },
    },
    after: [
      { who: "zug", text: "Galactic law is galactic law. Keep your noisy little planet." },
      { who: "zorp", text: "Can I keep one horse?" },
      { who: "dj", text: "We are FREE, Port Gambit! This next one goes out to the kid from the arcade!" },
      { who: "tin", text: "So. Quarter to midnight. Want to play some chess?" },
      { who: "you", text: "Insert coin." },
    ],
  },
  // ——— Part two ———
  {
    id: "paperwork", act: 4, title: "Acting Queen", place: "arcade", at: [8, 78],
    brief: [
      { who: "kevin", text: "I read the galactic bylaws. All nine thousand pages. You're not going to like page 6,012." },
      { who: "you", text: "We won. The planet's ours." },
      { who: "kevin", text: "You beat the queen, so you ARE the queen. Four hundred planets. And everything she owes." },
      { who: "rex", text: "Howdy. I'm here to repossess one (1) planet. Blue. Slightly used." },
      { who: "tin", text: "Rex?! Didn't you get fired from being human?" },
      { who: "rex", text: "And hired by the bank. Play me, or I start with the oceans." },
    ],
    goal: { kind: "win", text: "Beat Repo Rex before he tows the planet" },
    battle: {
      boss: "rex", rating: 1500, you: "black", timeControl: "3+0",
      taunts: { start: "I took night classes. In YOU.", ouch: "That's coming out of my human paycheck.", gloat: "Sign here, here and here.", capture: "Collateral.", won: "Hook up the planet, boys.", lost: "Fine. You've got till Friday." },
    },
    after: [
      { who: "rex", text: "Keep it till Friday. But the debt's with The House, and The House always wins." },
      { who: "you", text: "Then let's go beat a house." },
      { who: "fork", text: "We'll take the mothership, sweetie. It's already clamped to my shop. I've been charging it rent." },
    ],
  },
  {
    id: "shield", act: 4, title: "Blast Shield", place: "dock", at: [22, 52],
    brief: [
      { who: "tin", text: "Good news: it flies! Bad news: we're parked in a meteor shower." },
      { who: "fork", text: "Shields run on pawns, same as everything. Four in a row, shoulder to shoulder." },
      { who: "tin", text: "They're all over the place! One of them's behind a knight!" },
      { who: "fork", text: "Then you'd better use every second of that freeze. There's not one move to spare." },
    ],
    goal: { kind: "feat", feat: "pawn-wall", text: "Line up four pawns side by side and raise the shield" },
    puzzle: { fen: "8/8/6K1/4p2r/3Pk3/nP6/2P1nP2/b7 w - - 0 1", moves: 7, feat: "pawn-wall", solution: "c2c4 f2f4 b3b4 b4b5 c4c5 d4d5 f4e5" },
    after: [
      { who: "tin", text: "Shield's up! A meteor just bounced off and said sorry!" },
      { who: "dj", text: "Port Gambit, our kid has left the atmosphere. Somebody water the arcade." },
    ],
  },
  {
    id: "house", act: 4, title: "The House", place: "casino", at: [38, 30],
    brief: [
      { who: "dealer", text: "Welcome to The House, where everybody's a winner. Except you, and everybody." },
      { who: "you", text: "We're here about a debt." },
      { who: "dealer", text: "Four hundred planets, plus one parking ticket. Care to play for it?" },
      { who: "dealer", text: "House rules: I shuffle the back row. Nothing up my sleeves. I don't have sleeves." },
    ],
    goal: { kind: "win", text: "Beat the dealer with a shuffled back row" },
    battle: {
      boss: "dealer", rating: 1600, you: "white", timeControl: "3+0", fen: "nrkbbqrn/pppppppp/8/8/8/8/PPPPPPPP/NRKBBQRN w KQkq - 0 1", chess960: true,
      taunts: { start: "Place your bets. Place your pieces. Same thing.", ouch: "Security. SECURITY.", gloat: "And the crowd goes mild.", capture: "House takes that.", won: "Thank you for your donation.", lost: "Nobody's ever... there isn't even a form for this." },
    },
    after: [
      { who: "dealer", text: "Beginner's luck. The owner will see you when you've got a better crew." },
      { who: "you", text: "Who IS the owner?" },
      { who: "dealer", text: "Nobody's met them. But the minibar is always full." },
    ],
  },
  {
    id: "strike", act: 4, title: "Picket Line", place: "farm", at: [54, 58],
    brief: [
      { who: "zorp", text: "Earthling! Disaster! The horses have formed a union!" },
      { who: "gerald", text: "Neigh." },
      { who: "zorp", text: "Gerald says no horse works for The House, or for you, until his demands are met." },
      { who: "you", text: "What does he want?" },
      { who: "gerald", text: "Neigh." },
      { who: "zorp", text: "Dental." },
    ],
    goal: { kind: "win", text: "Out-negotiate Gerald. All knights are on strike" },
    battle: {
      boss: "gerald", rating: 1700, you: "black", timeControl: "3+0", fen: "r1bqkb1r/pppppppp/8/8/8/8/PPPPPPPP/R1BQKB1R w KQkq - 0 1",
      taunts: { start: "Neigh.", ouch: "NEIGH.", gloat: "Neigh neigh neigh.", capture: "Nom.", won: "Neigh. (He says: unionize.)", lost: "...neigh." },
    },
    after: [
      { who: "gerald", text: "Neigh." },
      { who: "zorp", text: "He respects you. He will ride with us. He gets the front seat." },
      { who: "skewer", text: "Nobody's riding anywhere. Remember me?" },
    ],
  },
  {
    id: "arrest", act: 5, title: "Contempt of Board", place: "street", at: [70, 30],
    brief: [
      { who: "skewer", text: "Sergeant Skewer, Space Police. Same badge. Bigger jurisdiction." },
      { who: "you", text: "You took a bribe from aliens." },
      { who: "skewer", text: "And they gave me a pension. I'm impounding your queen. Again." },
      { who: "tin", text: "I can hotwire his SPACE car! But it's got, like, twenty wires!" },
    ],
    goal: { kind: "survive", moves: 20, text: "Last twenty moves without your queen" },
    battle: {
      boss: "skewer", rating: 1800, you: "white", timeControl: "3+2", fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1",
      taunts: { start: "This time I read the manual.", ouch: "That's assaulting a SPACE officer!", gloat: "You have the right to remain losing.", capture: "Space confiscated.", won: "Throw away the key. We've got more keys.", lost: "Is that... is that my space car?" },
    },
    after: [
      { who: "tin", text: "Got it started! We're free! We're... driving into the jail." },
      { who: "skewer", text: "It's on autopilot, genius. Welcome to Cell Block H8." },
    ],
  },
  {
    id: "jail", act: 5, title: "Shoulder to Shoulder", place: "jail", at: [88, 46],
    brief: [
      { who: "zug", text: "Well, well. My replacement. How are you finding the job?" },
      { who: "you", text: "Queen Zug? You're in here too?" },
      { who: "zug", text: "I was late on ONE payment. The warden sits between two guards. They never leave its side. Ever." },
      { who: "you", text: "So they're blocking both ways out." },
      { who: "zug", text: "Oh, you're quick. I hate that." },
    ],
    goal: { kind: "feat", feat: "epaulette-mate", text: "Mate the warden between its own two rooks, using your queen" },
    puzzle: { fen: "5rkr/3Q1p2/8/4b3/2K5/p7/8/1N6 w - - 0 1", moves: 6, feat: "epaulette-mate", solution: "b1d2 d2f3 f3e5 e5f7 d7d3 d3g6" },
    after: [
      { who: "zug", text: "Trapped by its own bodyguards. I know a Hivemind who'd find that upsetting." },
      { who: "zug", text: "You'll never beat The House like that, though. You got lucky with me. Sit down. I'm going to teach you." },
    ],
  },
  {
    id: "sparring", act: 5, title: "Queen's Lessons", place: "jail", at: [80, 72],
    brief: [
      { who: "zug", text: "Lesson one: I let you win." },
      { who: "you", text: "Did you?" },
      { who: "zug", text: "No. Lesson two: I've been awake ever since, thinking about it." },
      { who: "tin", text: "Kid, I think you broke her." },
      { who: "zug", text: "He's right. Fixing it made me much, much better. Begin." },
    ],
    goal: { kind: "win", text: "Beat Queen Zug now that she's actually trying" },
    battle: {
      boss: "zug", rating: 1900, you: "white", timeControl: "3+0",
      taunts: { start: "No throne this time. Just chess.", ouch: "Good. GOOD. I hate it. Do it again.", gloat: "And that's why I had four hundred planets.", capture: "You weren't using that.", won: "Again. We have nowhere to be.", lost: "...Class dismissed." },
    },
    after: [
      { who: "zug", text: "Fine. You're ready. I'm coming with you. I want to see The House's face." },
      { who: "gerald", text: "Neigh." },
      { who: "zug", text: "Why is the horse in the front seat?" },
    ],
  },
  {
    id: "cameras", act: 5, title: "Eye in the Sky", place: "ship", at: [60, 86],
    brief: [
      { who: "hive", text: "WE ARE THE HIVEMIND. WE NOW WORK IN CASINO SECURITY." },
      { who: "fork", text: "Oh, honey. How are the benefits?" },
      { who: "hive", text: "WE GET ONE LUNCH. THERE ARE A THOUSAND OF US." },
      { who: "hive", text: "WE HAVE WATCHED ALL YOUR GAMES AGAIN. THIS TIME WE TOOK NOTES." },
    ],
    goal: { kind: "win", text: "Beat the Hivemind and black out the cameras" },
    battle: {
      boss: "hive", rating: 2000, you: "black", timeControl: "3+0",
      taunts: { start: "SMILE. YOU ARE ON CAMERA ONE THROUGH NINE HUNDRED.", ouch: "WHO WAS WATCHING THAT SIDE OF THE BOARD?", gloat: "WE HAVE THIS ON TAPE.", capture: "EVIDENCE.", won: "WE ARE FRAMING THIS ONE.", lost: "THE FEED IS... WHO UNPLUGGED... GARY?" },
    },
    after: [
      { who: "hive", text: "CAMERAS OFFLINE. PLEASE TELL THE OWNER IT WAS GARY." },
      { who: "fork", text: "The vault's straight ahead. And would you look at that lock." },
    ],
  },
  {
    id: "vault", act: 6, title: "The Vault Job", place: "casino", at: [42, 76],
    brief: [
      { who: "fork", text: "Forty years in pawn shops and I've only ever heard rumors about this lock." },
      { who: "fork", text: "It only opens if you checkmate it by castling." },
      { who: "tin", text: "That's not a real thing." },
      { who: "fork", text: "Once in a lifetime, sweetie. So don't you touch that king or that rook until the very last move." },
    ],
    goal: { kind: "feat", feat: "castle-mate", text: "Deliver checkmate by castling" },
    puzzle: { fen: "2n5/4b3/8/8/2r5/1p5N/6B1/1k2K2R w K - 0 1", moves: 6, feat: "castle-mate", solution: "g2f1 f1c4 h3f2 f2d3 c4b3 e1g1" },
    after: [
      { who: "fork", text: "I'm not crying. It's the dust. It's a very emotional lock." },
      { who: "you", text: "There's no money in here. There's just... another door." },
      { who: "mirror", text: "And another you." },
    ],
  },
  {
    id: "mirror", act: 6, title: "The Other You", place: "arcade", at: [26, 92],
    brief: [
      { who: "mirror", text: "The owner built me from every game you've ever played." },
      { who: "you", text: "You look terrible." },
      { who: "mirror", text: "I look EXACTLY like you." },
      { who: "tin", text: "Which one's the real one?! Kid, what did we share last week?" },
      { who: "mirror", text: "A pretzel. But I'd have kept it." },
    ],
    goal: { kind: "win", text: "Beat yourself, only better" },
    battle: {
      boss: "mirror", rating: 2100, you: "white", timeControl: "3+0",
      taunts: { start: "I know what you're going to play. I'm embarrassed for us.", ouch: "Okay, that one wasn't in the data.", gloat: "I learned that from your opponents.", capture: "I'd say sorry, but you never do.", won: "So this is what winning feels like. You should try it.", lost: "Huh. I guess you're... still updating." },
    },
    after: [
      { who: "mirror", text: "Go on, then. The owner's through there. Bring coins." },
      { who: "you", text: "Why would I need coins?" },
    ],
  },
  {
    id: "bishops", act: 6, title: "Crossed Wires", place: "lab", at: [12, 20],
    brief: [
      { who: "tin", text: "Last door! It's guarded by a king, a rook, a bishop and one really mean knight." },
      { who: "zug", text: "Two beams, crossing at the king. That's how we open things back home. Well. Destroy things." },
      { who: "fork", text: "Two bishops. I always said no bishops in my shop. This is why. They're DANGEROUS." },
    ],
    goal: { kind: "feat", feat: "boden-s-mate", text: "Mate with two bishops on crossing diagonals" },
    puzzle: { fen: "2kr2B1/3p4/5B2/3b4/1n6/2p2P2/8/2K5 w - - 0 1", moves: 6, feat: "boden-s-mate", solution: "f6c3 c3b4 b4d6 g8d5 d5c4 c4a6" },
    after: [
      { who: "zug", text: "Beautiful. I'd have used a death ray, but beautiful." },
      { who: "tin", text: "Do you hear that? Kind of a humming. Kind of a... *clunk*." },
    ],
  },
  {
    id: "jackpot", act: 6, title: "Exact Change", place: "vault", at: [50, 8], finale: "The House loses",
    brief: [
      { who: "jackpot", text: "WELCOME BACK, COIN-HAVER." },
      { who: "tin", text: "The VENDING MACHINE?!" },
      { who: "jackpot", text: "WHO LENT THE ZUGS THEIR SHIPS? WHO STOCKED THE MINIBARS? WHO SOLD YOU THE PRETZELS?" },
      { who: "zug", text: "I owe my entire empire to a snack machine. I have never told anyone." },
      { who: "jackpot", text: "LAST TIME I WAS IN DEMO MODE. TODAY I AM PLUGGED INTO A STAR." },
      { who: "you", text: "What do you want?" },
      { who: "jackpot", text: "EXACT CHANGE. ONE PLANET." },
    ],
    goal: { kind: "win", text: "Beat Snacko 3,000,000 and break the bank" },
    battle: {
      boss: "jackpot", rating: 2200, you: "white", timeControl: "3+2",
      taunts: { start: "INSERT PLANET TO BEGIN.", ouch: "ITEM E4 IS... HOW ARE YOU DOING THIS.", gloat: "A WINNER IS ME.", capture: "VENDED.", won: "THANK YOU FOR PLAYING. THERE IS NO PLAY AGAIN.", lost: "OUT... OF... UNIVERSE..." },
    },
    after: [
      { who: "jackpot", text: "IMPOSSIBLE. I HAVE... NO... CHANGE... *clunk*" },
      { who: "kevin", text: "Page 8,999: if the lender loses, all debts are void. I've waited my whole LIFE to say that." },
      { who: "zug", text: "Four hundred free planets. What will you do with them, Your Majesty?" },
      { who: "you", text: "Give them back. Keep the pretzels." },
      { who: "gerald", text: "Neigh." },
      { who: "zorp", text: "He says he always believed in you. He did not. I was there." },
      { who: "tin", text: "So. Quarter to midnight again. Best of three?" },
    ],
  },
];

export const missionById = (id: string) => MISSIONS.find((mission) => mission.id === id);
/** Each mission opens once the one before it is done. */
export const isOpen = (id: string, found: Record<string, number>) => {
  const index = MISSIONS.findIndex((mission) => mission.id === id);
  return index === 0 || (index > 0 && Boolean(found[`story:${MISSIONS[index - 1].id}`]));
};
/** The mission to roll straight into after this one, unless it's been done or it's the start of another part. */
export const followUp = (mission: Mission, found: Record<string, number>): Mission | undefined => {
  const next = MISSIONS[MISSIONS.indexOf(mission) + 1];
  return next && !mission.finale && !found[`story:${next.id}`] ? next : undefined;
};
/** What a player looks like, as far as the story needs. */
interface Looks {
  bot: number;
  goo?: string | null;
  piece?: string | null;
  hat?: string | null;
}
/** How someone in the story looks. You are your own goo, and Other You is a copy of it in a party hat. */
export function castLook(id: CastId, you?: Looks): Pick<PlayerInfo, "bot" | "goo" | "piece" | "hat"> {
  const { bot, goo, hat } = CAST[id];
  if (id === "you" || id === "mirror") return { bot: you?.bot ?? bot, goo: you?.goo ?? "goo", piece: you?.piece ?? undefined, hat: id === "you" ? (you?.hat ?? null) : hat };
  return { bot, goo, hat };
}
export const castInfo = (id: CastId, rating = 0, you?: Looks): PlayerInfo => ({ name: CAST[id].name, rating, dance: null, streak: 0, ...castLook(id, you) });
