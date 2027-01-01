import { currentUser } from "@clerk/nextjs/server";
import { forbidden, fromThisSite } from "@/lib/http";
import { makePass } from "@/lib/pass";
import { usernameProblem } from "@/shared/usernames";

/** A signed-in player's pass to the game server, and what the browser needs to know about their username. */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return forbidden();
  const user = await currentUser();
  if (!user) return Response.json({ pass: null }, { headers: { "Cache-Control": "no-store" } });
  // A name picked on Clerk's own sign-up form hasn't been through the filter yet.
  const name = user.username && !usernameProblem(user.username) ? user.username : null;
  return Response.json(
    { pass: await makePass({ id: user.id, name }), id: user.id, name, canRename: !user.publicMetadata.renamed },
    { headers: { "Cache-Control": "no-store" } },
  );
}
