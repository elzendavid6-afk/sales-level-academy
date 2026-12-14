import "server-only";
import postgres from "postgres";
import { randomUUID } from "node:crypto";

// Counts every provider request, including failed requests. Adjust only after
// measuring provider cost. One user can have one request in flight at a time.
const DAILY_REQUEST_LIMIT = 120;
let client: ReturnType<typeof postgres> | undefined;
function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Quota database is not configured");
  if (!client) client = postgres(url, { max: 1, idle_timeout: 20, connect_timeout: 10, ssl: "require" });
  return client;
}
export async function reserveAiCall(userId: string): Promise<string | null> {
  const sql = db();
  return sql.begin(async tx => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
    await tx`DELETE FROM academy_ai_calls WHERE user_id = ${userId} AND created_at < now() - interval '24 hours'`;
    const result = await tx<{count: number; inFlight: number}[]>`
      SELECT count(*)::int AS count,
        count(*) FILTER (WHERE finished_at IS NULL AND lease_until > now())::int AS "inFlight"
      FROM academy_ai_calls WHERE user_id = ${userId} AND created_at > now() - interval '24 hours'`;
    if (result[0].count >= DAILY_REQUEST_LIMIT || result[0].inFlight > 0) return null;
    const id = randomUUID();
    await tx`INSERT INTO academy_ai_calls (id,user_id,lease_until) VALUES (${id},${userId}, now() + interval '120 seconds')`;
    return id;
  });
}
export async function releaseAiCall(userId: string, id: string): Promise<void> {
  const sql = db();
  await sql`UPDATE academy_ai_calls SET finished_at = now() WHERE id = ${id} AND user_id = ${userId}`;
}
