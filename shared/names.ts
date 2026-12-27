const FIRST = ["Zappy", "Turbo", "Wobbly", "Sneaky", "Cosmic", "Grumpy", "Electric", "Soggy", "Mighty", "Dizzy", "Crispy", "Rogue", "Funky", "Feral", "Salty", "Atomic", "Sleepy", "Spicy", "Radical", "Haunted", "Bouncy", "Glitchy", "Royal", "Unhinged", "Pixel", "Savage", "Jolly", "Rusty", "Hyper", "Cursed"];
const LAST = ["Rook", "Pawn", "Bishop", "Gambit", "Toaster", "Noodle", "Goblin", "Waffle", "Knight", "Pickle", "Wizard", "Robot", "Badger", "Muffin", "Castle", "Ferret", "Burrito", "Pigeon", "Laser", "Potato", "Yeti", "Gremlin", "Walrus", "Cactus", "Penguin", "Nugget", "Dragon", "Sprocket", "Moose", "Blender"];

/** Names are generated rather than typed, so there is nothing to moderate. */
export const nameFrom = (seed: number) =>
  `${FIRST[seed % FIRST.length]} ${LAST[Math.floor(seed / FIRST.length) % LAST.length]} ${(Math.floor(seed / 900) % 98) + 2}`;
