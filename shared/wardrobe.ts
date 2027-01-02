import { DARE_RUNS, dareRunHow } from "./dares";

/** Things a player can be or wear. Each is unlocked by a number of badges, or by one badge in particular. */
export interface Item {
  id: string;
  name: string;
  badges?: number;
  /** Any one of them will do. */
  badge?: string | string[];
  /** How to get it, when it takes a particular badge. */
  how?: string;
}

export const HATS: Item[] = [
  { id: "party", name: "Party hat", badges: 3 },
  { id: "headphones", name: "Study headphones", badges: 8 },
  { id: "chef", name: "Chef's hat", badges: 15 },
  { id: "cowboy", name: "Cowboy hat", badges: 25 },
  { id: "flatcap", name: "Flat cap", badges: 32 },
  { id: "pirate", name: "Pirate hat", badges: 40 },
  { id: "wizard", name: "Wizard hat", badges: 60 },
  { id: "viking", name: "Viking helmet", badges: 85 },
  { id: "duck", name: "Rubber duck", badges: 120 },
  { id: "clown", name: "Clown wig", badge: "shorted-out", how: "Get mated by move ten" },
  { id: "jester", name: "Jester's cap", badge: "bongcloud", how: "Play the Bongcloud" },
  { id: "flames", name: "Hair on fire", badge: "on-fire", how: "Win three in a row" },
  { id: "tinfoil", name: "Tinfoil hat", badge: "story:quarter", how: "Story: Quarter to Midnight" },
  { id: "siren", name: "Police siren", badge: "story:cop", how: "Story: Bad Cop, Worse Cop" },
  { id: "ufo", name: "Personal UFO", badge: "story:horses", how: "Story: The Horse Abductors" },
  { id: "cube", name: "The Cube", badge: "story:cube", how: "Story: Cube Route" },
  { id: "zugcrown", name: "Crown of Zug", badge: "story:zugzwang", how: "Finish part one of the story" },
  { id: "dealer", name: "Dealer's visor", badge: "story:house", how: "Story: The House" },
  { id: "horse", name: "Gerald", badge: "story:strike", how: "Story: Picket Line" },
  { id: "jackpot", name: "Lucky coin", badge: "story:jackpot", how: "Finish part two of the story" },
];

export const DANCES: Item[] = [
  { id: "bounce", name: "The Bounce", badges: 0 },
  { id: "spin", name: "The Spin Cycle", badges: 5 },
  { id: "headbang", name: "The Headbang", badges: 20 },
  { id: "moonwalk", name: "The Moonwalk", badges: 35 },
  { id: "disco", name: "The Disco", badges: 70 },
  { id: "worm", name: "The Worm", badge: "sweet-revenge", how: "Win a rematch after losing" },
  { id: "levitate", name: "The Levitation", badge: "story:smother", how: "Story: Take Its Breath Away" },
];

/** Ratings in games against people that unlock a goo, for good. */
const RANKS = [
  ["gum", "Gum", 1300],
  ["drool", "Drool", 1500],
  ["acid", "Acid", 1700],
  ["magma", "Magma", 2000],
  ["slick", "Slick", 2200],
  ["om", "Om", 2400],
] as const;
export const RANK_GOOS = RANKS.map(([id, name, rating]) => ({ id, name, rating, badge: `rank:${rating}`, how: `Reach ${rating}` }));

export const GOOS: Item[] = [
  { id: "goo", name: "Goo", badges: 0 },
  { id: "splat", name: "Splat", badge: "back-from-the-dead", how: "Win after falling nine points behind" },
  { id: "leftovers", name: "Leftovers", badge: "all-you-can-eat", how: "Capture on five of your moves in a row" },
  { id: "snow", name: "No Signal", badge: "buzzer-beater", how: "Win with under three seconds left" },
  { id: "glitch", name: "Glitch", badge: "en-passant-check", how: "Give check with an en passant capture" },
  { id: "storm", name: "Storm", badge: "unstoppable", how: "Win five in a row" },
  { id: "ice", name: "Permafrost", badge: "stalemate", how: "Draw by stalemate" },
  { id: "spawn", name: "Spawn", badge: ["secret-knight", "humble-rook", "why-a-bishop"], how: "Promote to a knight, rook or bishop" },
  { id: "drip", name: "Drip", badge: "smothered-mate", how: "Smothered mate" },
  { id: "moat", name: "Moat", badge: "castle-mate", how: "Checkmate by castling" },
  { id: "lava", name: "Lava Lamp", badge: "gone-nuclear", how: "Win ten in a row" },
  { id: "honey", name: "Honey", badge: "story:jackpot", how: "Finish the whole story" },
  ...RANK_GOOS,
];

/** What floats inside a goo. Everyone starts with a pawn and earns the rest by checkmating with them. */
export const PIECES: Item[] = [
  { id: "pawn", name: "Pawn", badges: 0 },
  { id: "knight", name: "Knight", badge: "knight-mate", how: "Checkmate with a knight" },
  { id: "bishop", name: "Bishop", badge: "bishop-mate", how: "Checkmate with a bishop" },
  { id: "rook", name: "Rook", badge: "rook-mate", how: "Checkmate with a rook" },
  { id: "queen", name: "Queen", badge: "queen-mate", how: "Checkmate with your queen" },
  { id: "king", name: "King", badge: "king-mate", how: "Checkmate with a king move" },
];

/** Held high, for the rarest things anyone does on a board. */
export const WEAPONS: Item[] = [
  { id: "shield", name: "Shield", badge: "flawless-victory", how: "Win without losing anything at all" },
  { id: "sword", name: "Sword", badge: "family-fork", how: "Fork king, queen and rook with a knight" },
  { id: "axe", name: "Battle axe", badge: "ultra-combo", how: "Capture on eight moves in a row" },
  { id: "hammer", name: "War hammer", badge: "queendom", how: "Have three queens at once" },
  { id: "trident", name: "Trident", badge: "epaulette-mate", how: "Epaulette mate" },
  { id: "bow", name: "Bow", badge: "anastasia-s-mate", how: "Anastasia's mate" },
  { id: "mace", name: "Mace", badge: "boden-s-mate", how: "Boden's mate" },
  { id: "scythe", name: "Scythe", badge: "l-gal-s-mate", how: "Légal's mate" },
  ...DARE_RUNS.map(({ weapon, name, badge, days }) => ({ id: weapon, name, badge, how: dareRunHow(days) })),
];

/** The goo a badge unlocks for someone who has only `found` the others. */
export const gooFrom = (badge: string, found: Record<string, number>) =>
  GOOS.find((goo) => [goo.badge ?? []].flat().includes(badge) && !isUnlocked(goo, found))?.id ?? null;

export type Slot = "goo" | "piece" | "hat" | "weapon" | "dance";
export const WARDROBE: Record<Slot, Item[]> = { goo: GOOS, piece: PIECES, hat: HATS, weapon: WEAPONS, dance: DANCES };

export const isUnlocked = ({ badges = 0, badge }: Item, found: Record<string, number>) =>
  badge ? [badge].flat().some((id) => found[id]) : Object.keys(found).length >= badges;

/** The plain goo comes in ten colourways. The ninth is near white and reads as a ghost, so no one starts in it. */
const PLAIN_SKINS = 10;
const GHOST_SKIN = 8;
/** A new player's colourway, from a random seed: anything but the ghost. */
export const startingBot = (seed: number) => (seed % PLAIN_SKINS === GHOST_SKIN ? seed + 1 : seed);
