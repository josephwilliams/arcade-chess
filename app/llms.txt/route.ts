import { GUIDE } from "@/lib/guide";

export const GET = () => new Response(GUIDE, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
