import { attacks, between, ray } from "chessops/attacks";
import { Chess, castlingSide } from "chessops/chess";
import { SquareSet } from "chessops/squareSet";
import type { NormalMove, Role, Square } from "chessops/types";
import { kingCastlesTo, parseUci } from "chessops/util";
import { STANDARD, startPosition } from "../shared/chess";
import { DARE_RUNS, DARES, dareRunHow } from "../shared/dares";
import type { BotLevel, Color, GameResult } from "../shared/protocol";
import { MISSIONS } from "../shared/story";
import { RANK_GOOS } from "../shared/wardrobe";

/**
 * Collectible moments, spotted from the moves alone. The engine is never consulted,
 * so announcing them gives nothing away.
 */

const VALUE: Record<Role, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };
const ORTHOGONAL = [8, -8, 1, -1];
const DIAGONAL = [9, -9, 7, -7];

const other = (color: Color): Color => (color === "white" ? "black" : "white");
const fileOf = (square: Square) => square & 7;
const distance = (a: Square, b: Square) =>
  Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs((a >> 3) - (b >> 3)));
/** The neighbour `delta` away, or null off the board. */
const step = (square: Square, delta: number): Square | null => {
  const next = square + delta;
  return next >= 0 && next < 64 && distance(square, next) === 1 ? next : null;
};

interface Ply {
  color: Color;
  role: Role;
  from: Square;
  to: Square;
  captured: Role | null;
  promotion: Role | null;
  castle: "a" | "h" | null;
  enPassant: boolean;
  check: boolean;
}

/** One move, seen by the player who made it. Ranks count from that player's side, 0 to 7. */
class Moment {
  readonly me: Color;
  readonly foe: Color;
  readonly mine: Ply[];
  /** This player's move number, from 1. */
  readonly number: number;
  readonly king: Square;
  readonly foeKing: Square;
  readonly checkers: SquareSet;
  readonly mate: boolean;

  constructor(readonly ply: Ply, readonly plies: Ply[], readonly before: Chess, readonly pos: Chess) {
    this.me = ply.color;
    this.foe = other(ply.color);
    this.mine = plies.filter(({ color }) => color === this.me);
    this.number = this.mine.length;
    this.king = pos.board.kingOf(this.me)!;
    this.foeKing = pos.board.kingOf(this.foe)!;
    this.checkers = pos.ctx().checkers;
    this.mate = ply.check && pos.isCheckmate();
  }

  rank = (square: Square, color = this.me) => (color === "white" ? square >> 3 : 7 - (square >> 3));
  /** The square on a file (0-7) and rank counted from this player's side. */
  at = (file: number, rank: number): Square => file + 8 * (this.me === "white" ? rank : 7 - rank);
  my = (role: Role) => this.pos.board.pieces(this.me, role);
  their = (role: Role) => this.pos.board.pieces(this.foe, role);
  has = (role: Role, ...squares: Square[]) => squares.every((square) => this.my(role).has(square));
  roleAt = (square: Square | null) => (square === null ? undefined : this.pos.board.getRole(square));
  reach = (square: Square) => attacks(this.pos.board.get(square)!, square, this.pos.board.occupied);
  /** Enemy pieces worth attacking that the moved piece now hits. */
  targets = () => this.reach(this.ply.to).intersect(this.pos.board[this.foe]).diff(this.their("pawn"));
  forks = (role: Role, count: number) =>
    this.ply.role === role && !this.ply.promotion && !this.mate && this.targets().size() >= count;
  checkerRole = (): Role | undefined => {
    const square = this.checkers.singleSquare();
    return square === undefined ? undefined : this.pos.board.getRole(square);
  };
  lead = () => materialLead(this.pos, this.me);
  discovered = () => this.ply.check && !this.ply.castle && !this.checkers.has(this.ply.to);
  pawnChain = () => {
    let best = 0;
    for (const start of this.my("pawn")) {
      for (const delta of DIAGONAL) {
        let length = 0;
        for (let square: Square | null = start; square !== null && this.has("pawn", square); square = step(square, delta)) length++;
        best = Math.max(best, length);
      }
    }
    return best;
  };
  pawnsOnFile = () => Math.max(...Array.from({ length: 8 }, (_, file) => this.my("pawn").intersect(SquareSet.fromFile(file)).size()));
  captureChain = () => {
    const quiet = this.plies.findLastIndex(({ captured }) => !captured);
    return this.plies.length - 1 - quiet;
  };
  myStreak = (test: (ply: Ply) => boolean) => this.number - 1 - this.mine.findLastIndex((ply) => !test(ply));
  /** Enemy pieces pinned to their king. */
  pinned = (): Role[] => {
    const found: Role[] = [];
    const { board } = this.pos;
    for (const slider of board[this.me].intersect(board.sliders())) {
      if (!attacks(board.get(slider)!, slider, SquareSet.empty()).has(this.foeKing)) continue;
      const blocker = between(slider, this.foeKing).intersect(board.occupied).singleSquare();
      if (blocker !== undefined && board[this.foe].has(blocker)) found.push(board.getRole(blocker)!);
    }
    return found;
  };
  /** What stands behind the checked king on the line of attack. */
  skewered = (): Role | null => {
    const from = this.checkers.singleSquare();
    if (from === undefined || !this.pos.board.sliders().has(from)) return null;
    const { board } = this.pos;
    const through = attacks(board.get(from)!, from, board.occupied.without(this.foeKing));
    const behind = through.intersect(ray(from, this.foeKing)).intersect(board[this.foe]).without(this.foeKing).singleSquare();
    return behind === undefined ? null : board.getRole(behind)!;
  };
  /** Squares around the mated king, by what stops it going there. */
  kingRing = () => attacks({ role: "king", color: this.foe }, this.foeKing, SquareSet.empty());
  foeKingOnEdge = () => [0, 7].includes(fileOf(this.foeKing)) || [0, 7].includes(this.foeKing >> 3);
  foeKingInCorner = () => [0, 7].includes(fileOf(this.foeKing)) && [0, 7].includes(this.foeKing >> 3);
  mateBy = (role: Role) => this.mate && this.checkerRole() === role;
}

