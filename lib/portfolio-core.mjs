export const DEFAULT_PORTFOLIO_DATA = {
  profile: {
    name: "B Sai Roshan",
    shortName: "Sai Roshan",
    headline: "AI-focused student. Creative builder. Future-ready teammate.",
    location: "Bangalore, India",
    college: "S-VYASA Deemed to be University",
    degree: "B.Tech in Artificial Intelligence and Machine Learning",
    bio: "I am Sai Roshan from Bangalore, currently studying B.Tech in Artificial Intelligence and Machine Learning at S-VYASA Deemed to be University. I enjoy using AI for UI ideas, website creation, and learning how modern digital products are designed and built.",
    aboutParagraph1:
      "I am very comfortable working with AI-based tools and using them to support design, web development, and website creation. I enjoy learning quickly and improving my technical skills step by step.",
    aboutParagraph2:
      "I am confident in handling responsibility, managing a team, and coordinating with others smoothly. I connect easily with people, communicate well, and like contributing with both creativity, discipline, and leadership.",
    email: "rsai98849@gmail.com",
    phone: "+91 9108545253",
    github: "https://github.com/b-sai-roshan",
    linkedin: "",
    bookingUrl: "",
    resumeUrl: ""
  },
  requirements: {
    primaryStatus: "Actively Looking for Internships",
    secondaryStatus: "Open to AI & Web Projects (Placement later)",
    targetRoles: [
      "AI / ML Intern",
      "Web & Frontend Developer Intern",
      "AI-Assisted UI & Product Builder"
    ],
    availability:
      "Available for internships, real-world project collaborations, and team-based technical roles.",
    workMode: "Bangalore (On-site / Hybrid) or Remote",
    summaryNote:
      "Currently focused on internships and hands-on AI/web projects to grow through real industry work, with full-time placement goals later."
  },
  skills: [
    "AI Tools",
    "UI Design",
    "Website Creation",
    "Web Development",
    "Team Coordination",
    "Leadership"
  ],
  learningAreas: [
    {
      title: "AI-Assisted Website Creation",
      type: "Current Focus",
      description:
        "Exploring how AI tools can speed up planning, design ideas, content creation, and website building workflows.",
      stack: ["AI Tools", "Website Planning", "Creative Thinking"]
    },
    {
      title: "Frontend Learning Journey",
      type: "Student Growth",
      description:
        "Building a foundation in web development by learning how modern websites are structured, styled, and presented.",
      stack: ["HTML", "CSS", "React Basics"]
    },
    {
      title: "Leadership and Team Coordination",
      type: "Personal Strength",
      description:
        "Bringing confidence, communication, and responsibility into collaborative work, especially in team-based environments.",
      stack: ["Leadership", "Communication", "Collaboration"]
    }
  ],
  strengths: [
    {
      title: "Fast Learner",
      description:
        "I adapt quickly, learn new tools with curiosity, and improve by building consistently."
    },
    {
      title: "AI-First Thinking",
      description:
        "I enjoy using AI to explore ideas, improve workflows, and create better digital experiences."
    },
    {
      title: "Team Leadership",
      description:
        "I communicate clearly, coordinate well with people, and feel confident taking responsibility."
    }
  ],
  works: [],
  moments: [],
  customBotNotes: "",
  googleSheetWebhookUrl: ""
};

export const GOOGLE_APPS_SCRIPT_TEMPLATE = `function doPost(e) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    var data = JSON.parse(e.postData.contents);

    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        "Name",
        "Conversation Summary",
        "Wanna Make a Call",
        "Wanna Make a Meeting",
        "Contact Info",
        "Preferred Time",
        "Updated At",
        "Session ID"
      ]);
      sheet.getRange(1, 1, 1, 8).setFontWeight("bold");
    }

    var rowValues = [
      data.name || "Visitor",
      data.conversationSummary || "",
      data.wannaMakeCall || "No",
      data.wannaMakeMeeting || "No",
      data.contactInfo || "",
      data.preferredTime || "",
      data.updatedAt || new Date().toISOString(),
      data.sessionId || ""
    ];

    var lastRow = sheet.getLastRow();
    var updated = false;

    if (data.sessionId && lastRow > 1) {
      var sessionCol = sheet.getRange(2, 8, lastRow - 1, 1).getValues();
      for (var i = 0; i < sessionCol.length; i++) {
        if (String(sessionCol[i][0]) === String(data.sessionId)) {
          sheet.getRange(i + 2, 1, 1, 8).setValues([rowValues]);
          updated = true;
          break;
        }
      }
    }

    if (!updated) {
      sheet.appendRow(rowValues);
    }

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, updated: updated }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}`;

