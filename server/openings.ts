import openings from "./openings.json";

const names = new Map(Object.entries(openings));

/** The named opening for a position key, if there is one. */
export const openingAt = (key: string) => names.get(key);
export const openingNames = () => [...new Set(names.values())];
/** Collection id for an opening, so it can't clash with a feat. */
export const openingId = (name: string) => `opening:${name}`;
