"use client";

import { useEffect, useRef, useState } from "react";

type Message = { role: "user" | "model"; text: string };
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
  const [interactionId, setInteractionId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, busy]);
  useEffect(() => { fetch("/api/auth/status", { cache: "no-store" }).then(r => r.json()).then(data => setAccess(data.state)).catch(() => setAccess("unavailable")); }, []);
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
    if (!text || busy) return;
    const next: Message[] = [...messages, { role: "user", text }];
    setMessages(next); setInput(""); setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/roleplay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scenario: scenario.name, difficulty, objective: scenario.objective, message: text, previousInteractionId: interactionId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not reach the AI customer.");
      const updated = [...next, { role: "model" as const, text: data.reply }];
      setMessages(updated); setInteractionId(data.interactionId || null); setTurns(v => v + 1); speak(data.reply);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Something went wrong.");
      setMessages(next);
    } finally { setBusy(false); }
  };


  const startSession = async () => {
    if (busy || messages.length > 0) return;
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/roleplay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scenario: scenario.name, difficulty, objective: scenario.objective, start: true }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not start the AI customer.");
      setMessages([{ role: "model", text: data.reply }]);
      setInteractionId(data.interactionId || null);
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

  const reset = () => { setMessages([]); setTurns(0); setInteractionId(null); setNotice(""); window.speechSynthesis?.cancel(); };

  return <main className="shell">
    <div style={{ padding: "1rem", textAlign: "center" }}>
      {access === "loading" && "Checking membership…"}
      {access === "unavailable" && "Membership verification is temporarily unavailable. Please try again later."}
      {access === "signed_out" && <><span>Sign in with your Whop account to start training. </span><a href="/api/auth/login">Sign in with Whop</a></>}
      {access === "no_access" && <><span>An active Sales Level Academy membership is required. </span><a href="https://whop.com/sales-level-academy-elzendavids-8373-vercel-app/sales-level-academy/">Get access on Whop</a><form action="/api/auth/logout" method="post"><button type="submit">Sign out</button></form></>}
      {access === "active" && <form action="/api/auth/logout" method="post"><button type="submit">Sign out</button></form>}
    </div>
    <header className="topbar"><a className="brand" href="#"><span className="brand-mark">SL</span><span>SALES LEVEL <b>ACADEMY</b></span></a><div className="top-meta"><span className="live-dot"/> AI ROLEPLAY STUDIO <span className="avatar">SA</span></div></header>
    <nav className="academy-nav" aria-label="Academy navigation"><button className={view === "dashboard" ? "selected" : ""} onClick={() => setView("dashboard")}>Overview</button><button className={view === "training" ? "selected" : ""} onClick={() => setView("training")}>Training</button></nav>
    {view === "dashboard" ? <section className="academy-home">
      <div className="academy-welcome"><div><div className="eyebrow">WELCOME TO YOUR ACADEMY</div><h1>Build the skill.<br/><em>Earn the level.</em></h1><p>Practice under pressure. Improve with every conversation.</p><button className="academy-primary" onClick={() => setView("training")}>Enter training studio <span>→</span></button></div><div className="academy-seal"><span>SL</span><small>SALES LEVEL<br/>ACADEMY</small></div></div>
      <div className="academy-metrics"><div><span>AVAILABLE SCENARIOS</span><strong>{String(scenarios.length).padStart(2,"0")}</strong><small>Realistic buyer profiles</small></div><div><span>YOUR CURRENT SESSION</span><strong>{String(turns).padStart(2,"0")}</strong><small>Customer responses</small></div><div><span>TRAINING MODE</span><strong>AI</strong><small>Interactive roleplay</small></div></div>
      <div className="academy-heading"><div><div className="eyebrow">YOUR LEARNING PATH</div><h2>10-Level Sales Mastery</h2><p>The structured levels and scoring system are in development. Practice with the AI customers below in the meantime.</p></div></div>
      <div className="academy-level-grid">{learningPath.map(([name, description], i) => <article className="academy-level" key={name}><span className="academy-number">{String(i + 1).padStart(2, "0")}</span><div><span className="academy-tag">LEVEL {String(i + 1).padStart(2, "0")} · COMING SOON</span><h3>{name}</h3><p>{description}</p></div></article>)}</div>
      <div className="academy-heading"><div><div className="eyebrow">AVAILABLE NOW</div><h2>Practice with an AI customer</h2><p>Each buyer presents a different sales situation. Select one to start practicing.</p></div></div>
      <div className="academy-grid">{scenarios.map((s, i) => <article className="academy-card" key={s.name}><div className="academy-card-top"><span className="academy-number">{String(i + 1).padStart(2, "0")}</span><span className="academy-tag">AI ROLEPLAY</span></div><h3>{s.name}</h3><span className="academy-subtitle">{s.tag}</span><p>{s.description}</p><div className="academy-goal"><span>YOUR OBJECTIVE</span><p>{s.objective}</p></div><button onClick={() => { if (s.name !== scenario.name) { setScenario(s); reset(); } setView("training"); }}>Start challenge <span>→</span></button></article>)}</div>
      <div className="academy-note">Your current session is temporary. Scores and saved progress are not available yet.</div>
    </section> : <>
    <section className="hero"><div><div className="eyebrow">THE SALES FLOOR · PRACTICE WITHOUT LIMITS</div><h1>Every conversation<br/><em>makes you sharper.</em></h1><p>Meet demanding customers. Handle real objections. Earn the next level.</p></div><div className="hero-stat"><span>YOUR SESSION</span><strong>{String(turns).padStart(2,"0")}</strong><small>customer responses</small></div></section>
    <div className="workspace">
      <aside className="sidebar">
        <div className="section-label">01 / CUSTOMER PROFILE</div><h2>Choose your customer</h2>
        <div className="scenario-list">{scenarios.map((s) => <button key={s.name} className={scenario.name === s.name ? "scenario active" : "scenario"} onClick={() => {setScenario(s); reset();}}><span className="scenario-icon">{s.name === "Price Fighter" ? "↗" : s.name === "The Committee" ? "▦" : s.name === "The Silent Buyer" ? "◌" : s.name === "Loyal to Competitor" ? "⚖" : "◆"}</span><span className="scenario-copy"><b>{s.name}</b><small>{s.tag}</small></span><span className="chevron">›</span></button>)}</div>
        <div className="section-label difficulty-label">02 / DIFFICULTY</div><div className="difficulty">{["Medium","Hard","Expert"].map(d => <button key={d} onClick={() => setDifficulty(d)} className={difficulty === d ? "selected" : ""}>{d}</button>)}</div>
        <div className="objective"><span>MISSION OBJECTIVE</span><p>{scenario.objective}</p></div>
        <button className="reset-button" onClick={reset}>↻ &nbsp; Restart conversation</button>
      </aside>
      <section className="chat-panel">
        <div className="chat-header"><div className="customer-avatar">AI</div><div className="customer-info"><b>{scenario.name}</b><span><i/> CUSTOMER SIMULATION · {difficulty.toUpperCase()}</span></div><button className={speaking ? "sound-toggle on" : "sound-toggle"} onClick={() => {setSpeaking(v => !v); window.speechSynthesis?.cancel();}} title="Toggle customer voice">◖))</button></div>
        <div className="chat-body">
          {messages.length === 0 && <div className="intro-card"><div className="intro-icon">✦</div><h3>Your customer is waiting.</h3><p>{scenario.description} Start the conversation with an introduction or a discovery question. The customer will respond dynamically to what you say.</p><button onClick={startSession} disabled={busy}>Let the customer start the conversation <span>→</span></button></div>}
          {messages.map((m,i) => <div key={i} className={m.role === "user" ? "message-row mine" : "message-row"}><div className="message-avatar">{m.role === "user" ? "YOU" : "AI"}</div><div className="message-content"><span>{m.role === "user" ? "YOUR RESPONSE" : scenario.name.toUpperCase()}</span><div className="bubble">{m.text}</div></div></div>)}
          {busy && <div className="message-row"><div className="message-avatar">AI</div><div className="message-content"><span>{scenario.name.toUpperCase()}</span><div className="bubble typing"><i/><i/><i/></div></div></div>}
          <div ref={bottomRef}/>
        </div>
        {notice && <div className="notice">{notice}{notice.includes("GEMINI_API_KEY") && <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer"> Get a free API key ↗</a>}</div>}
        <div className="composer"><textarea value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => {if(e.key === "Enter" && !e.shiftKey){e.preventDefault();send();}}} placeholder="Type your response to the customer..." rows={2}/><div className="composer-actions"><span>ENTER TO SEND · SHIFT + ENTER FOR NEW LINE</span><div><button className={listening ? "mic-button recording" : "mic-button"} onClick={startVoice} disabled={busy || listening} title="Speak your response">{listening ? "● Listening" : "🎙 Speak"}</button><button className="send-button" onClick={() => send()} disabled={busy || !input.trim()}>Send <span>↑</span></button></div></div></div>
        <div className="chat-foot"><span>✦ POWERED BY GEMINI AI</span><span>VOICE INPUT + SPOKEN CUSTOMER REPLIES</span></div>
      </section>
    </div>
    </>}
    <footer>SALES LEVEL ACADEMY <span>BUILD CONFIDENCE. MASTER THE CONVERSATION.</span></footer>
  </main>;
}