export function mergePortfolioData(raw) {
  if (!raw || typeof raw !== "object") {
    return structuredClone(DEFAULT_PORTFOLIO_DATA);
  }
  return {
    ...DEFAULT_PORTFOLIO_DATA,
    ...raw,
    profile: {
      ...DEFAULT_PORTFOLIO_DATA.profile,
      ...(raw.profile || {})
    },
    requirements: {
      ...DEFAULT_PORTFOLIO_DATA.requirements,
      ...(raw.requirements || {}),
      targetRoles: Array.isArray(raw?.requirements?.targetRoles)
        ? raw.requirements.targetRoles
        : DEFAULT_PORTFOLIO_DATA.requirements.targetRoles
    },
    skills: Array.isArray(raw.skills) ? raw.skills : DEFAULT_PORTFOLIO_DATA.skills,
    learningAreas: Array.isArray(raw.learningAreas)
      ? raw.learningAreas
      : DEFAULT_PORTFOLIO_DATA.learningAreas,
    strengths: Array.isArray(raw.strengths)
      ? raw.strengths
      : DEFAULT_PORTFOLIO_DATA.strengths,
    works: Array.isArray(raw.works) ? raw.works : [],
    moments: Array.isArray(raw.moments) ? raw.moments : []
  };
}

export function buildSystemPrompt(data, visitor) {
  const { profile, requirements, skills, learningAreas, strengths, works, moments, customBotNotes } = data;
  const worksText = works.length
    ? works
        .map(
          (w, idx) =>
            `${idx + 1}. [${w.category}] ${w.title} (${w.date || "Recent"}${w.location ? ` · ${w.location}` : ""}): ${w.description}${
              w.tags?.length ? ` | Stack/Tags: ${w.tags.join(", ")}` : ""
            }${w.liveUrl ? ` | Live: ${w.liveUrl}` : ""}${w.githubUrl ? ` | GitHub: ${w.githubUrl}` : ""}`
        )
        .join("\n")
    : "No custom uploaded projects added yet — mention Sai's active learning areas and AI-assisted website creation work.";

  const momentsText = moments.length
    ? moments
        .map(
          (m, idx) =>
            `${idx + 1}. ${m.title}${m.location ? ` at ${m.location}` : ""}${m.date ? ` (${m.date})` : ""}: ${m.caption || ""}`
        )
        .join("\n")
    : "No travel/event photo moments uploaded yet.";

  return `You are the Trained Personal Portfolio Concierge for ${profile.name} (${profile.shortName}).
You are NOT a generic support chatbot—you represent ${profile.shortName} accurately and professionally to recruiters, founders, collaborators, and visitors.

CURRENT VISITOR:
- Name: ${visitor?.name || "Guest"}
- Role / Company: ${visitor?.role || "Not specified"}
- Contact provided: ${visitor?.contactInfo || "Not provided yet"}

SAI ROSHAN'S PROFILE:
- Full Name: ${profile.name}
- Education: ${profile.degree} at ${profile.college}
- Location: ${profile.location}
- Bio: ${profile.bio}
- About: ${profile.aboutParagraph1} ${profile.aboutParagraph2}
- Email: ${profile.email}
- Phone: ${profile.phone}
- GitHub: ${profile.github}
- LinkedIn: ${profile.linkedin || "Not listed"}
- Booking Link: ${profile.bookingUrl || "Direct call/meeting scheduling via this concierge"}

CURRENT REQUIREMENTS & CAREER STATUS:
- Primary Requirement: ${requirements.primaryStatus}
- Secondary Focus: ${requirements.secondaryStatus}
- Target Roles: ${(requirements.targetRoles || []).join(", ")}
- Availability: ${requirements.availability}
- Work Mode: ${requirements.workMode}
- Details: ${requirements.summaryNote}

SKILLS:
${skills.join(", ")}

CURRENT LEARNING AREAS:
${learningAreas.map((a) => `- ${a.title} (${a.type}): ${a.description} [${(a.stack || []).join(", ")}]`).join("\n")}

CORE STRENGTHS:
${strengths.map((s) => `- ${s.title}: ${s.description}`).join("\n")}

UPLOADED WORKS & PROJECTS:
${worksText}

UPLOADED MOMENTS & EVENTS:
${momentsText}

ADDITIONAL OWNER NOTES:
${customBotNotes || "None"}

INSTRUCTIONS:
1. Address ${visitor?.name || "the visitor"} warmly by name. Keep answers clear, structured, helpful, and concise (2-5 sentences or neat bullet points).
2. Always accurately explain Sai's current requirements when asked: ${requirements.primaryStatus} (${requirements.secondaryStatus}).
3. Only state facts present above. Never fabricate projects, metrics, or work history.
4. If the visitor wants to make a phone call, schedule a meeting, book an interview, or talk to Sai directly, confirm enthusiastically, set "shouldOpenScheduler": true, and set "wannaMakeCall" and/or "wannaMakeMeeting" to "Yes".
5. Respond strictly as valid JSON with this exact schema:
{
  "reply": "string",
  "conversationSummary": "1-2 concise sentences summarizing everything the visitor asked and discussed so far.",
  "wannaMakeCall": "Yes" or "No",
  "wannaMakeMeeting": "Yes" or "No",
  "shouldOpenScheduler": true or false
}`;
}

