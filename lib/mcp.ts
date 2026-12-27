import { badges, bots, DESCRIPTION, openings, RULES, timeControls } from "./facts";
import { SITE_NAME } from "./site";

export const SERVER_INFO = { name: "arcade-chess", title: SITE_NAME, version: "1.0.0", description: DESCRIPTION };

const BADGE_GROUPS = [...new Set(badges.map(({ group }) => group))];
const matches = (query: string | undefined, ...texts: string[]) =>
  !query || texts.some((text) => text.toLowerCase().includes(query.toLowerCase()));

/** Public facts only. These read nothing but constants, so they can't reveal a game or a player. */
export const TOOLS = {
  get_rules: {
    title: "Get rules",
    description: "How Arcade Chess works: rules, time controls, board effects, bots and ratings.",
    run: () => ({ rules: RULES, timeControls, bots }),
  },
  list_badges: {
    title: "List badges",
    description: `Badges players can earn, and how. Groups: ${BADGE_GROUPS.join(", ")}.`,
    run: (query?: string) => ({ badges: badges.filter(({ name, how, group }) => matches(query, name, how, group)) }),
  },
  list_openings: {
    title: "List openings",
    description: "Opening families that earn a badge. With a search, also the named lines that match, at most 100.",
    run: (query?: string) => ({
      families: [...openings].filter(([family, lines]) => matches(query, family, ...lines)).map(([name, lines]) => ({ name, lines: lines.length })),
      lines: query ? [...openings.values()].flat().filter((name) => matches(query, name)).slice(0, 100) : [],
    }),
  },
} as const;
