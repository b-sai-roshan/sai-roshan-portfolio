import React from "react";

function formatRichText(text) {
  const lines = String(text || "").split("\n");
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g).map((seg, idx) => {
      if (seg.startsWith("**") && seg.endsWith("**") && seg.length > 4) {
        return <strong key={idx}>{seg.slice(2, -2)}</strong>;
      }
      return <React.Fragment key={idx}>{seg}</React.Fragment>;
    });
    return (
      <React.Fragment key={lineIdx}>
        {parts}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

function makeSessionId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const STARTER_PROMPTS = [
  "What are Sai's current requirements (Internship / Placement)?",
  "Tell me about Sai's uploaded projects & works",
  "What are Sai's skills and education?",
  "I want to schedule a call or meeting with Sai"
];

export default function ConciergePanel({ portfolio, status, profileImage }) {
  const [sessionId, setSessionId] = React.useState(makeSessionId);
  const [visitorName, setVisitorName] = React.useState("");
  const [visitorRole, setVisitorRole] = React.useState("");
  const [isIdentified, setIsIdentified] = React.useState(false);

  const [messages, setMessages] = React.useState([]);
  const [inputText, setInputText] = React.useState("");
  const [thinking, setThinking] = React.useState(false);
  const [engineMode, setEngineMode] = React.useState(
    status?.hasGeminiKey ? "Gemini AI" : "Local Trained Preview"
  );
  const [sheetState, setSheetState] = React.useState({
    wannaMakeCall: "No",
    wannaMakeMeeting: "No",
    synced: false
  });

  // Inline Call / Meeting Assignment Card
  const [showScheduler, setShowScheduler] = React.useState(false);
  const [schedType, setSchedType] = React.useState("call");
  const [schedContact, setSchedContact] = React.useState("");
  const [schedTime, setSchedTime] = React.useState("");
  const [schedNotes, setSchedNotes] = React.useState("");
  const [schedBusy, setSchedBusy] = React.useState(false);
  const [schedConfirmed, setSchedConfirmed] = React.useState(null);

  const scrollBoxRef = React.useRef(null);

  React.useEffect(() => {
    setEngineMode(status?.hasGeminiKey ? "Gemini AI" : "Local Trained Preview");
  }, [status?.hasGeminiKey]);

  React.useEffect(() => {
    if (scrollBoxRef.current) {
      scrollBoxRef.current.scrollTop = scrollBoxRef.current.scrollHeight;
    }
  }, [messages, showScheduler, thinking]);

  function handleStartSession(e) {
    e.preventDefault();
    const cleanName = visitorName.trim();
    if (!cleanName) return;
    setIsIdentified(true);
    setMessages([
      {
        id: "welcome-msg",
        role: "assistant",
        text: `Welcome, **${cleanName}**! I am **${portfolio.profile.shortName}'s Trained Portfolio Concierge**.\n\nHe is currently **${portfolio.requirements.primaryStatus}** (${portfolio.requirements.secondaryStatus}). Ask me anything about his projects, education, skills, or let me know if you'd like to **assign a call or schedule a meeting**.`
      }
    ]);
  }

  async function sendQuestion(questionText) {
    const trimmed = questionText.trim();
    if (!trimmed || thinking) return;

    const userMsg = { id: `u-${Date.now()}`, role: "user", text: trimmed };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInputText("");
    setThinking(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          visitor: {
            name: visitorName.trim(),
            role: visitorRole.trim(),
            contactInfo: schedContact.trim()
          },
          messages: nextMessages.map((m) => ({ role: m.role, text: m.text }))
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to reach concierge");

      const assistantMsg = {
        id: `a-${Date.now()}`,
        role: "assistant",
        text: data.reply
      };
      setMessages((prev) => [...prev, assistantMsg]);
      if (data.mode) {
        setEngineMode(
          data.mode.startsWith("gemini") ? `Gemini AI (${data.mode})` : "Local Trained Preview"
        );
      }
      setSheetState({
        wannaMakeCall: data.wannaMakeCall || "No",
        wannaMakeMeeting: data.wannaMakeMeeting || "No",
        synced: Boolean(data.sheetSynced)
      });
      if (data.shouldOpenScheduler) {
        setShowScheduler(true);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          text: `Sorry ${visitorName}, I had a temporary connection hiccup. You can also reach ${portfolio.profile.shortName} directly at **${portfolio.profile.email}** or **${portfolio.profile.phone}**.`
        }
      ]);
    } finally {
      setThinking(false);
    }
  }

  async function handleAssignCallOrMeeting(e) {
    e.preventDefault();
    if (!schedContact.trim()) return;
    setSchedBusy(true);
    try {
      const res = await fetch("/api/schedule-call", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          visitor: { name: visitorName.trim(), role: visitorRole.trim() },
          requestType: schedType,
          contactInfo: schedContact.trim(),
          preferredTime: schedTime.trim() || "Flexible / Earliest available",
          notes: schedNotes.trim(),
          messages: messages.map((m) => ({ role: m.role, text: m.text }))
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not log schedule request");

      const label =
        schedType === "both"
          ? "Call & Meeting"
          : schedType === "meeting"
          ? "Meeting"
          : "Phone Call";

      setSchedConfirmed({
        label,
        contact: schedContact.trim(),
        time: schedTime.trim() || "Flexible / Earliest available"
      });
      setShowScheduler(false);
      setSheetState({
        wannaMakeCall: data.logEntry?.wannaMakeCall || "No",
        wannaMakeMeeting: data.logEntry?.wannaMakeMeeting || "No",
        synced: Boolean(data.sheetSynced)
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `sched-${Date.now()}`,
          role: "assistant",
          text: `**${label} Assigned & Logged!** Thank you, ${visitorName.trim()}.\n• **Contact:** ${schedContact.trim()}\n• **Preferred Time:** ${schedTime.trim() || "Flexible"}\n\nSai Roshan has your details and you can also reach him immediately at **${portfolio.profile.phone}** or **${portfolio.profile.email}**.`
        }
      ]);
    } finally {
      setSchedBusy(false);
    }
  }

  function handleReset() {
    setSessionId(makeSessionId());
    setVisitorName("");
    setVisitorRole("");
    setIsIdentified(false);
    setMessages([]);
    setShowScheduler(false);
    setSchedConfirmed(null);
    setSheetState({ wannaMakeCall: "No", wannaMakeMeeting: "No", synced: false });
  }

  return (
    <div className="concierge-shell">
      <aside className="concierge-dossier">
        <div className="dossier-identity">
          <div className="dossier-avatar">
            <img src={profileImage} alt={portfolio.profile.name} />
            <span className="live-dot" title="Trained & Ready" />
          </div>
          <div>
            <p className="eyebrow">Trained AI Representative</p>
            <h3>{portfolio.profile.shortName} Concierge</h3>
            <p className="dossier-sub">{portfolio.profile.degree}</p>
          </div>
        </div>

        <div className="dossier-status-box">
          <span className="focus-label">Current Requirement</span>
          <strong>{portfolio.requirements.primaryStatus}</strong>
          <p>{portfolio.requirements.secondaryStatus}</p>
          <div className="dossier-roles">
            {(portfolio.requirements.targetRoles || []).map((role) => (
              <span key={role}>{role}</span>
            ))}
          </div>
        </div>

        <div className="dossier-training-grid">
          <div>
            <span>Knowledge Base</span>
            <strong>
              {portfolio.works?.length || 0} Works · {portfolio.moments?.length || 0} Moments
            </strong>
          </div>
          <div>
            <span>AI Engine</span>
            <strong>{engineMode}</strong>
          </div>
        </div>

        <div className="dossier-actions">
          <button
            type="button"
            className="button primary small-btn"
            onClick={() => {
              if (!isIdentified) return;
              setShowScheduler(true);
            }}
            disabled={!isIdentified}
          >
            Assign Call / Meeting
          </button>
          <a className="button ghost small-btn" href={`tel:${portfolio.profile.phone.replace(/\s+/g, "")}`}>
            Direct Call: {portfolio.profile.phone}
          </a>
          {portfolio.profile.bookingUrl && (
            <a
              className="button ghost small-btn"
              href={portfolio.profile.bookingUrl}
              target="_blank"
              rel="noreferrer"
            >
              Open Calendar Link
            </a>
          )}
        </div>
      </aside>

      <div className="concierge-console">
        <div className="console-topbar">
          <div className="console-title">
            <span className="pulse-indicator" />
            <span>
              {isIdentified
                ? `Briefing ${visitorName}${visitorRole ? ` (${visitorRole})` : ""}`
                : "Visitor Verification · Step 1"}
            </span>
          </div>
          <div className="console-meta">
            {isIdentified && (
              <>
                <span className="sheet-chip" title="Tracked for Sai's Google Sheet">
                  {sheetState.synced ? "Synced to Google Sheet" : "Session Logged"}
                </span>
                <button type="button" className="reset-link" onClick={handleReset}>
                  New Visitor
                </button>
              </>
            )}
          </div>
        </div>

        {!isIdentified ? (
          <form className="visitor-gate" onSubmit={handleStartSession}>
            <p className="eyebrow">Before we begin</p>
            <h3>Who am I speaking with today?</h3>
            <p className="visitor-gate-copy">
              Please share your name so {portfolio.profile.shortName}'s trained assistant can
              answer your questions about his profile, internship availability, projects, or
              assign a call/meeting.
            </p>
            <div className="visitor-gate-fields">
              <label>
                <span>Your Name *</span>
                <input
                  type="text"
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                  placeholder="e.g. Ananya Sharma"
                  required
                />
              </label>
              <label>
                <span>Role / Company (optional)</span>
                <input
                  type="text"
                  value={visitorRole}
                  onChange={(e) => setVisitorRole(e.target.value)}
                  placeholder="e.g. Tech Recruiter, Founder, Student"
                />
              </label>
            </div>
            <button type="submit" className="button primary">
              Start Trained Briefing →
            </button>
          </form>
        ) : (
          <>
            <div className="console-stream" ref={scrollBoxRef}>
              {messages.map((msg) => (
                <div key={msg.id} className={`brief-entry ${msg.role}`}>
                  <div className="brief-author">
                    {msg.role === "assistant"
                      ? `${portfolio.profile.shortName}'s AI`
                      : visitorName}
                  </div>
                  <div className="brief-bubble">{formatRichText(msg.text)}</div>
                </div>
              ))}

              {thinking && (
                <div className="brief-entry assistant">
                  <div className="brief-author">{portfolio.profile.shortName}'s AI</div>
                  <div className="brief-bubble typing">Checking Sai's portfolio details...</div>
                </div>
              )}

              {showScheduler && (
                <form className="inline-scheduler-card" onSubmit={handleAssignCallOrMeeting}>
                  <div className="scheduler-head">
                    <strong>Assign a Call or Schedule a Meeting</strong>
                    <button
                      type="button"
                      className="reset-link"
                      onClick={() => setShowScheduler(false)}
                    >
                      Close
                    </button>
                  </div>
                  <div className="scheduler-type-row">
                    {[
                      { id: "call", label: "Phone Call" },
                      { id: "meeting", label: "Meeting" },
                      { id: "both", label: "Both" }
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={schedType === opt.id ? "active" : ""}
                        onClick={() => setSchedType(opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="scheduler-fields">
                    <input
                      type="text"
                      value={schedContact}
                      onChange={(e) => setSchedContact(e.target.value)}
                      placeholder="Your Phone Number or Email *"
                      required
                    />
                    <input
                      type="text"
                      value={schedTime}
                      onChange={(e) => setSchedTime(e.target.value)}
                      placeholder="Preferred Date & Time (e.g. Tomorrow 4 PM IST)"
                    />
                  </div>
                  <input
                    type="text"
                    value={schedNotes}
                    onChange={(e) => setSchedNotes(e.target.value)}
                    placeholder="Topic / Agenda (e.g. AI Internship Interview)"
                  />
                  <button type="submit" className="button primary small-btn" disabled={schedBusy}>
                    {schedBusy ? "Assigning..." : "Confirm & Assign"}
                  </button>
                </form>
              )}

              {schedConfirmed && !showScheduler && (
                <div className="sched-confirmed-pill">
                  Assigned {schedConfirmed.label} · {schedConfirmed.time} ({schedConfirmed.contact})
                </div>
              )}
            </div>

            <div className="prompt-chips">
              {STARTER_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendQuestion(q)}
                  disabled={thinking}
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              className="console-input-bar"
              onSubmit={(e) => {
                e.preventDefault();
                sendQuestion(inputText);
              }}
            >
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={`Ask anything about ${portfolio.profile.shortName}, his works, or request a call...`}
                disabled={thinking}
              />
              <button
                type="submit"
                className="button primary small-btn"
                disabled={thinking || !inputText.trim()}
              >
                Ask
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
