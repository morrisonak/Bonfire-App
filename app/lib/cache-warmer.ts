import { byDomain } from "../config/agencies";
import { fetchAgencyData } from "./api-client";
import { upsertAgencyCache } from "./cache-store";

// Keep portal calls serial and leave time for a final 12-second request.
export async function warmCache({ DB }: { DB: D1Database }): Promise<void> {
  const now = Date.now();
  const stop = now + 44_000;
  const lastLimit = await DB.prepare(
    "SELECT MAX(last_attempt) AS ts FROM agency_directory WHERE last_error LIKE '%HTTP 429%'",
  ).first<number>("ts");
  if (lastLimit && now - lastLimit < 60_000) return;

  // The first pass prioritizes transit. Retry throttled portals after five
  // minutes, never retry a 429 in the same run and never discard good data.
  const { results } = await DB.prepare(`
    SELECT domain,last_attempt FROM agency_directory WHERE kind != 'external'
    ORDER BY CASE WHEN last_error LIKE '%HTTP 429%' AND last_attempt < ? THEN 0 ELSE 1 END,
      last_attempt, CASE WHEN category='transit' THEN 0 ELSE 1 END, domain
    LIMIT 15
  `)
    .bind(now - 300_000)
    .all<{ domain: string; last_attempt: number }>();
  const limit = lastLimit && now - lastLimit < 300_000 ? 5 : 15;
  for (const { domain } of results.slice(0, limit)) {
    if (Date.now() >= stop) break;
    const agency = byDomain.get(domain);
    if (!agency || agency.external) continue;
    const result = await fetchAgencyData(agency);
    let error = result.error;
    if (!error) {
      try {
        await upsertAgencyCache(DB, result, 86_400_000);
      } catch {
        error = "Cache write failed";
      }
    }
    await DB.prepare("UPDATE agency_directory SET last_attempt=?, last_error=? WHERE domain=?")
      .bind(Date.now(), error, domain)
      .run();
    if (error?.includes("429")) break;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}
