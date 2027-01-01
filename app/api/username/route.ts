import { clerkClient, currentUser } from "@clerk/nextjs/server";
import { usernameProblem } from "@/shared/usernames";

const reply = (error: string | null, status = 200) => Response.json({ error }, { status });

/**
 * Picks or changes a username. Picking one is free, and so is replacing one that isn't allowed; changing an allowed
 * one can only happen once.
 */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return reply("Sign in first.", 401);
  const { username } = (await request.json().catch(() => ({}))) as { username?: unknown };
  if (typeof username !== "string") return reply("Pick a username.", 400);
  const problem = usernameProblem(username);
  if (problem) return reply(problem, 400);
  const switching = Boolean(user.username && !usernameProblem(user.username));
  if (switching && user.username === username) return reply(null);
  if (switching && user.publicMetadata.renamed) return reply("You've already changed your username once.", 403);

  const clerk = await clerkClient();
  try {
    await clerk.users.updateUser(user.id, { username });
  } catch (error) {
    const code = (error as { errors?: { code?: string }[] }).errors?.[0]?.code;
    if (code === "form_identifier_exists") return reply("That username is taken.", 409);
    console.error("Could not set a username:", error);
    return reply("That username can't be used. Try another.", 400);
  }
  if (switching) await clerk.users.updateUserMetadata(user.id, { publicMetadata: { renamed: true } });
  return reply(null);
}