function longestRun(test: (index: number) => boolean): number {
  let best = 0;
  for (let i = 0, run = 0; i < 8; i++) best = Math.max(best, (run = test(i) ? run + 1 : 0));
  return best;
}

/** How a finished game looks to one player. */
export interface Finish {
  me: Color;
  result: GameResult;
  plies: Ply[];
  pos: Chess;
  opponent: BotLevel | "boss" | "human";
  chess960: boolean;
  /** This is a rematch, and they lost the last one. */
  grudge: boolean;
  watched: boolean;
  /** Milliseconds left on this player's clock. */
  clockMs: number;
  /** The furthest behind in material this player ever was. */
  worstDeficit: number;
}

export interface Feat {
  id: string;
  name: string;
  how: string;
  group: string;
  /** Big ones get called out across the board, not just on the name plate. */
  big: boolean;
}
interface MoveFeat extends Feat {
  test: (m: Moment) => boolean;
}
interface EndFeat extends Feat {
  test: (f: Finish) => boolean;
}

const BIG = true;
const id = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const feat = (name: string, how: string, test: (m: Moment) => boolean, big = false): MoveFeat => ({ id: id(name), name, how, test, big, group: "" });
const group = (name: string, feats: MoveFeat[]) => feats.map((feat) => ({ ...feat, group: name }));
const ending = (name: string, how: string, test: (f: Finish) => boolean, big = false): EndFeat => ({ id: id(name), name, how, test, big, group: "Results" });

const captured = (m: Moment, role: Role) => m.ply.captured === role;
const took = (m: Moment, by: Role, role: Role) => m.ply.role === by && captured(m, role);
const tookAll = (m: Moment, role: Role, count: number) =>
  captured(m, role) && m.mine.filter((ply) => ply.captured === role).length >= count;

