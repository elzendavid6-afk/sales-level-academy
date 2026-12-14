import { NextRequest, NextResponse } from "next/server";
import { readBoundedJson, InvalidBodyError, BodyTooLargeError } from "@/lib/request-body";
import { checkAccess, session } from "@/lib/whop";
import { appendTurn, createAttempt, getAttempt, requireUnlocked } from "@/lib/progress";
import { reserveAiCall, releaseAiCall } from "@/lib/ai-quota";

export const runtime = "nodejs";
const buyers = [
  "You are a busy, skeptical CEO. Demand concise and evidence-based answers.",
  "You are a procurement manager focused on price. Challenge claims and compare alternatives.",
  "You are satisfied with your current supplier. Reveal concerns only after thoughtful questions.",
  "You are a reserved buyer. Give brief answers and reveal needs gradually.",
  "You represent a buying committee with competing finance, operations, and user priorities."
];
const objectives = [
  "Handle customer objections and build trust.",
  "Discover the customer's real priorities.",
  "Connect the offer to business outcomes.",
  "Differentiate the offer from competitors.",
  "Negotiate pricing without giving away value.",
  "Understand different decision makers.",
  "Respond to layered objections.",
  "Communicate clearly with senior leaders.",
  "Agree on a clear commitment and next step.",
  "Bring discovery, value and closing skills together."
];

export async function POST(request: NextRequest) {
  try {
    const login = await session();
    if (!login.userId) return NextResponse.json({error:"Please sign in with Whop."},{status:401});
    if (!(await checkAccess(login.userId))) return NextResponse.json({error:"An active membership is required."},{status:403});
    const key = process.env.GEMINI_API_KEY;
    if (!key) return NextResponse.json({error:"The AI service is not configured."},{status:503});
    let body: any;
    try { body = await readBoundedJson(request, 16000); }
    catch (error) {
      if (error instanceof BodyTooLargeError) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
      if (error instanceof InvalidBodyError) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
      throw error;
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    if (!Number.isInteger(body.level) || body.level < 1 || body.level > 10)
      return NextResponse.json({error:"Invalid level."},{status:400});
    if (!(await requireUnlocked(login.userId,body.level)))
      return NextResponse.json({error:"This level is locked."},{status:403});

    const start = body.start === true;
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!start && (!message || message.length > 4000))
      return NextResponse.json({error:"Enter a message of up to 4000 characters."},{status:400});
    if (start && body.attemptId) return NextResponse.json({error:"Invalid attempt."},{status:400});
    const attempt = start ? await createAttempt(login.userId,body.level)
      : (typeof body.attemptId === "string" ? await getAttempt(login.userId,body.attemptId) : null);
    if (!attempt || attempt.level !== body.level)
      return NextResponse.json({error:"Attempt not found."},{status:404});
    if (attempt.state !== "open" || attempt.turns.length >= 30)
      return NextResponse.json({error:"This exercise is complete or has reached the message limit."},{status:409});
    if (!start && !attempt.interactionId)
      return NextResponse.json({error:"Please restart this exercise."},{status:409});
    const system = `You are a realistic buyer in a sales training simulation. Stay in character; do not coach during the conversation. Buyer: ${buyers[(attempt.level - 1) % buyers.length]} The salesperson's objective is: ${objectives[attempt.level - 1]}. Raise realistic objections and adapt to the salesperson. Be concise, 1-3 sentences. Speak first at the start. Never claim to be a real buyer.`;
    const payload: Record<string,unknown> = {
      model:"gemini-3.5-flash-lite",
      input:start ? "Start the sales meeting. Speak first as the customer and ask one realistic opening question." : message,
      system_instruction:system
    };
    if (attempt.interactionId) payload.previous_interaction_id = attempt.interactionId;
    const reservation = await reserveAiCall(login.userId);
    if (!reservation) return NextResponse.json({error:"Please wait for your current request or try again later."},{status:429});
    try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions",{
      method:"POST", headers:{"Content-Type":"application/json","x-goog-api-key":key},
      body:JSON.stringify(payload), signal:AbortSignal.timeout(45000)
    });
    if (!response.ok) return NextResponse.json({error:"The AI customer could not respond. Please try again."},{status:502});
    const data = await response.json();
    const reply = typeof data.output_text === "string" ? data.output_text.trim() :
      (Array.isArray(data.steps) ? data.steps : []).filter((step:any)=>step.type === "model_output")
        .flatMap((step:any)=>Array.isArray(step.content)?step.content:[])
        .filter((part:any)=>part.type === "text").map((part:any)=>part.text || "").join("").trim();
    if (!reply || reply.length > 4000 || typeof data.id !== "string" || !data.id || data.id.length > 512)
      return NextResponse.json({error:"The AI customer returned an incomplete response. Please retry."},{status:502});
    const saved = await appendTurn(login.userId,attempt.id,{user:start?"":message,assistant:reply,interactionId:data.id},attempt.version);
    if (!saved) return NextResponse.json({error:"The conversation changed. Please retry."},{status:409});
    return NextResponse.json({reply,attemptId:attempt.id});
    } finally { await releaseAiCall(login.userId, reservation).catch(() => undefined); }
  } catch (error) {
    console.error("Roleplay failed",error instanceof Error?error.message:"unknown error");
    return NextResponse.json({error:"Training is temporarily unavailable. Please try again."},{status:503});
  }
}