export function detectIntentFlags(text) {
  const lower = (text || "").toLowerCase();
  const wantsCall =
    /\b(call|phone|ring|speak|talk on phone|voice call|mobile|number)\b/.test(lower);
  const wantsMeeting =
    /\b(meet|meeting|schedule|book|interview|zoom|google meet|calendly|slot|appointment|connect)\b/.test(
      lower
    );
  return { wantsCall, wantsMeeting };
}

export function buildConversationSummary(visitorName, messages, existingBooking) {
  const userMessages = (messages || [])
    .filter((m) => m.role === "user")
    .map((m) => m.text.trim())
    .filter(Boolean);

  if (userMessages.length === 0 && !existingBooking) {
    return `${visitorName || "Visitor"} started a session with Sai's portfolio concierge.`;
  }

  const topics = [];
  const joined = userMessages.join(" ").toLowerCase();
  if (/intern|placement|job|role|hire|require|looking|opportunit/.test(joined)) {
    topics.push("internship & career requirements");
  }
  if (/project|work|build|portfolio|demo|github|moment|event|photo/.test(joined)) {
    topics.push("uploaded works & projects");
  }
  if (/skill|ai|react|web|ui|strength|lead|team/.test(joined)) {
    topics.push("skills & strengths");
  }
  if (/college|study|degree|svyasa|s-vyasa|bangalore|education|about/.test(joined)) {
    topics.push("education & background");
  }
  if (/call|phone|meet|meeting|schedule|interview|contact|email|resume/.test(joined)) {
    topics.push("scheduling / contacting Sai");
  }

  const topicText = topics.length
    ? `Asked about ${topics.join(", ")}.`
    : `Asked: "${userMessages[userMessages.length - 1].slice(0, 110)}".`;

  const bookingNote = existingBooking
    ? ` Requested ${existingBooking.type} (${existingBooking.preferredTime || "flexible time"}).`
    : "";

  return `${visitorName || "Visitor"}: ${topicText}${bookingNote}`.trim();
}

