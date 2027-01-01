import { verifyWebhook } from "@clerk/nextjs/webhooks";
import type { NextRequest } from "next/server";
import { forgetPlayer } from "@/lib/forget";

/** Clerk's webhook, signed with CLERK_WEBHOOK_SIGNING_SECRET. A deleted account's game data goes with it. */
export async function POST(request: NextRequest) {
  let event;
  try {
    event = await verifyWebhook(request);
  } catch {
    return new Response("Bad signature", { status: 400 });
  }
  // Throws on failure, so Clerk tries again later.
  if (event.type === "user.deleted" && event.data.id) await forgetPlayer(event.data.id);
  return new Response(null, { status: 204 });
}