export const MOVE_FEATS: MoveFeat[] = [
  ...group("Openers", [
  // Castling moves the king too, and in Chess960 it can come on move two: that's not the Bongcloud.
  feat("Bongcloud", "Move your king on move two", (m) => m.number === 2 && m.ply.role === "king" && !m.ply.castle, BIG),
  feat("Queen's day out", "Bring your queen out in your first two moves", (m) => m.number <= 2 && m.ply.role === "queen"),
  feat("Cavalry first", "Open with both knights", (m) => m.number === 2 && m.mine.every(({ role }) => role === "knight") && m.mine[0].to !== m.ply.from),
  feat("Pawn parade", "Make your first five moves with pawns", (m) => m.number === 5 && m.mine.every(({ role }) => role === "pawn")),
  feat("What pawns?", "Make your first five moves without a pawn", (m) => m.number === 5 && m.mine.every(({ role }) => role !== "pawn"), BIG),
  feat("Copycat", "As Black, mirror White's first four moves", (m) => m.plies.length === 8 && m.mine.every((ply, i) => ply.to === (m.plies[i * 2].to ^ 56) && ply.from === (m.plies[i * 2].from ^ 56)), BIG),
  feat("One-man army", "Move the same piece five times in a row", (m) => m.number >= 5 && m.mine.slice(-4).every((ply, i) => ply.from === m.mine[m.number - 5 + i].to)),
  feat("Never mind", "Put a piece straight back where it came from", (m) => m.number > 1 && m.ply.to === m.mine.at(-2)!.from && m.ply.from === m.mine.at(-2)!.to),
  feat("Locked and loaded", "Castle, with all your knights and bishops off their starting squares", (m) => {
    const minors = m.my("knight").union(m.my("bishop"));
    return m.mine.some(({ castle }) => castle) && minors.size() === 4 && [1, 2, 5, 6].every((file) => !minors.has(m.at(file, 0)));
  }),
  feat("Ghost town", "Empty your back rank with ten pieces still on the board", (m) => {
    const all = m.pos.board[m.me];
    return all.size() >= 10 && Array.from({ length: 8 }, (_, file) => m.at(file, 0)).every((square) => !all.has(square));
  }, BIG),
  ]),
  ...group("Pawns", [
  feat("Center stage", "Put pawns side by side on d4 and e4 (d5 and e5 as Black)", (m) => m.has("pawn", m.at(3, 3), m.at(4, 3))),
  feat("Pawn cube", "Build a two-by-two block of pawns", (m) => [...m.my("pawn")].some((s) => fileOf(s) < 7 && s < 56 && m.has("pawn", s + 1, s + 8, s + 9)), BIG),
  feat("Pawn wall", "Line up four pawns side by side past their starting rank", (m) => [2, 3, 4, 5].some((rank) => longestRun((file) => m.has("pawn", m.at(file, rank))) >= 4), BIG),
  feat("Pawn chain", "Link three pawns on a diagonal", (m) => m.pawnChain() >= 3),
  feat("Long chain", "Link four pawns on a diagonal", (m) => m.pawnChain() >= 4),
  feat("Chain of command", "Link five pawns on a diagonal", (m) => m.pawnChain() >= 5, BIG),
  feat("Arrowhead", "Build a five-pawn V", (m) => [...m.my("pawn")].some((s) => {
    const back = m.me === "white" ? -8 : 8;
    const arm = (side: number) => [1, 2].every((i) => {
      const square = s + i * (back + side);
      return square >= 0 && square < 64 && Math.abs(fileOf(square) - fileOf(s)) === i && m.has("pawn", square);
    });
    return arm(1) && arm(-1);
  }), BIG),
  feat("Pawn diamond", "Arrange four pawns in a diamond", (m) => Array.from({ length: 64 }, (_, s) => s).some((s) => ORTHOGONAL.every((d) => { const n = step(s, d); return n !== null && m.has("pawn", n); })), BIG),
  feat("Seeing double", "Double your pawns", (m) => m.pawnsOnFile() >= 2),
  feat("Triple stack", "Triple your pawns", (m) => m.pawnsOnFile() >= 3, BIG),
  feat("Pawn skyscraper", "Get four pawns on one file", (m) => m.pawnsOnFile() >= 4, BIG),
  feat("Stonewall", "Set pawns on c3, d4, e3 and f4 (mirrored as Black)", (m) => m.has("pawn", m.at(2, 2), m.at(3, 3), m.at(4, 2), m.at(5, 3))),
  feat("Hedgehog", "Set pawns on a3, b3, d3 and e3 (mirrored as Black)", (m) => m.has("pawn", m.at(0, 2), m.at(1, 2), m.at(3, 2), m.at(4, 2))),
  feat("Maroczy bind", "Hold c4 and e4 with pawns and no d-pawn (mirrored as Black)", (m) => m.has("pawn", m.at(2, 3), m.at(4, 3)) && m.my("pawn").intersect(SquareSet.fromFile(3)).isEmpty()),
  feat("Invasion", "Get four pawns into enemy territory", (m) => [...m.my("pawn")].filter((s) => m.rank(s) >= 4).length >= 4, BIG),
  feat("Passed pawn", "Create a pawn no enemy pawn can stop", (m) => [...m.my("pawn")].some((s) => m.rank(s) >= 3 && [...m.their("pawn")].every((p) => Math.abs(fileOf(p) - fileOf(s)) > 1 || m.rank(p) <= m.rank(s)))),
  feat("Knock knock", "Push a pawn to the seventh rank", (m) => m.ply.role === "pawn" && m.rank(m.ply.to) === 6),
  feat("Double trouble", "Have two pawns on the seventh rank", (m) => [...m.my("pawn")].filter((s) => m.rank(s) === 6).length >= 2, BIG),
  feat("Island hopping", "Split your pawns into four islands", (m) => {
    const files = Array.from({ length: 8 }, (_, file) => m.my("pawn").intersects(SquareSet.fromFile(file)));
    return files.filter((on, i) => on && !files[i - 1]).length >= 4;
  }),
  feat("Everyone off the wall", "Move every one of your pawns", (m) => m.my("pawn").size() >= 4 && [...m.my("pawn")].every((s) => m.rank(s) > 1)),
  feat("Color coordinated", "Put five or more pawns all on one colour", (m) => {
    const dark = [...m.my("pawn")].filter((s) => (fileOf(s) + (s >> 3)) % 2 === 0).length;
    return m.my("pawn").size() >= 5 && (dark === 0 || dark === m.my("pawn").size());
  }),
  feat("Pawnless", "Run out of pawns and play on", (m) => m.my("pawn").isEmpty() && !m.mate),
  feat("Holy hell", "Capture en passant", (m) => m.ply.enPassant, BIG),
  feat("En passant check", "Give check with an en passant capture", (m) => m.ply.enPassant && m.ply.check, BIG),
  feat("Pawn power", "Capture with pawns on three moves in a row", (m) => m.myStreak((ply) => ply.role === "pawn" && ply.captured !== null) >= 3, BIG),
  ]),
  ...group("Castling", [
  feat("Short castle", "Castle kingside", (m) => m.ply.castle === "h"),
  feat("Long castle", "Castle queenside", (m) => m.ply.castle === "a"),
  feat("Castle check", "Give check by castling", (m) => m.ply.castle !== null && m.ply.check, BIG),
  feat("Speed castle", "Castle by move four", (m) => m.ply.castle !== null && m.number <= 4),
  feat("Better late than never", "Castle on move twenty or later", (m) => m.ply.castle !== null && m.number >= 20, BIG),
  feat("Opposite sides", "Castle on the other side from your opponent", (m) => m.ply.castle !== null && m.plies.some((ply) => ply.color === m.foe && ply.castle !== null && ply.castle !== m.ply.castle)),
  feat("Rights revoked", "Move your king before castling", (m) => m.ply.role === "king" && !m.ply.castle && m.before.castles.castlingRights.intersects(SquareSet.backrank(m.me)) && m.mine.filter(({ role }) => role === "king").length === 1),
  ]),
  ...group("Checks", [
  feat("Check", "Give check", (m) => m.ply.check && !m.mate),
  feat("Pawn check", "Give check with a pawn", (m) => !m.mate && m.checkerRole() === "pawn"),
  feat("Horse check", "Give check with a knight", (m) => !m.mate && m.checkerRole() === "knight"),
  feat("Bishop check", "Give check with a bishop", (m) => !m.mate && m.checkerRole() === "bishop"),
  feat("Rook check", "Give check with a rook", (m) => !m.mate && m.checkerRole() === "rook"),
  feat("Discovered check", "Uncover a check by moving another piece", (m) => m.discovered(), BIG),
  feat("Double check", "Give check with two pieces at once", (m) => m.checkers.moreThanOne(), BIG),
  feat("Royal reveal", "Uncover a check by moving your king", (m) => m.discovered() && m.ply.role === "king", BIG),
  feat("Counter-check", "Answer a check with a check", (m) => m.ply.check && m.before.isCheck(), BIG),
  feat("Check from downtown", "Give check from six or more squares away", (m) => [...m.checkers].some((s) => distance(s, m.foeKing) >= 6)),
  feat("Stalker", "Give check three moves in a row", (m) => m.myStreak(({ check }) => check) >= 3),
  feat("Restraining order", "Give check five moves in a row", (m) => m.myStreak(({ check }) => check) >= 5, BIG),
  feat("Serial checker", "Give ten checks in one game", (m) => m.ply.check && m.mine.filter(({ check }) => check).length >= 10, BIG),
  ]),
  ...group("Tactics", [
  feat("Knight fork", "Attack two pieces with a knight", (m) => m.forks("knight", 2)),
  feat("Royal fork", "Fork king and queen with a knight", (m) => m.forks("knight", 2) && m.ply.check && m.targets().intersects(m.their("queen")), BIG),
  feat("Family fork", "Fork king, queen and rook with a knight", (m) => m.forks("knight", 3) && m.ply.check && m.targets().intersects(m.their("queen")) && m.targets().intersects(m.their("rook")), BIG),
  feat("Pawn fork", "Attack two pieces with a pawn", (m) => m.forks("pawn", 2)),
  feat("Bishop fork", "Attack two pieces with a bishop", (m) => m.forks("bishop", 2)),
  feat("Rook fork", "Attack two pieces with a rook", (m) => m.forks("rook", 2)),
  feat("Queen rampage", "Attack four pieces with your queen", (m) => m.forks("queen", 4), BIG),
  feat("King fork", "Attack two pieces with your king", (m) => m.forks("king", 2), BIG),
  feat("Pinned down", "Pin a piece to the king", (m) => m.pinned().some((role) => role !== "pawn")),
  feat("Royal pin", "Pin the queen to the king", (m) => m.pinned().includes("queen"), BIG),
  feat("Pin cushion", "Pin two pieces to the king at once", (m) => m.pinned().length >= 2, BIG),
  feat("Skewer", "Check the king with a rook or queen behind it", (m) => !m.mate && ["rook", "queen"].includes(m.skewered() ?? "")),
  feat("Free lunch", "Take an undefended piece", (m) => m.ply.captured !== null && m.ply.captured !== "pawn" && !m.mate && m.before.kingAttackers(m.ply.to, m.foe, m.pos.board.occupied).isEmpty()),
  feat("Exchange sacrifice", "Take a defended knight or bishop with a rook", (m) => (took(m, "rook", "knight") || took(m, "rook", "bishop")) && m.before.kingAttackers(m.ply.to, m.foe, m.pos.board.occupied).nonEmpty()),
  ]),
  ...group("Captures", [
  feat("First blood", "Make the first capture", (m) => m.ply.captured !== null && m.plies.filter((ply) => ply.captured).length === 1),
  feat("Queen slayer", "Take a queen", (m) => captured(m, "queen")),
  feat("Queen trade", "Take back a queen right after losing yours", (m) => captured(m, "queen") && m.plies.at(-2)?.captured === "queen"),
  feat("Early divorce", "Trade queens by move ten", (m) => captured(m, "queen") && m.plies.at(-2)?.captured === "queen" && m.number <= 10),
  feat("Giant killer", "Take a queen with a pawn", (m) => took(m, "pawn", "queen"), BIG),
  feat("Horse power", "Take a queen with a knight", (m) => took(m, "knight", "queen")),
  feat("Holy smite", "Take a queen with a bishop", (m) => took(m, "bishop", "queen")),
  feat("Regicide practice", "Take a queen with your king", (m) => took(m, "king", "queen"), BIG),
  feat("Hands-on king", "Capture with your king", (m) => m.ply.role === "king" && m.ply.captured !== null),
  feat("Tower toppler", "Take a rook with a pawn", (m) => took(m, "pawn", "rook")),
  feat("Corner shop", "Take a rook on its starting square", (m) => captured(m, "rook") && [0, 7].includes(fileOf(m.ply.to)) && m.rank(m.ply.to) === 7),
  feat("Sniper", "Capture with a bishop from five squares away", (m) => m.ply.role === "bishop" && m.ply.captured !== null && distance(m.ply.from, m.ply.to) >= 5, BIG),
  feat("Airstrike", "Capture with a queen or rook from six squares away", (m) => ["queen", "rook"].includes(m.ply.role) && m.ply.captured !== null && distance(m.ply.from, m.ply.to) >= 6),
  feat("Horse thief", "Take both knights", (m) => tookAll(m, "knight", 2)),
  feat("Heretic", "Take both bishops", (m) => tookAll(m, "bishop", 2)),
  feat("Demolition crew", "Take both rooks", (m) => tookAll(m, "rook", 2)),
  feat("Pawnbroker", "Take all eight pawns", (m) => tookAll(m, "pawn", 8), BIG),
  feat("Last one standing", "Leave your opponent with only a king", (m) => m.ply.captured !== null && m.pos.board[m.foe].size() === 1, BIG),
  feat("Hungry", "Capture on three of your moves in a row", (m) => m.myStreak((ply) => ply.captured !== null) >= 3),
  feat("All you can eat", "Capture on five of your moves in a row", (m) => m.myStreak((ply) => ply.captured !== null) >= 5, BIG),
  feat("Triple combo", "Land the third capture in a row", (m) => m.captureChain() === 3),
  feat("Quad combo", "Land the fourth capture in a row", (m) => m.captureChain() === 4),
  feat("Super combo", "Land the fifth capture in a row", (m) => m.captureChain() === 5),
  feat("Mega combo", "Land the sixth capture in a row", (m) => m.captureChain() === 6, BIG),
  feat("Ultra combo", "Land the eighth capture in a row", (m) => m.captureChain() === 8, BIG),
  ]),
  ...group("Pieces", [
  feat("Fianchetto", "Tuck a bishop behind your knight's pawn", (m) => m.ply.role === "bishop" && m.rank(m.ply.to) === 1 && [1, 6].includes(fileOf(m.ply.to)) && m.has("pawn", m.at(fileOf(m.ply.to), 2))),
  feat("Double fianchetto", "Fianchetto both bishops", (m) => m.has("bishop", m.at(1, 1), m.at(6, 1)), BIG),
  feat("Knight on the rim", "Put a knight on the edge of the board", (m) => m.ply.role === "knight" && [0, 7].includes(fileOf(m.ply.to))),
  feat("Horse in the corner", "Put a knight in a corner", (m) => m.ply.role === "knight" && [0, 7].includes(fileOf(m.ply.to)) && [0, 7].includes(m.rank(m.ply.to)), BIG),
  feat("Octopus", "Plant a pawn-protected knight on the sixth rank", (m) => {
    const back = m.me === "white" ? -8 : 8;
    return [...m.my("knight")].some((s) => m.rank(s) === 5 && [2, 3, 4, 5].includes(fileOf(s)) && [-1, 1].some((side) => m.has("pawn", s + back + side)));
  }, BIG),
  feat("Horse and carriage", "Stand your knights side by side", (m) => [...m.my("knight")].some((s) => fileOf(s) < 7 && m.has("knight", s + 1))),
  feat("Bodyguards", "Have your two knights protect each other", (m) => [...m.my("knight")].some((s) => m.reach(s).intersects(m.my("knight")))),
  feat("Twin bishops", "Stand your bishops side by side", (m) => m.ply.role === "bishop" && [...m.my("bishop")].some((s) => fileOf(s) < 7 && m.has("bishop", s + 1))),
  feat("Coast to coast", "Move a bishop from corner to corner", (m) => m.ply.role === "bishop" && distance(m.ply.from, m.ply.to) === 7, BIG),
  feat("Express elevator", "Move a rook the full length of the board", (m) => m.ply.role === "rook" && distance(m.ply.from, m.ply.to) === 7),
  feat("Rook lift", "Swing a rook up to your third rank", (m) => m.ply.role === "rook" && m.rank(m.ply.from) === 0 && m.rank(m.ply.to) === 2),
  feat("Doubled rooks", "Stack your rooks on a file", (m) => { const [a, b] = m.my("rook"); return b !== undefined && fileOf(a) === fileOf(b) && m.reach(a).has(b); }),
  feat("Seventh heaven", "Put a rook on the seventh rank", (m) => m.ply.role === "rook" && m.rank(m.ply.to) === 6),
  feat("Pigs on the seventh", "Put both rooks on the seventh rank", (m) => [...m.my("rook")].filter((s) => m.rank(s) === 6).length >= 2, BIG),
  feat("Alekhine's gun", "Line up two rooks with the queen behind them", (m) => {
    const rooks = [...m.my("rook")];
    return rooks.length === 2 && [...m.my("queen")].some((q) => fileOf(q) === fileOf(rooks[0]) && fileOf(q) === fileOf(rooks[1]) && rooks.every((r) => m.rank(r) > m.rank(q)) && m.reach(rooks[0]).has(rooks[1]) && rooks.some((r) => m.reach(q).has(r)));
  }, BIG),
  feat("Long-range battery", "Line up queen and bishop on a diagonal", (m) => ["queen", "bishop"].includes(m.ply.role) && [...m.my("queen")].some((q) => attacks({ role: "bishop", color: m.me }, q, m.pos.board.occupied).intersects(m.my("bishop")))),
  feat("Queen of the hill", "Put your queen in the center", (m) => m.ply.role === "queen" && SquareSet.center().has(m.ply.to)),
  feat("Behind enemy lines", "Put your queen on your opponent's back rank", (m) => m.ply.role === "queen" && !m.ply.promotion && m.rank(m.ply.to) === 7),
  feat("Four in a row", "Line up four pieces (no pawns) side by side off your back rank", (m) => [1, 2, 3, 4, 5, 6].some((rank) => longestRun((file) => m.pos.board[m.me].diff(m.my("pawn")).has(m.at(file, rank))) >= 4), BIG),
  feat("Totem pole", "Stack five of your pieces on one file", (m) => Array.from({ length: 8 }, (_, file) => longestRun((rank) => m.pos.board[m.me].has(m.at(file, rank)))).some((run) => run >= 5), BIG),
  feat("Fortress", "Fill a three-by-three block with your pieces past your first two ranks", (m) => [...m.pos.board[m.me]].some((s) => fileOf(s) >= 1 && fileOf(s) <= 6 && m.rank(s) >= 2 && m.rank(s) <= 6 && attacks({ role: "king", color: m.me }, s, SquareSet.empty()).subsetOf(m.pos.board[m.me])), BIG),
  ]),
  ...group("Kings", [
  feat("Going for a walk", "Walk your king to the fourth rank", (m) => m.ply.role === "king" && m.rank(m.ply.to) === 3),
  feat("King of the hill", "Walk your king to the center", (m) => m.ply.role === "king" && SquareSet.center().has(m.ply.to)),
  feat("Royal raid", "Walk your king to the sixth rank", (m) => m.ply.role === "king" && m.rank(m.ply.to) === 5),
  feat("Tourist", "Walk your king all the way to the far side", (m) => m.ply.role === "king" && m.rank(m.ply.to) === 7, BIG),
  feat("Opposition", "Face the enemy king with one square between, pieces mostly gone", (m) => m.ply.role === "king" && m.pos.board.occupied.size() <= 10 && distance(m.king, m.foeKing) === 2 && (fileOf(m.king) === fileOf(m.foeKing) || m.king >> 3 === m.foeKing >> 3)),
  feat("Frequent flyer", "Move your king fifteen times", (m) => m.mine.filter(({ role }) => role === "king").length === 15),
  ]),
  ...group("Promotions", [
  feat("Level up", "Promote a pawn", (m) => m.ply.promotion !== null),
  feat("Secret knight", "Promote to a knight", (m) => m.ply.promotion === "knight", BIG),
  feat("Humble rook", "Promote to a rook", (m) => m.ply.promotion === "rook", BIG),
  feat("Why a bishop?", "Promote to a bishop", (m) => m.ply.promotion === "bishop", BIG),
  feat("Smash and crown", "Promote with a capture", (m) => m.ply.promotion !== null && m.ply.captured !== null),
  feat("Coronation check", "Promote with check", (m) => m.ply.promotion !== null && m.ply.check && !m.mate),
  feat("Two queens", "Have two queens at once", (m) => m.my("queen").size() === 2),
  feat("Queendom", "Have three queens at once", (m) => m.my("queen").size() >= 3, BIG),
  feat("Early bird", "Promote by move twenty", (m) => m.ply.promotion !== null && m.number <= 20, BIG),
  ]),
  ...group("Checkmates", [
  feat("Checkmate", "Deliver checkmate", (m) => m.mate),
  feat("Queen's kiss", "Mate with a protected queen right next to the king", (m) => m.mateBy("queen") && distance(m.checkers.first()!, m.foeKing) === 1),
  feat("Queen mate", "Mate with your queen", (m) => m.mateBy("queen")),
  feat("Rook mate", "Mate with a rook", (m) => m.mateBy("rook")),
  feat("Bishop mate", "Mate with a bishop", (m) => m.mateBy("bishop"), BIG),
  feat("Knight mate", "Mate with a knight", (m) => m.mateBy("knight"), BIG),
  feat("Pawn mate", "Mate with a pawn", (m) => m.mateBy("pawn"), BIG),
  feat("Fool's mate", "Mate in two moves as Black", (m) => m.mate && m.plies.length === 4, BIG),
  feat("Scholar's mate", "Mate on f7 (f2 as Black) with your queen by move five", (m) => m.mateBy("queen") && m.number <= 5 && m.ply.to === m.at(5, 6), BIG),
  feat("Smothered mate", "Mate with a knight while the king is boxed in by its own pieces", (m) => m.mateBy("knight") && m.kingRing().subsetOf(m.pos.board[m.foe]), BIG),
  feat("Back-rank mate", "Mate with a rook or queen on the back rank, the king stuck behind its pawns", (m) => {
    const from = m.checkers.singleSquare();
    return m.mate && from !== undefined && ["rook", "queen"].includes(m.checkerRole()!) && m.rank(from) === 7 && m.rank(m.foeKing) === 7 && m.kingRing().intersect(m.their("pawn")).size() >= 2;
  }, BIG),
  feat("Ladder mate", "Mate on the edge with two rooks, or rook and queen, on neighboring lines", (m) => {
    const from = m.checkers.singleSquare();
    if (!m.mate || from === undefined || !["rook", "queen"].includes(m.checkerRole()!)) return false;
    const heavy = m.my("rook").union(m.my("queen")).without(from);
    const line = (s: Square) => (from >> 3 === m.foeKing >> 3 ? s >> 3 : fileOf(s));
    return m.foeKingOnEdge() && [...heavy].some((s) => Math.abs(line(s) - line(from)) === 1) && m.kingRing().isDisjoint(m.pos.board[m.foe]);
  }, BIG),
  feat("Epaulette mate", "Mate a king with its own rooks at both shoulders", (m) => m.mateBy("queen") && fileOf(m.foeKing) > 0 && fileOf(m.foeKing) < 7 && m.their("rook").has(m.foeKing - 1) && m.their("rook").has(m.foeKing + 1), BIG),
  feat("Arabian mate", "Mate a cornered king with a rook next to it, protected by a knight", (m) => m.mateBy("rook") && m.foeKingInCorner() && distance(m.checkers.first()!, m.foeKing) === 1 && [...m.my("knight")].some((s) => m.reach(s).has(m.checkers.first()!)), BIG),
  feat("Anastasia's mate", "Mate on the side of the board with a rook and a knight on e7", (m) => m.mate && ["rook", "queen"].includes(m.checkerRole()!) && [0, 7].includes(fileOf(m.foeKing)) && m.has("knight", m.at(fileOf(m.foeKing) === 7 ? 4 : 3, 6)), BIG),
  feat("Boden's mate", "Mate with two bishops on crossing diagonals", (m) => m.mateBy("bishop") && m.my("bishop").size() >= 2 && m.kingRing().intersects(m.pos.board[m.foe]) && [...m.my("bishop").diff(m.checkers)].some((s) => m.reach(s).intersects(m.kingRing())), BIG),
  feat("Opera mate", "Mate on the back rank with a rook protected by a bishop", (m) => m.mateBy("rook") && m.rank(m.foeKing) === 7 && distance(m.checkers.first()!, m.foeKing) === 1 && [...m.my("bishop")].some((s) => m.reach(s).has(m.checkers.first()!)), BIG),
  feat("Légal's mate", "Mate with knights and bishops by move twelve after giving up your queen", (m) => m.mate && m.number <= 12 && m.my("queen").isEmpty() && ["knight", "bishop"].includes(m.checkerRole() ?? ""), BIG),
  feat("Double-check mate", "Mate with two pieces at once", (m) => m.mate && m.checkers.moreThanOne(), BIG),
  feat("Discovered mate", "Mate by moving a piece out of the way", (m) => m.mate && m.discovered(), BIG),
  feat("King mate", "Mate with a king move, castling included", (m) => m.mate && m.ply.role === "king", BIG),
  feat("Castle mate", "Mate by castling", (m) => m.mate && m.ply.castle !== null, BIG),
  feat("En passant mate", "Mate with an en passant capture", (m) => m.mate && m.ply.enPassant, BIG),
  feat("Crowning blow", "Mate by promoting", (m) => m.mate && m.ply.promotion !== null, BIG),
  feat("Final bite", "Mate with a capture", (m) => m.mate && m.ply.captured !== null),
  feat("Corner pocket", "Mate a king in the corner", (m) => m.mate && m.foeKingInCorner()),
  feat("Midboard mate", "Mate a king away from the edge", (m) => m.mate && !m.foeKingOnEdge(), BIG),
  feat("Ten-move takedown", "Mate by move ten", (m) => m.mate && m.number <= 10, BIG),
  feat("Quick work", "Mate by move twenty", (m) => m.mate && m.number <= 20),
  feat("Long time coming", "Mate on move sixty or later", (m) => m.mate && m.number >= 60),
  feat("Brains over brawn", "Mate while five or more points of material down", (m) => m.mate && m.lead() <= -5, BIG),
  feat("Who needs a queen?", "Mate without a queen while your opponent has one", (m) => m.mate && m.my("queen").isEmpty() && m.their("queen").nonEmpty(), BIG),
  ]),
];

