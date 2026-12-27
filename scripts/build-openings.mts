/**
 * Rebuilds server/openings.json, and server/theory.json with every position some named line goes on from,
 * from a checkout of github.com/lichess-org/chess-openings (CC0).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { Chess } from "chessops/chess";
import { parseSan } from "chessops/san";
import { positionKey } from "../shared/chess";

const dir = process.argv[2];
const names: Record<string, string> = {};
const onward = new Set<string>();
for (const file of ["a", "b", "c", "d", "e"]) {
  for (const row of readFileSync(`${dir}/${file}.tsv`, "utf8").trim().split("\n").slice(1)) {
    const [, name, pgn] = row.split("\t");
    const pos = Chess.default();
    for (const san of pgn.replace(/\d+\.+/g, " ").trim().split(/\s+/)) {
      onward.add(positionKey(pos));
      const move = parseSan(pos, san);
      if (!move) throw new Error(`Bad move ${san} in ${name}`);
      pos.play(move);
    }
    names[positionKey(pos)] = name;
  }
}
writeFileSync("server/openings.json", JSON.stringify(names, null, 0).replaceAll('","', '",\n"') + "\n");
writeFileSync("server/theory.json", JSON.stringify([...onward].sort(), null, 0).replaceAll('","', '",\n"') + "\n");
console.log(`${Object.keys(names).length} positions, ${new Set(Object.values(names)).size} names, ${onward.size} with theory to come`);
