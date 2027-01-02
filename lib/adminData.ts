import { clerkClient } from "@clerk/nextjs/server";
import type { ServerStats } from "@/shared/admin";
import { askGameServer } from "./askGameServer";
import type { ScaleState } from "@/shared/scale";
import { scaleState } from "./gameServer";
import { makeAdminPass } from "./pass";

export interface AdminUser {
  id: string;
  username: string | null;
  email: string | null;
  signedUpWith: string;
  createdAt: number;
  lastSignInAt: number | null;
}

export interface AdminIssue {
  id: string;
  title: string;
  project: string;
  count: number;
  users: number;
  lastSeen: string;
  link: string;
  level: string;
}

/** Each part is its data, or why it couldn't be had. */
export type Part<T> = { ok: true; data: T } | { ok: false; error: string };

export interface AdminData {
  at: number;
  server: Part<ServerStats>;
  users: Part<{ total: number; recent: AdminUser[] }>;
  errors: Part<{ issues: AdminIssue[]; byDay: { day: string; events: number }[] }>;
  /** The game server's size and what it's set to. Only the hosted one has one. */
  scale: Part<ScaleState>;
}

const part = async <T>(work: () => Promise<T>): Promise<Part<T>> => {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
};

const SENTRY_ORG = "dilo-kh";
const SENTRY_PROJECTS = { web: "4512703786778624", server: "4512703795298304" };

async function users() {
  const clerk = await clerkClient();
  const [total, list] = await Promise.all([clerk.users.getCount(), clerk.users.getUserList({ orderBy: "-created_at", limit: 500 })]);
  return {
    total,
    recent: list.data.map((user) => ({
      id: user.id,
      username: user.username,
      email: user.primaryEmailAddress?.emailAddress ?? null,
      signedUpWith: user.externalAccounts[0]?.provider.replace(/^oauth_/, "") ?? (user.passwordEnabled ? "password" : "email"),
      createdAt: user.createdAt,
      lastSignInAt: user.lastSignInAt,
    })),
  };
}

/** Unresolved issues in both projects over 14 days, and events per day. Needs SENTRY_READ_TOKEN. */
async function errors() {
  const token = process.env.SENTRY_READ_TOKEN;
  if (!token) throw new Error("SENTRY_READ_TOKEN isn't set");
  const query = new URLSearchParams({ statsPeriod: "14d", groupStatsPeriod: "14d", query: "is:unresolved", limit: "50" });
  for (const id of Object.values(SENTRY_PROJECTS)) query.append("project", id);
  const response = await fetch(`https://us.sentry.io/api/0/organizations/${SENTRY_ORG}/issues/?${query}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Sentry answered ${response.status}`);
  const raw = (await response.json()) as {
    id: string;
    title: string;
    project: { slug: string };
    count: string;
    userCount: number;
    lastSeen: string;
    permalink: string;
    level: string;
    stats?: { "14d"?: [number, number][] };
  }[];
  const days = new Map<string, number>();
  for (let i = 13; i >= 0; i--) days.set(new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10), 0);
  for (const issue of raw) {
    for (const [at, n] of issue.stats?.["14d"] ?? []) {
      const day = new Date(at * 1000).toISOString().slice(0, 10);
      if (days.has(day)) days.set(day, days.get(day)! + n);
    }
  }
  return {
    issues: raw.map((issue) => ({
      id: issue.id,
      title: issue.title,
      project: issue.project.slug,
      count: Number(issue.count),
      users: issue.userCount,
      lastSeen: issue.lastSeen,
      link: issue.permalink,
      level: issue.level,
    })),
    byDay: [...days].map(([day, events]) => ({ day, events })),
  };
}

export async function loadAdminData(): Promise<AdminData> {
  const [server, clerk, sentry, scale] = await Promise.all([
    part(async () => (await askGameServer({ t: "admin", pass: await makeAdminPass() }, "stats")).stats),
    part(users),
    part(errors),
    part(async () => {
      if (!process.env.VERCEL) throw new Error("only the hosted game server has a size");
      return scaleState();
    }),
  ]);
  return { at: Date.now(), server, users: clerk, errors: sentry, scale };
}