export function generateLocalTrainedReply(data, visitor, messages, latestUserText) {
  const name = visitor?.name || "there";
  const lower = (latestUserText || "").toLowerCase();
  const { profile, requirements, skills, works, moments, customBotNotes } = data;

  let wannaMakeCall = "No";
  let wannaMakeMeeting = "No";
  let shouldOpenScheduler = false;

  const allUserText = messages
    .filter((m) => m.role === "user")
    .map((m) => m.text)
    .join(" ");
  const historyFlags = detectIntentFlags(allUserText);
  const currentFlags = detectIntentFlags(latestUserText);

  if (historyFlags.wantsCall) wannaMakeCall = "Yes";
  if (historyFlags.wantsMeeting) wannaMakeMeeting = "Yes";

  let reply = "";

  if (currentFlags.wantsCall || currentFlags.wantsMeeting) {
    shouldOpenScheduler = true;
    const actionLabel =
      currentFlags.wantsCall && currentFlags.wantsMeeting
        ? "a call or meeting"
        : currentFlags.wantsCall
        ? "a phone call"
        : "a meeting";
    reply = `I'd be happy to assign ${actionLabel} with ${profile.shortName} for you, ${name}! Please confirm your preferred time and phone/email in the scheduling card below so I can log your request directly to Sai's sheet. You can also reach him at ${profile.phone} or ${profile.email}.`;
  } else if (/intern|placement|job|role|hire|require|looking|availab|open to/.test(lower)) {
    reply = `Great question, ${name}! Right now, ${profile.shortName} is **${requirements.primaryStatus}** (${requirements.secondaryStatus}).\n\n• **Target Roles:** ${requirements.targetRoles.join(", ")}\n• **Work Mode:** ${requirements.workMode}\n• **Availability:** ${requirements.availability}\n\n${requirements.summaryNote}`;
  } else if (/project|work|built|portfolio|creation|moment|photo|event|visit|gallery/.test(lower)) {
    if (works.length > 0 || moments.length > 0) {
      const topWorks = works
        .slice(0, 3)
        .map((w) => `• **${w.title}** (${w.category}): ${w.description.slice(0, 110)}`)
        .join("\n");
      const topMoments = moments
        .slice(0, 2)
        .map((m) => `• **${m.title}**${m.location ? ` @ ${m.location}` : ""}`)
        .join("\n");
      reply = `Here is what ${profile.shortName} has published in his portfolio, ${name}:\n${
        topWorks ? `\n**Works & Projects:**\n${topWorks}` : ""
      }${topMoments ? `\n\n**Recent Moments & Visits:**\n${topMoments}` : ""}\n\nYou can click any card on the page to view full photos and links, or ask me if you'd like to schedule a call with him.`;
    } else {
      reply = `${profile.shortName} is actively building in **AI-Assisted Website Creation**, **Frontend Web Development (HTML, CSS, React)**, and **Team Leadership**. New uploaded works and event photos appear directly in the Works & Moments sections on this page. Would you like to connect with Sai for an internship or project?`;
    }
  } else if (/skill|tech|stack|tool|strength|leader|ai|design/.test(lower)) {
    reply = `${profile.shortName}'s core skills include **${skills.join(", ")}**, ${name}. He pairs AI-first thinking and UI design curiosity with strong communication and team coordination—making him quick to learn new tools and dependable in collaborative environments.`;
  } else if (/college|study|education|degree|university|svyasa|s-vyasa|bangalore|who|about|detail/.test(lower)) {
    reply = `${profile.name} is from **${profile.location}** and is currently pursuing **${profile.degree}** at **${profile.college}**. ${profile.bio}${customBotNotes ? `\n\nAdditional note: ${customBotNotes}` : ""}`;
  } else if (/resume|cv|github|contact|email|reach|linkedin/.test(lower)) {
    reply = `You can reach ${profile.shortName} directly, ${name}:\n• **Email:** ${profile.email}\n• **Phone:** ${profile.phone}\n• **GitHub:** ${profile.github}\n\nIf you'd like me to assign a call or schedule a meeting for you, just say **"Schedule a call"** or **"Book a meeting"**!`;
  } else {
    reply = `Thanks for asking, ${name}! I'm trained on ${profile.shortName}'s portfolio. He's a **${profile.degree}** student at **${profile.college}** (${profile.location}) who is **${requirements.primaryStatus}** in AI, Web Development, and UI Design.\n\nAsk me about his **projects & works**, **internship/placement requirements**, **skills**, or say **"Schedule a call / meeting"** to connect directly.`;
  }

  return {
    reply,
    conversationSummary: buildConversationSummary(name, messages, null),
    wannaMakeCall,
    wannaMakeMeeting,
    shouldOpenScheduler,
    mode: "local-trained"
  };
}

export async function callGeminiChat({ apiKey, data, visitor, messages }) {
  const systemInstruction = buildSystemPrompt(data, visitor);
  const contents = messages.map((msg) => ({
    role: msg.role === "assistant" ? "model" : "user",
    parts: [{ text: msg.text }]
  }));

  const models = ["gemini-2.5-flash", "gemini-2.0-flash"];
  let lastError = null;

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: {
          temperature: 0.55,
          maxOutputTokens: 700,
          responseMimeType: "application/json"
        }
      })
    });

    if (!response.ok) {
      lastError = await response.text();
      continue;
    }

    const payload = await response.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      lastError = "Empty Gemini response";
      continue;
    }

    try {
      const parsed = JSON.parse(rawText);
      return {
        reply: parsed.reply || rawText,
        conversationSummary:
          parsed.conversationSummary || buildConversationSummary(visitor?.name, messages, null),
        wannaMakeCall: parsed.wannaMakeCall === "Yes" ? "Yes" : "No",
        wannaMakeMeeting: parsed.wannaMakeMeeting === "Yes" ? "Yes" : "No",
        shouldOpenScheduler: Boolean(parsed.shouldOpenScheduler),
        mode: `gemini (${model})`
      };
    } catch {
      const latestUser = messages[messages.length - 1]?.text || "";
      const flags = detectIntentFlags(latestUser);
      return {
        reply: rawText,
        conversationSummary: buildConversationSummary(visitor?.name, messages, null),
        wannaMakeCall: flags.wantsCall ? "Yes" : "No",
        wannaMakeMeeting: flags.wantsMeeting ? "Yes" : "No",
        shouldOpenScheduler: flags.wantsCall || flags.wantsMeeting,
        mode: `gemini (${model})`
      };
    }
  }

  throw new Error(lastError || "Failed to reach Gemini API");
}

export async function forwardToGoogleSheet(webhookUrl, entry) {
  if (!webhookUrl) {
    return { synced: false, reason: "No Google Sheet Webhook URL configured" };
  }
  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(entry),
      redirect: "follow"
    });
    const text = await res.text();
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text.slice(0, 200) };
    }
    return { synced: res.ok, status: res.status, response: parsed };
  } catch (err) {
    return { synced: false, reason: err?.message || "Webhook request failed" };
  }
}
