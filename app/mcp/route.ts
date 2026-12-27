import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { SERVER_INFO, TOOLS } from "@/lib/mcp";

const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const answer = (result: object) => ({ content: [{ type: "text" as const, text: JSON.stringify(result) }] });

const handler = createMcpHandler(
  (server) => {
    const { get_rules, list_badges, list_openings } = TOOLS;
    server.registerTool("get_rules", { title: get_rules.title, description: get_rules.description, inputSchema: z.object({}), annotations }, async () =>
      answer(get_rules.run()),
    );
    for (const [name, tool] of Object.entries({ list_badges, list_openings })) {
      const inputSchema = z.object({ query: z.string().max(100).optional().describe("Only return entries containing this text") });
      server.registerTool(name, { title: tool.title, description: tool.description, inputSchema, annotations }, async ({ query }) => answer(tool.run(query)));
    }
  },
  { serverInfo: SERVER_INFO },
);

export { handler as GET, handler as POST };
