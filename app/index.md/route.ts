import { GUIDE } from "@/lib/guide";

/** What the home page answers when an agent asks for Markdown. See the rewrites in next.config.ts. */
export const GET = () => new Response(GUIDE, { headers: { "Content-Type": "text/markdown; charset=utf-8", Vary: "Accept" } });
