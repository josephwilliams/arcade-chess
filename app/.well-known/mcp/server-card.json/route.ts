import { SERVER_INFO, TOOLS } from "@/lib/mcp";
import { SITE_URL } from "@/lib/site";

/** Lets agents find the MCP server from the domain alone. */
export function GET() {
  return Response.json(
    {
      $schema: "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
      serverInfo: SERVER_INFO,
      description: SERVER_INFO.description,
      documentationUrl: `${SITE_URL}/llms.txt`,
      transport: { type: "streamable-http", endpoint: "/mcp" },
      remotes: [{ type: "streamable-http", url: `${SITE_URL}/mcp` }],
      authentication: { required: false },
      tools: Object.entries(TOOLS).map(([name, { title, description }]) => ({ name, title, description })),
    },
    { headers: { "Access-Control-Allow-Origin": "*" } },
  );
}
