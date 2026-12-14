import postgres from "postgres";
import { randomUUID } from "node:crypto";

type Turn = { user: string; assistant: string };
export type Feedback = { summary: string; strengths: string[]; improvements: string[]; [key: string]: unknown };
type Attempt = {
  id: string; level: number; state: "open" | "completed"; turns: Turn[];
  interactionId: string | null; version: number; score: number | null; feedback: Feedback | null;
};
let client: ReturnType<typeof postgres> | undefined;
function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Progress database is not configured");
  if (!client) client = postgres(url, { max: 1, idle_timeout: 20, connect_timeout: 10, ssl: "require" });
  return client;
}
function validLevel(level: number) {
  if (!Number.isInteger(level) || level < 1 || level > 10) throw new Error("Invalid level");
}
function fromRow(row: any): Attempt {
  return { id: row.id, level: row.level, state: row.state, turns: row.turns,
    interactionId: row.interaction_id, version: row.version, score: row.score, feedback: row.feedback };
}
export async function getProgress(userId: string) {
  const sql = db();
  const levels = await sql<{ level: number; bestScore: number }[]> `SELECT level, best_score AS "bestScore" FROM academy_progress WHERE user_id = ${userId} ORDER BY level`;
  let highestUnlocked = 1;
  for (let n = 1; n < 10; n++) {
    if (levels.find(row => row.level === n)?.bestScore !== 10) break;
    highestUnlocked = n + 1;
  }
  return { highestUnlocked, levels };
}
export async function requireUnlocked(userId: string, level: number) {
  validLevel(level);
  const sql = db();
  const rows = await sql<{count: number}[]> `SELECT count(*)::int AS count FROM academy_progress WHERE user_id = ${userId} AND level < ${level} AND best_score = 10`;
  return rows[0].count === level - 1;
}
export async function createAttempt(userId: string, level: number): Promise<Attempt> {
  validLevel(level);
  const sql = db();
  return sql.begin(async tx => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
    const passed = await tx<{count:number}[]>`SELECT count(*)::int AS count FROM academy_progress WHERE user_id = ${userId} AND level < ${level} AND best_score = 10`;
    if (passed[0].count !== level - 1) throw new Error("Level is locked");
    await tx`DELETE FROM academy_attempts WHERE user_id = ${userId} AND created_at < now() - interval '90 days'`;
    const count = await tx<{count:number}[]>`SELECT count(*)::int AS count FROM academy_attempts WHERE user_id = ${userId} AND created_at > now() - interval '24 hours'`;
    if (count[0].count >= 50) throw new Error("Daily attempt limit reached");
    const id = randomUUID();
    const rows = await tx`INSERT INTO academy_attempts (id,user_id,level) VALUES (${id},${userId},${level}) RETURNING *`;
    return fromRow(rows[0]);
  });
}
export async function getAttempt(userId: string, attemptId: string): Promise<Attempt | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(attemptId)) return null;
  const sql = db();
  const rows = await sql`SELECT * FROM academy_attempts WHERE id = ${attemptId} AND user_id = ${userId} AND created_at > now() - interval '90 days'`;
  return rows.length ? fromRow(rows[0]) : null;
}
export async function appendTurn(userId: string, attemptId: string, turn: Turn & { interactionId: string }, expectedVersion: number): Promise<Attempt | null> {
  if (!Number.isInteger(expectedVersion) || typeof turn.user !== "string" || turn.user.length > 4000 ||
    typeof turn.assistant !== "string" || !turn.assistant.trim() || turn.assistant.length > 4000 ||
    typeof turn.interactionId !== "string" || !turn.interactionId || turn.interactionId.length > 512) throw new Error("Invalid turn");
  const sql = db();
  const entry = JSON.stringify([{ user: turn.user, assistant: turn.assistant }]);
  const rows = await sql`UPDATE academy_attempts SET turns = turns || ${entry}::jsonb, interaction_id = ${turn.interactionId}, version = version + 1
    WHERE id = ${attemptId} AND user_id = ${userId} AND state = 'open' AND version = ${expectedVersion}
      AND jsonb_array_length(turns) < 30 AND created_at > now() - interval '90 days' RETURNING *`;
  return rows.length ? fromRow(rows[0]) : null;
}
export async function finishGradeAndUnlock(userId: string, attemptId: string, score: number, feedback: Feedback, expectedVersion: number) {
  if (!Number.isInteger(score) || score < 0 || score > 10 || !Number.isInteger(expectedVersion) ||
    !feedback || typeof feedback.summary !== "string" || !Array.isArray(feedback.strengths) ||
    !Array.isArray(feedback.improvements) || JSON.stringify(feedback).length > 12000) throw new Error("Invalid grading result");
  const sql = db();
  return sql.begin(async tx => {
    const rows = await tx`SELECT * FROM academy_attempts WHERE id = ${attemptId} AND user_id = ${userId} AND created_at > now() - interval '90 days' FOR UPDATE`;
    if (!rows.length) return null;
    const row = rows[0];
    if (row.state === "completed") return fromRow(row);
    if (row.version !== expectedVersion || !Array.isArray(row.turns) || !row.turns.length) return null;
    const passed = await tx<{count:number}[]>`SELECT count(*)::int AS count FROM academy_progress WHERE user_id = ${userId} AND level < ${row.level} AND best_score = 10`;
    if (passed[0].count !== row.level - 1) throw new Error("Level is locked");
    const updated = await tx`UPDATE academy_attempts SET state = 'completed', score = ${score},
      feedback = ${JSON.stringify(feedback)}::jsonb, completed_at = now() WHERE id = ${attemptId} AND user_id = ${userId} RETURNING *`;
    await tx`INSERT INTO academy_progress (user_id,level,best_score) VALUES (${userId},${row.level},${score})
      ON CONFLICT (user_id,level) DO UPDATE SET best_score = GREATEST(academy_progress.best_score,EXCLUDED.best_score), updated_at = now()`;
    return fromRow(updated[0]);
  });
}
