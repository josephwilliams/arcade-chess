/** The owner's Tinyowl team: alerts go to its Arcade Chess group only. */
const WEBHOOK = "https://www.tinyowl.io/api/webhook/c8e7f085-8929-4184-ae2e-5d1f1b324c18";
const GROUP = "arcade-chess";

/** Pings the owner's phone. Never throws: an alert that can't be sent is logged, and nothing else waits on it. */
export async function notify(title: string, body: string): Promise<boolean> {
  const key = process.env.TINYOWL_API_KEY;
  if (!key) return false;
  try {
    const response = await fetch(WEBHOOK, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ title: `♟️ Arcade Chess: ${title}`, body, groups: [GROUP] }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) console.error("Tinyowl would not take an alert:", response.status);
    return response.ok;
  } catch (error) {
    console.error("Could not reach Tinyowl:", error instanceof Error ? error.message : error);
    return false;
  }
}
