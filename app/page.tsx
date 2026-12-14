"use client";

import { useEffect, useRef, useState } from "react";

type Message = { role: "user" | "model"; text: string };
type Progress = { highestUnlocked: number; levels: { level: number; bestScore: number }[] };
type Feedback = { score: number; feedback: { summary: string; strengths: string[]; improvements: string[] }; nextLevelUnlocked: boolean };
const scenarios = [
  { name: "Skeptical CEO", tag: "Executive buyer", description: "Busy, direct and focused on measurable outcomes.", objective: "Discover the CEO's top business priority and secure a follow-up meeting." },
  { name: "Price Fighter", tag: "Procurement", description: "Challenges value, pushes for discounts and compares suppliers.", objective: "Defend value without immediately offering a discount." },
  { name: "Loyal to Competitor", tag: "Incumbent supplier", description: "Happy with the current provider and resistant to change.", objective: "Uncover a reason to consider switching." },
  { name: "The Silent Buyer", tag: "Reserved prospect", description: "Gives short answers and reveals little without trust.", objective: "Use discovery questions to uncover a meaningful need." },
  { name: "The Committee", tag: "Multiple stakeholders", description: "Different priorities, competing opinions and a complex decision.", objective: "Align stakeholders around a clear next step." },
];

const learningPath = [
  ["Objection Handling", "Handle hesitation and build trust."],
  ["Needs Discovery", "Uncover the customer's real priorities."],
  ["Value-Based Selling", "Connect your offer to business outcomes."],
  ["Competitive Differentiation", "Show how your solution stands apart."],
  ["Negotiation & Pricing", "Navigate price discussions with confidence."],
  ["Multi-Stakeholder Selling", "Understand different decision-makers."],
  ["Complex Objection Handling", "Respond to layered concerns."],
  ["Executive Presentation", "Communicate clearly with senior leaders."],
  ["Closing & Commitment", "Agree on a clear next step."],
  ["Strategic Account Challenge", "Bring your selling skills together."]
];