const won = (f: Finish) => f.result.winner === f.me;
const drew = (f: Finish) => f.result.winner === null;
const lostPieces = (f: Finish) => f.plies.filter((ply) => ply.color !== f.me && ply.captured);
const moveCount = (f: Finish) => Math.ceil(f.plies.length / 2);

export const END_FEATS: EndFeat[] = [
  ending("Good game", "Finish a game", () => true),
  ending("Winner", "Win a game", won),
  ending("White knight", "Win as White", (f) => won(f) && f.me === "white"),
  ending("Black belt", "Win as Black", (f) => won(f) && f.me === "black"),
  ending("Beat the clock", "Win on time", (f) => won(f) && f.result.reason === "timeout"),
  ending("They gave up", "Win by resignation", (f) => won(f) && f.result.reason === "resign"),
  ending("Buzzer beater", "Win with under three seconds left", (f) => won(f) && f.clockMs < 3_000, BIG),
  ending("Perfect", "Win without losing a piece (pawns don't count)", (f) => won(f) && f.plies.length >= 20 && lostPieces(f).every(({ captured }) => captured === "pawn"), BIG),
  ending("Flawless victory", "Win without losing anything at all", (f) => won(f) && f.plies.length >= 14 && lostPieces(f).length === 0, BIG),
  ending("Comeback kid", "Win after being five points of material down", (f) => won(f) && f.worstDeficit >= 5, BIG),
  ending("Back from the dead", "Win after being nine points of material down", (f) => won(f) && f.worstDeficit >= 9, BIG),
  ending("Robot slayer", "Beat the easy bot", (f) => won(f) && f.opponent === "easy"),
  ending("Circuit breaker", "Beat the medium bot", (f) => won(f) && f.opponent === "medium", BIG),
  ending("Singularity cancelled", "Beat the hard bot", (f) => won(f) && f.opponent === "hard", BIG),
  ending("Human victory", "Beat another person", (f) => won(f) && f.opponent === "human"),
  ending("Sweet revenge", "Win a rematch after losing the game before it", (f) => won(f) && f.grudge, BIG),
  ending("Crowd pleaser", "Win with someone watching", (f) => won(f) && f.watched),
  ending("Scrambled", "Win a game of Chess960", (f) => won(f) && f.chess960),
  ending("Stalemate", "Finish a game in stalemate", (f) => f.result.reason === "stalemate"),
  ending("Great escape", "Draw while five points of material down", (f) => drew(f) && f.worstDeficit >= 5 && materialLead(f.pos, f.me) <= -5, BIG),
  ending("Groundhog day", "Draw by repetition", (f) => f.result.reason === "threefold"),
  ending("Nothing left", "Draw because neither side can mate", (f) => f.result.reason === "material"),
  ending("Fifty shades of shuffle", "Draw by the 50-move rule", (f) => f.result.reason === "fifty", BIG),
  ending("Going the distance", "Play a fifty-move game", (f) => moveCount(f) >= 50),
  ending("Marathon", "Play a hundred-move game", (f) => moveCount(f) >= 100, BIG),
  ending("Bloodbath", "Finish with six or fewer pieces on the board", (f) => f.pos.board.occupied.size() <= 6),
  ending("Crowded house", "Finish with twenty-eight or more pieces on the board", (f) => f.pos.board.occupied.size() >= 28 && f.plies.length >= 10),
  ending("Shorted out", "Get mated by move ten", (f) => f.result.winner === other(f.me) && f.result.reason === "checkmate" && moveCount(f) <= 10),
];

