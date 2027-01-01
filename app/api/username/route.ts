import { clerkClient, currentUser } from "@clerk/nextjs/server";
import { z } from "zod";
import { forbidden, fromThisSite, readJson } from "@/lib/http";
import { usernameProblem } from "@/shared/usernames";

const Body = z.object({ username: z.string().max(64) });

const reply = (error: string | null, status = 200) => Response.json({ error }, { status });

/**
 * Picks or changes a username. Picking one is free, and so is replacing one that isn't allowed; changing an allowed
 * one can only happen once.
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return forbidden();
  const user = await currentUser();
  if (!user) return reply("Sign in first.", 401);
  const body = await readJson(request, Body);
  if (!body) return reply("Pick a username.", 400);
  const { username } = body;
  const problem = usernameProblem(username);
  if (problem) return reply(problem, 400);
  const switching = Boolean(user.username && !usernameProblem(user.username));
  if (switching && user.username === username) return reply(null);
  if (switching && user.publicMetadata.renamed) return reply("You've already changed your username once.", 403);

  const clerk = await clerkClient();
  // The one change is used up before it's made, and given back if it fails, so two requests at once can't both rename.
  if (switching) await clerk.users.updateUserMetadata(user.id, { publicMetadata: { renamed: true } });
  try {
    await clerk.users.updateUser(user.id, { username });
  } catch (error) {
    if (switching) await clerk.users.updateUserMetadata(user.id, { publicMetadata: { renamed: false } });
    const code = (error as { errors?: { code?: string }[] }).errors?.[0]?.code;
    if (code === "form_identifier_exists") return reply("That username is taken.", 409);
    console.error("Could not set a username:", error);
    return reply("That username can't be used. Try another.", 400);
  }
  return reply(null);
}
