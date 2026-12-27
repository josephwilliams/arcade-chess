import { SITE_URL } from "@/lib/site";

const TEXT = `# Page not found

There's nothing at this address. Start at ${SITE_URL}/llms.txt, or see every page in ${SITE_URL}/sitemap.xml.
`;

export const GET = () => new Response(TEXT, { status: 404, headers: { "Content-Type": "text/markdown; charset=utf-8", Vary: "Accept" } });
