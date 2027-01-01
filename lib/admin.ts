import { currentUser } from "@clerk/nextjs/server";

interface EmailAddress {
  emailAddress: string;
  verification: { status: string } | null;
}

/** Whether any of these addresses is verified and in the comma-separated list. An empty list lets no one in. */
export function isAdminEmail(addresses: readonly EmailAddress[], list = process.env.ADMIN_EMAILS ?? ""): boolean {
  const allowed = new Set(
    list
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
  return addresses.some(({ emailAddress, verification }) => verification?.status === "verified" && allowed.has(emailAddress.trim().toLowerCase()));
}

/**
 * The signed-in user, if one of their verified email addresses is in ADMIN_EMAILS (set on Vercel, so it isn't in the
 * public source). Null for everyone else.
 */
export async function adminUser() {
  const user = await currentUser();
  return user && isAdminEmail(user.emailAddresses) ? user : null;
}