const MOVE_AND_END = new Map([...MOVE_FEATS, ...END_FEATS].map(({ id, name }) => [id, name]));
const extra = (group: string, id: string, name: string, how: string): Feat => ({ id, name, how, group, big: BIG });

/** By length. */
export const STREAK_BADGES: Record<number, Feat> = {
  3: extra("Streaks", "on-fire", "On fire", "Win three games in a row"),
  5: extra("Streaks", "unstoppable", "Unstoppable", "Win five games in a row"),
  10: extra("Streaks", "gone-nuclear", "Gone nuclear", "Win ten games in a row"),
};
/** For games against people. Each comes with a goo. */
export const RANK_BADGES = RANK_GOOS.map(({ name, rating, badge }) => ({ ...extra("Ratings", badge, `${name} unlocked`, `Reach ${rating} against people`), rating }));
export const DARE_STREAK_BADGES: Record<number, Feat> = {
  2: extra("Streaks", "double-dare", "Double dare", "Do the daily dare two days running"),
  ...Object.fromEntries(DARE_RUNS.map(({ days, badge, title }) => [days, extra("Streaks", badge, title, dareRunHow(days))])),
};
export const DARE_BADGES = DARES.map(({ id, text }) => extra("Dares", id, `Dared: ${MOVE_AND_END.get(id.slice("dare:".length))}`, `On its day: ${text.toLowerCase()}`));
export const STORY_BADGES = MISSIONS.map(({ id, title, goal }) => extra("Story", `story:${id}`, title, goal.text));

