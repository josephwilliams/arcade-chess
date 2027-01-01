import { BOARDS, TINTS, type Looks } from "@/shared/looks";

const KEY = "looks";

/** The custom properties the stylesheet reads: square colours, and a filter for each side's pieces. */
function properties({ board, tint }: Looks): Record<string, string> {
  const { light, dark } = BOARDS.find(({ id }) => id === board) ?? BOARDS[0];
  const tinted = TINTS.some(({ id }) => id === tint) && tint !== "classic";
  return {
    "--square-light": light,
    "--square-dark": dark,
    "--tint-white": tinted ? `url(#tint-${tint}-white)` : "none",
    "--tint-black": tinted ? `url(#tint-${tint}-black)` : "none",
  };
}

/** Puts how this player sees the board on the page, for the stylesheet, and remembers it for the next visit. */
export function applyLooks(looks: Looks) {
  const root = document.documentElement;
  root.dataset.pieces = looks.pieces;
  const props = properties(looks);
  for (const [name, value] of Object.entries(props)) root.style.setProperty(name, value);
  localStorage.setItem(KEY, JSON.stringify({ pieces: looks.pieces, props }));
}

/** Runs before the first paint, so a board never flashes in the wrong colours. */
export const LOOKS_SCRIPT = `try{var l=JSON.parse(localStorage.getItem("${KEY}")),r=document.documentElement;if(l){r.dataset.pieces=l.pieces;for(var k in l.props)r.style.setProperty(k,l.props[k])}}catch(e){}`;
