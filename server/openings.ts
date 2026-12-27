import openings from "./openings.json";
import theory from "./theory.json";

const names = new Map(Object.entries(openings));
const onward = new Set(theory);

/** The named opening for a position key, if there is one. */
export const openingAt = (key: string) => names.get(key);
export const openingNames = () => [...new Set(names.values())];
/** Collection id for an opening, so it can't clash with a feat. */
export const openingId = (name: string) => `opening:${name}`;
/** Whether some named line goes on from this position, so its name may not be the last word yet. */
export const theoryGoesOn = (key: string) => onward.has(key);