export const FEATS: Feat[] = [
  ...MOVE_FEATS,
  ...END_FEATS,
  ...STORY_BADGES,
  ...DARE_BADGES,
  ...RANK_BADGES,
  ...Object.values(STREAK_BADGES),
  ...Object.values(DARE_STREAK_BADGES),
];

/** Whether a single move completes a pattern, ignoring everything before it. `move` must be legal. */
export function completes(id: string, before: Chess, uci: string): boolean {
  const { ply, pos } = playPly(before, uci);
  return MOVE_FEATS.find((feat) => feat.id === id)!.test(new Moment(ply, [ply], before, pos));
}

function materialLead(pos: Chess, color: Color): number {
  return (Object.keys(VALUE) as Role[]).reduce(
    (sum, role) => sum + VALUE[role] * (pos.board.pieces(color, role).size() - pos.board.pieces(other(color), role).size()),
    0,
  );
}

function playPly(before: Chess, uci: string): { ply: Ply; pos: Chess } {
  const move = parseUci(uci) as NormalMove;
  const color = before.turn;
  const castle = castlingSide(before, move) ?? null;
  const role = before.board.getRole(move.from)!;
  const enPassant = role === "pawn" && fileOf(move.from) !== fileOf(move.to) && !before.board.occupied.has(move.to);
  const pos = before.clone();
  pos.play(move);
  const ply: Ply = {
    color,
    role,
    from: move.from,
    to: castle ? kingCastlesTo(color, castle) : move.to,
    captured: castle ? null : enPassant ? "pawn" : (before.board.getRole(move.to) ?? null),
    promotion: move.promotion ?? null,
    castle,
    enPassant,
    check: pos.isCheck(),
  };
  return { ply, pos };
}

