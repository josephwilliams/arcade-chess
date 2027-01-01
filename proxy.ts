import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { needsConsent } from "@/lib/consent";

/**
 * Lets pages and routes ask Clerk who's signed in. Nothing is locked here: guests can play. Also notes whether a
 * visitor is somewhere Analytics has to ask first (the EU, EEA, UK and Switzerland), in a cookie the page can read.
 */
export default clerkMiddleware((_auth, request) => {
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
