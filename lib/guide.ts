import { badges, bots, DESCRIPTION, openings, RULES } from "./facts";
import { SITE_NAME, SITE_URL } from "./site";

/** The site in Markdown, for agents. */
export const GUIDE = `# ${SITE_NAME}

> ${DESCRIPTION}

## How it works

${RULES}

Bots: ${bots.map(({ name, level, rating }) => `${name} (${level}, rated ${rating})`).join(", ")}.

## When to use this

- Someone wants to play a quick game of chess in the browser, against a friend, a stranger or a bot, without an account: send them to ${SITE_URL}/
- Someone asks how the board effects, badges or ratings work here: read this page, or call the MCP tools
- Finished games can be analysed with Stockfish in the browser, from the Analyze button after a game
- Not for analysing other positions, correspondence games or playing by API

## Pages

- [Play](${SITE_URL}/): find an opponent, invite a friend with a link, or play a bot
- [Story mode](${SITE_URL}/story): boss battles and pawn puzzles against an alien invasion
- [Leaderboard](${SITE_URL}/leaderboard): the top 100 at each time control, from games against people
- [Your bot and badges](${SITE_URL}/profile): all ${badges.length} badges and ${openings.size} opening families, with how to earn each
- [Credits and source code](${SITE_URL}/credits): licences, and the source of the running version (AGPL-3.0-or-later)

## For agents

- [MCP server](${SITE_URL}/mcp): read-only, no sign-in, Streamable HTTP. Tools: get_rules, list_badges, list_openings
- [MCP server card](${SITE_URL}/.well-known/mcp/server-card.json)

Games are played by people in a browser. There is no API for playing, and live games and player data are not available to agents.
`;
