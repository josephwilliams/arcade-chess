import { z } from "zod";
import { adminUser } from "@/lib/admin";
import { setScale } from "@/lib/gameServer";
import { SIZES } from "@/shared/scale";
import { forbidden, fromThisSite, readJson } from "@/lib/http";
import { SITE_URL } from "@/lib/site";

export const maxDuration = 60;

const Body = z.object({
  setting: z.union([z.literal("auto"), z.union(SIZES.map((size) => z.literal(size)) as [z.ZodLiteral<1>, z.ZodLiteral<2>, z.ZodLiteral<4>, z.ZodLiteral<8>])]),
  restart: z.boolean(),
});

/** Sets the game server's size from the admin page: at its next wake, or now with a restart. */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return forbidden();
  // Like the page, it doesn't admit it's here to anyone else.
  if (!(await adminUser())) return new Response(null, { status: 404 });
  const body = await readJson(request, Body);
  if (!body) return Response.json({ error: "Pick a size." }, { status: 400 });
  if (!process.env.VERCEL) return Response.json({ error: "Only the hosted game server has a size." }, { status: 400 });
  try {
    return Response.json(await setScale(body.setting, body.restart, SITE_URL));
  } catch (error) {
    console.error("Could not resize the game server:", error);
    return Response.json({ error: error instanceof Error ? error.message : "Could not resize the game server." }, { status: 500 });
  }
}
