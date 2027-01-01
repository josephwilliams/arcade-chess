import type { z } from "zod";

/**
 * Whether a request came from this site's own pages. Browsers send Sec-Fetch-Site and Origin on every cross-site
 * POST, so a page elsewhere can't use a visitor's cookies here. Requests from servers send neither and pass: they
 * have no visitor's cookies to borrow.
 */
export function fromThisSite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export const forbidden = () => Response.json({ error: "Not from this site." }, { status: 403 });

/** The body as JSON matching `schema`, or null: too big, not JSON, or not the right shape. */
export async function readJson<T extends z.ZodType>(request: Request, schema: T, maxBytes = 4096): Promise<z.infer<T> | null> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return null;
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) return null;
  const text = await request.text().catch(() => null);
  if (text === null || text.length > maxBytes) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
