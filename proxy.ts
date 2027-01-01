import { clerkClient, clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { isAdminEmail } from "@/lib/admin";
import { needsConsent } from "@/lib/consent";

/**
 * Lets pages and routes ask Clerk who's signed in. Nothing is locked here but /internal: guests can play. Also notes
 * whether a visitor is somewhere Analytics has to ask first (the EU, EEA, UK and Switzerland), in a cookie the page
 * can read.
 */
export default clerkMiddleware(async (auth, request) => {
  // Everyone but an admin gets the ordinary 404, with a 404 status, before the page runs. The page checks again.
  if (request.nextUrl.pathname.startsWith("/internal")) {
    const { userId } = await auth();
    const user = userId ? await (await clerkClient()).users.getUser(userId) : null;
    if (!user || !isAdminEmail(user.emailAddresses)) return NextResponse.rewrite(new URL("/404", request.url), { status: 404 });
  }

  if (request.cookies.has("region")) return;
  const response = NextResponse.next();
  const country = request.headers.get("x-vercel-ip-country");
  response.cookies.set("region", needsConsent(country) ? "ask" : "open", { path: "/", sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 * 30 });
  return response;
});

export const config = {
  matcher: [
    // Skip Next.js internals and static files.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|mp3|ogg|wav|wasm)).*)",
    "/(api|trpc)(.*)",
  ],
};