export default function Home() {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [progressError, setProgressError] = useState("");
  const [selectedLevel, setSelectedLevel] = useState<number | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [view, setView] = useState<"dashboard" | "training">("dashboard");
  const [scenario, setScenario] = useState(scenarios[0]);
  const [difficulty, setDifficulty] = useState("Hard");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [access, setAccess] = useState("loading");
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(true);
  const [turns, setTurns] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, busy]);
  useEffect(() => { fetch("/api/auth/status", { cache: "no-store" }).then(r => r.json()).then(data => setAccess(data.state)).catch(() => setAccess("unavailable")); }, []);
  const refreshProgress = async () => {
    try {
      const response = await fetch("/api/progress", { cache: "no-store" });
      if (!response.ok) throw new Error("Could not load saved progress. Please try again.");
      const data = await response.json();
      if (!Number.isInteger(data.highestUnlocked) || !Array.isArray(data.levels)) throw new Error("Invalid progress response.");
      setProgress(data); setProgressError("");
    } catch (error) { setProgress(null); setProgressError(error instanceof Error ? error.message : "Progress unavailable."); }
  };
  useEffect(() => { if (access === "active") refreshProgress(); }, [access]);
  useEffect(() => () => { try { recognitionRef.current?.stop(); window.speechSynthesis?.cancel(); } catch {} }, []);

  const speak = (text: string) => {
    if (!speaking || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.96;
    window.speechSynthesis.speak(utterance);
  };

  const send = async (value = input) => {
    const text = value.trim();
    if (!text || busy || !attemptId || !selectedLevel || feedback) return;
    const next: Message[] = [...messages, { role: "user", text }];
    setMessages(next); setInput(""); setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/roleplay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ level: selectedLevel, attemptId, message: text }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not reach the AI customer.");
      const updated = [...next, { role: "model" as const, text: data.reply }];
      setMessages(updated); setTurns(v => v + 1); speak(data.reply);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Something went wrong.");
      setMessages(messages); setInput(text);
    } finally { setBusy(false); }
  };


  const startSession = async () => {
    if (busy || attemptId || !selectedLevel) return;
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/roleplay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ level: selectedLevel, start: true }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not start the AI customer.");
      if (typeof data.attemptId !== "string") throw new Error("Could not start this exercise.");
      setAttemptId(data.attemptId);
      setMessages([{ role: "model", text: data.reply }]);
      setTurns(1);
      speak(data.reply);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Something went wrong.");
    } finally { setBusy(false); }
  };

  const startVoice = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) { setNotice("Voice input is not supported in this browser. Try Chrome or Edge, or type your answer."); return; }
    const recognition = new SpeechRecognition();
    recognition.lang = "en-US"; recognition.interimResults = false; recognition.maxAlternatives = 1;
    recognition.onresult = (event: any) => { const transcript = event.results?.[0]?.[0]?.transcript || ""; setListening(false); if (transcript) send(transcript); };
    recognition.onerror = () => { setListening(false); setNotice("Microphone input stopped. Check browser microphone permission and try again."); };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition; setListening(true); setNotice("");
    try { recognition.start(); } catch { setListening(false); setNotice("Could not start the microphone. Please try again."); }
  };

  const reset = () => { setInput(""); setMessages([]); setTurns(0); setAttemptId(null); setFeedback(null); setNotice(""); window.speechSynthesis?.cancel(); };
  const selectLevel = (level: number) => {
    if (!progress || level > progress.highestUnlocked || busy) return;
    reset(); setSelectedLevel(level); setScenario(scenarios[(level - 1) % scenarios.length]); setView("training");
  };
  const gradeAttempt = async () => {
    if (!attemptId || busy || feedback) return;
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/grade", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ attemptId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not assess this exercise.");
      setFeedback(data); await refreshProgress();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not assess this exercise."); }
    finally { setBusy(false); }
  };

  return <main className="shell">
    <div style={{ padding: "1rem", textAlign: "center" }}>
      {access === "loading" && "Checking membership…"}
      {access === "unavailable" && "Membership verification is temporarily unavailable. Please try again later."}
      {access === "signed_out" && <><span>Sign in with your Whop account to start training. </span><a href="/api/auth/login">Sign in with Whop</a></>}
      {access === "no_access" && <><span>An active Sales Level Academy membership is required. </span><a href="https://whop.com/sales-level-academy-elzendavids-8373-vercel-app/sales-level-academy/">Get access on Whop</a><form action="/api/auth/logout" method="post"><button type="submit">Sign out</button></form></>}
      {access === "active" && <form action="/api/auth/logout" method="post"><button type="submit">Sign out</button></form>}
    </div>
    <header className="topbar"><a className="brand" href="#"><span className="brand-mark">SL</span><span>SALES LEVEL <b>ACADEMY</b></span></a><div className="top-meta"><span className="live-dot"/> AI ROLEPLAY STUDIO <span className="avatar">SA</span></div></header>
    <nav className="academy-nav" aria-label="Academy navigation"><button className={view === "dashboard" ? "selected" : ""} onClick={() => setView("dashboard")}>Overview</button><button className={view === "training" ? "selected" : ""} onClick={() => selectedLevel && setView("training")} disabled={!selectedLevel}>Training</button></nav>
    {view === "dashboard" ? <section className="academy-home">
      <div className="academy-welcome"><div><div className="eyebrow">WELCOME TO YOUR ACADEMY</div><h1>Build the skill.<br/><em>Earn the level.</em></h1><p>Practice under pressure. Improve with every conversation.</p><button className="academy-primary" onClick={() => selectLevel(progress?.highestUnlocked || 1)} disabled={!progress}>Start your current level <span>→</span></button></div><div className="academy-seal"><span>SL</span><small>SALES LEVEL<br/>ACADEMY</small></div></div>
      <div className="academy-metrics"><div><span>AVAILABLE SCENARIOS</span><strong>{String(scenarios.length).padStart(2,"0")}</strong><small>Realistic buyer profiles</small></div><div><span>YOUR CURRENT SESSION</span><strong>{String(turns).padStart(2,"0")}</strong><small>Customer responses</small></div><div><span>TRAINING MODE</span><strong>AI</strong><small>Interactive roleplay</small></div></div>
      <div className="academy-heading"><div><div className="eyebrow">YOUR LEARNING PATH</div><h2>10-Level Sales Mastery</h2><p>Earn 10 out of 10 to unlock the next level. Your best results are saved to your account.</p></div></div>
      {access !== "active" && <div className="academy-note">Sign in with an active membership to load your levels.</div>}
      {progressError && <div className="notice" role="alert">{progressError} <button onClick={refreshProgress}>Try again</button></div>}
      <div className="academy-level-grid">{learningPath.map(([name, description], i) => {
        const level = i + 1;
        const unlocked = !!progress && level <= progress.highestUnlocked;
        const result = progress?.levels.find(item => item.level === level);
        return <article className="academy-level" key={name}><span className="academy-number">{String(level).padStart(2, "0")}</span><div><span className="academy-tag">LEVEL {String(level).padStart(2, "0")} · {unlocked ? "UNLOCKED" : "LOCKED"}</span><h3>{name}</h3><p>{description}</p>{result && <p>Best score: {result.bestScore}/10</p>}<button className="academy-primary" disabled={!unlocked || busy} onClick={() => selectLevel(level)}>{unlocked ? "Start level" : "Locked"}</button></div></article>;
      })}</div>
    </section> : <>
    <section className="hero"><div><div className="eyebrow">THE SALES FLOOR · PRACTICE WITHOUT LIMITS</div><h1>Every conversation<br/><em>makes you sharper.</em></h1><p>Meet demanding customers. Handle real objections. Earn the next level.</p></div><div className="hero-stat"><span>YOUR SESSION</span><strong>{String(turns).padStart(2,"0")}</strong><small>customer responses</small></div></section>
    <div className="workspace">
      <aside className="sidebar">
        <div className="section-label">CURRENT CHALLENGE</div><h2>Level {selectedLevel}: {selectedLevel ? learningPath[selectedLevel - 1][0] : ""}</h2><p>{selectedLevel ? learningPath[selectedLevel - 1][1] : ""}</p><p>Complete the conversation and request feedback. A score of 10/10 unlocks the next level.</p>
        <button className="reset-button" onClick={reset} disabled={busy}>↻ &nbsp; Restart conversation</button>
      </aside>
      <section className="chat-panel">
        <div className="chat-header"><div className="customer-avatar">AI</div><div className="customer-info"><b>{scenario.name}</b><span><i/> CUSTOMER SIMULATION · {difficulty.toUpperCase()}</span></div><button className={speaking ? "sound-toggle on" : "sound-toggle"} onClick={() => {setSpeaking(v => !v); window.speechSynthesis?.cancel();}} title="Toggle customer voice">◖))</button></div>
        <div className="chat-body">
          {messages.length === 0 && <div className="intro-card"><div className="intro-icon">✦</div><h3>Your customer is waiting.</h3><p>Start the exercise and the AI customer will speak first.</p><button onClick={startSession} disabled={busy}>Let the customer start the conversation <span>→</span></button></div>}
          {messages.map((m,i) => <div key={i} className={m.role === "user" ? "message-row mine" : "message-row"}><div className="message-avatar">{m.role === "user" ? "YOU" : "AI"}</div><div className="message-content"><span>{m.role === "user" ? "YOUR RESPONSE" : scenario.name.toUpperCase()}</span><div className="bubble">{m.text}</div></div></div>)}
          {busy && <div className="message-row"><div className="message-avatar">AI</div><div className="message-content"><span>{scenario.name.toUpperCase()}</span><div className="bubble typing"><i/><i/><i/></div></div></div>}
          <div ref={bottomRef}/>
        </div>
        {feedback && <div className="notice" role="status"><strong>Score: {feedback.score}/10</strong><p>{feedback.feedback.summary}</p>{Array.isArray(feedback.feedback.strengths) && <p>Strengths: {feedback.feedback.strengths.join("; ")}</p>}{Array.isArray(feedback.feedback.improvements) && <p>Improve: {feedback.feedback.improvements.join("; ")}</p>}<p>{feedback.score === 10 ? "Excellent work! Your progress has been saved." : "Try again for 10/10 to unlock the next level."}</p><button onClick={() => setView("dashboard")}>Back to levels</button></div>}
        {attemptId && !feedback && <button className="academy-primary" disabled={busy || messages.filter(m => m.role === "user").length < 2} onClick={gradeAttempt}>Finish & get feedback (minimum two replies)</button>}
        {notice && <div className="notice">{notice}{notice.includes("GEMINI_API_KEY") && <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer"> Get a free API key ↗</a>}</div>}
        <div className="composer"><textarea disabled={!attemptId || !!feedback || busy} value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => {if(e.key === "Enter" && !e.shiftKey){e.preventDefault();send();}}} placeholder="Type your response to the customer..." rows={2}/><div className="composer-actions"><span>ENTER TO SEND · SHIFT + ENTER FOR NEW LINE</span><div><button className={listening ? "mic-button recording" : "mic-button"} onClick={startVoice} disabled={busy || listening || !attemptId || !!feedback} title="Speak your response">{listening ? "● Listening" : "🎙 Speak"}</button><button className="send-button" onClick={() => send()} disabled={busy || !input.trim() || !attemptId || !!feedback}>Send <span>↑</span></button></div></div></div>
        <div className="chat-foot"><span>✦ POWERED BY GEMINI AI</span><span>VOICE INPUT + SPOKEN CUSTOMER REPLIES</span></div>
      </section>
    </div>
    </>}
    <footer>SALES LEVEL ACADEMY <span>BUILD CONFIDENCE. MASTER THE CONVERSATION.</span></footer>
  </main>;
}

