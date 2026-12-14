import { NextRequest, NextResponse } from "next/server";
import { readBoundedJson, InvalidBodyError, BodyTooLargeError } from "@/lib/request-body";
import { session, checkAccess } from "@/lib/whop";
import { evaluateAttempt } from "@/lib/grading";
import { reserveAiCall, releaseAiCall } from "@/lib/ai-quota";
import { finishGradeAndUnlock, getAttempt, getProgress, requireUnlocked } from "@/lib/progress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const login = await session();
    if (!login.userId) return NextResponse.json({ error: "Please sign in with Whop." }, { status: 401 });
    if (!(await checkAccess(login.userId))) return NextResponse.json({ error: "An active membership is required." }, { status: 403 });
    let body: any;
    try { body = await readBoundedJson(request, 2048); }
    catch (error) {
      if (error instanceof BodyTooLargeError) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
      if (error instanceof InvalidBodyError) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
      throw error;
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    if (typeof body?.attemptId !== "string" || body.attemptId.length > 64) {
      return NextResponse.json({ error: "Invalid attempt." }, { status: 400 });
    }
    const attempt = await getAttempt(login.userId, body.attemptId);
    if (!attempt) return NextResponse.json({ error: "Attempt not found." }, { status: 404 });
    if (!(await requireUnlocked(login.userId, attempt.level))) {
      return NextResponse.json({ error: "This level is locked." }, { status: 403 });
    }
    if (attempt.state === "completed" && attempt.feedback && attempt.score !== null) {
      const progress = await getProgress(login.userId);
      return NextResponse.json({ score: attempt.score, feedback: attempt.feedback, nextLevelUnlocked: attempt.level < 10 && progress.highestUnlocked > attempt.level });
    }
    if (attempt.turns.filter((turn) => turn.user.trim() && turn.assistant.trim()).length < 2) {
      return NextResponse.json({ error: "Complete at least two exchanges with the customer before requesting feedback." }, { status: 400 });
    }
    // Only the transcript loaded from the database is eligible for grading.
    // The browser never supplies a score, level, or transcript for evaluation.
    const reservation = await reserveAiCall(login.userId);
    if (!reservation) return NextResponse.json({ error: "Please wait for your current request or try again later." }, { status: 429 });
    try {
    const grade = await evaluateAttempt(attempt.level, attempt.turns);
    const saved = await finishGradeAndUnlock(login.userId, attempt.id, grade.score, grade.feedback, attempt.version);
    if (!saved) return NextResponse.json({ error: "The conversation changed while being evaluated. Please try again." }, { status: 409 });
    const progress = await getProgress(login.userId);
    return NextResponse.json({ score: saved.score, feedback: saved.feedback, nextLevelUnlocked: saved.level < 10 && progress.highestUnlocked > saved.level });
    } finally { await releaseAiCall(login.userId, reservation).catch(() => undefined); }
  } catch (error) {
    console.error("Could not evaluate attempt", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Feedback is temporarily unavailable. Please try again." }, { status: 503 });
  }
}
