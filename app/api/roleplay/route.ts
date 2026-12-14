import { NextRequest, NextResponse } from "next/server";
import { checkAccess, session } from "@/lib/whop";

export const runtime = "nodejs";

const scenarios: Record<string, string> = {
  "Price Fighter": "You are a tough procurement manager focused almost entirely on price. You challenge vague claims, ask for discounts, and compare alternatives. Do not accept the first answer.",
  "Skeptical CEO": "You are a busy, skeptical CEO. You care about measurable business outcomes, risk, and strategic fit. You interrupt long pitches and demand concise, evidence-based answers.",
  "Loyal to Competitor": "You are satisfied with your current supplier and see little reason to change. You defend the incumbent, raise switching costs, and reveal concerns only when the salesperson asks thoughtful questions.",
  "The Silent Buyer": "You are reserved and give short answers. You do not volunteer needs. The salesperson must earn information through thoughtful open questions.",
  "The Committee": "You represent a buying committee with finance, operations, and end-user concerns. Bring up competing priorities naturally, one at a time."
};

export async function POST(request: NextRequest) {
  try {
    const login = await session();
    if (!login.userId) return NextResponse.json({ error: "Please sign in with Whop to start training." }, { status: 401 });
    if (!(await checkAccess(login.userId))) return NextResponse.json({ error: "An active Sales Level Academy membership is required." }, { status: 403 });
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return NextResponse.json({ error: "AI is not connected yet. Add GEMINI_API_KEY in Vercel Environment Variables." }, { status: 503 });

    const body = await request.json();
    const scenario = String(body.scenario || "Skeptical CEO");
    const difficulty = String(body.difficulty || "Hard");
    const isStart = body.start === true;
    const message = String(body.message || "").trim() || (isStart ? "Start the sales meeting. Speak first as the customer, briefly introduce the situation, and ask the salesperson one realistic opening question. Do not speak as the salesperson." : "");
    const previousInteractionId = typeof body.previousInteractionId === "string" ? body.previousInteractionId : "";
    const objective = String(body.objective || "Discover the customer's needs and agree on a clear next step.");
    if (!message) return NextResponse.json({ error: "Send a customer message to continue." }, { status: 400 });

    const system = `You are a realistic human buyer in a live sales training simulation for Sales Level Academy. Stay in character as the customer; never act as a coach during the roleplay. Scenario personality: ${scenarios[scenario] || scenarios["Skeptical CEO"]}. Difficulty: ${difficulty}. Objective for the salesperson: ${objective}. Be natural, concise, emotionally believable, and commercially realistic. Do not make the sale easy. Raise relevant objections, ask follow-up questions, sometimes misunderstand or challenge assumptions, and adapt to what the salesperson actually says. Do not repeat the same objection. Reveal information gradually when the salesperson earns it. Never give the salesperson a perfect answer or tell them what to say. Keep each reply to 1-3 sentences, usually end with a realistic question or objection. When this is the start of a new roleplay, YOU MUST speak first: greet the salesperson in character, briefly establish the business context, and ask one natural opening question. Never wait for the salesperson to speak first. This is a training simulation, not a real purchase.`;

    const payload: Record<string, unknown> = {
      model: "gemini-3.5-flash-lite",
      input: message,
      system_instruction: system
    };
    if (previousInteractionId) payload.previous_interaction_id = previousInteractionId;

    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) {
      console.error("Gemini Interactions request failed", response.status, data);
      return NextResponse.json({ error: data?.error?.message || "The AI provider could not complete the request." }, { status: response.status });
    }
    const reply = typeof data.output_text === "string" ? data.output_text.trim() :
      (data.steps || []).filter((step: any) => step.type === "model_output")
        .flatMap((step: any) => step.content || [])
        .filter((part: any) => part.type === "text")
        .map((part: any) => part.text || "").join("").trim();
    if (!reply) return NextResponse.json({ error: "The AI customer returned an empty reply. Please try again." }, { status: 502 });
    return NextResponse.json({ reply, interactionId: data.id });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

