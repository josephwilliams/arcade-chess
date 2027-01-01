import { askGameServer } from "./askGameServer";
import { makeForgetPass } from "./pass";

/** Tells the game server to erase a deleted account's data. Throws if it didn't confirm, so the webhook is retried. */
export async function forgetPlayer(clerkId: string) {
  await askGameServer({ t: "forget", pass: await makeForgetPass(clerkId) }, "forgotten");
}
