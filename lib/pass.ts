import { jwtVerify, SignJWT } from "jose";

/**
 * A signed-in player's pass to the game server: who they are, from Clerk, and their username. The website signs it,
 * the game server checks it, with a secret only they share. It's short-lived; the browser asks for a new one each time
 * it connects.
 */
export interface Pass {
  /** Clerk's user id. */
  id: string;
  /** Null until they've picked an allowed one. */
  name: string | null;
}

const LIFETIME = "10m";

function secret(): Uint8Array | null {
  const text = process.env.PLAYER_PASS_SECRET;
  return text ? new TextEncoder().encode(text) : null;
}

export async function makePass({ id, name }: Pass): Promise<string> {
  const key = secret();
  if (!key) throw new Error("PLAYER_PASS_SECRET is not set");
  return new SignJWT({ name }).setProtectedHeader({ alg: "HS256" }).setSubject(id).setIssuedAt().setExpirationTime(LIFETIME).sign(key);
}

/** Null for a pass that's forged, expired or malformed, or when this server has no secret to check it with. */
export async function readPass(pass: string): Promise<Pass | null> {
  const key = secret();
  if (!key) return null;
  try {
    const { payload } = await jwtVerify(pass, key, { algorithms: ["HS256"] });
    if (typeof payload.sub !== "string" || payload.forget || payload.admin || payload.load !== undefined) return null;
    return { id: payload.sub, name: typeof payload.name === "string" ? payload.name : null };
  } catch {
    return null;
  }
}

/** The game server's own name for a signed-in player. A guest's browser token can never look like this. */
export const memberToken = (id: string) => `member:${id}`;
export const isMember = (token: string | null | undefined): token is string => Boolean(token?.startsWith("member:"));

/** Lets the website tell the game server that an account was deleted. Good for a minute, and never as a pass. */
export async function makeForgetPass(id: string): Promise<string> {
  const key = secret();
  if (!key) throw new Error("PLAYER_PASS_SECRET is not set");
  return new SignJWT({ forget: true }).setProtectedHeader({ alg: "HS256" }).setSubject(id).setIssuedAt().setExpirationTime("1m").sign(key);
}

/** The Clerk id of the account to forget, or null. */
export async function readForgetPass(pass: string): Promise<string | null> {
  const key = secret();
  if (!key) return null;
  try {
    const { payload } = await jwtVerify(pass, key, { algorithms: ["HS256"] });
    return payload.forget === true && !payload.admin && typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

/** Lets the admin dashboard ask the game server for its numbers. Good for a minute, and never as a pass. */
export async function makeAdminPass(): Promise<string> {
  const key = secret();
  if (!key) throw new Error("PLAYER_PASS_SECRET is not set");
  return new SignJWT({ admin: true }).setProtectedHeader({ alg: "HS256" }).setSubject("admin").setIssuedAt().setExpirationTime("1m").sign(key);
}

export async function readAdminPass(pass: string): Promise<boolean> {
  const key = secret();
  if (!key) return false;
  try {
    const { payload } = await jwtVerify(pass, key, { algorithms: ["HS256"] });
    return payload.admin === true;
  } catch {
    return false;
  }
}

/** What the game server tells the website with each keep-awake, since the last one. */
export interface ServerReport {
  /** The busiest minute, in cores busy: the next session is sized by it. */
  load: number;
  /** The most people connected at once. */
  playing: number;
  /** Games played, ever. */
  games: number;
}

const isCount = (n: unknown, max: number): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n < max;

/** Signed, so nobody else can move the server's size or set off an alert. Good for a minute. */
export async function makeServerReport({ load, playing, games }: ServerReport): Promise<string> {
  const key = secret();
  if (!key) throw new Error("PLAYER_PASS_SECRET is not set");
  return new SignJWT({ load, playing, games }).setProtectedHeader({ alg: "HS256" }).setSubject("game-server").setIssuedAt().setExpirationTime("1m").sign(key);
}

/** A genuine report, or null. */
export async function readServerReport(report: string): Promise<ServerReport | null> {
  const key = secret();
  if (!key) return null;
  try {
    const { payload } = await jwtVerify(report, key, { algorithms: ["HS256"] });
    const { load, playing, games, sub, admin, forget } = payload;
    if (sub !== "game-server" || admin || forget || !isCount(load, 1000) || !isCount(playing, 1e7) || !isCount(games, 1e12)) return null;
    return { load, playing, games };
  } catch {
    return null;
  }
}
