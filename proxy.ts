import { clerkMiddleware } from "@clerk/nextjs/server";

/** Lets pages and routes ask Clerk who's signed in. Nothing is locked here: guests can play. */
export default clerkMiddleware();

export const config = {
  matcher: [
    // Skip Next.js internals and static files.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|mp3|ogg|wav|wasm)).*)",
    "/(api|trpc)(.*)",
  ],
};