/** Follows one game. Each feat counts once per player per game. */
export class FeatTracker {
  private plies: Ply[] = [];
  private positions: Chess[];
  private done = new Set<string>();

  constructor(start = STANDARD) {
    this.positions = [startPosition(start)];
  }

  /** Returns what the mover just achieved. `uci` must be legal and in e1g1 castling form. */
  move(uci: string): Feat[] {
    const before = this.positions.at(-1)!;
    const { ply, pos } = playPly(before, uci);
    this.plies.push(ply);
    this.positions.push(pos);
    const moment = new Moment(ply, this.plies, before, pos);
    return this.claim(ply.color, MOVE_FEATS.filter((feat) => feat.test(moment)));
  }

  finish(me: Color, about: Pick<Finish, "result" | "opponent" | "chess960" | "grudge" | "watched" | "clockMs">): Feat[] {
    const finish: Finish = {
      ...about,
      me,
      plies: this.plies,
      pos: this.positions.at(-1)!,
      // Mid-trade dips don't count: only positions where this player had already replied.
      worstDeficit: -Math.min(...this.positions.filter(({ turn }) => turn !== me).map((pos) => materialLead(pos, me)), 0),
    };
    return this.claim(me, END_FEATS.filter((feat) => feat.test(finish)));
  }

  rewind(ply: number) {
    this.plies.length = ply;
    this.positions.length = ply + 1;
  }

  /** Whether this player has earned a feat in this game. */
  has = (color: Color, id: string) => this.done.has(`${color}:${id}`);

  private claim(color: Color, feats: Feat[]): Feat[] {
    const fresh = feats.filter((feat) => !this.done.has(`${color}:${feat.id}`));
    fresh.forEach((feat) => this.done.add(`${color}:${feat.id}`));
    return fresh.map(({ id, name, how, group, big }) => ({ id, name, how, group, big }));
  }
}
