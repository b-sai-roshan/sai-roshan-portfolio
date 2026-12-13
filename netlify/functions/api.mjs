import crypto from "node:crypto";
import { getStore } from "@netlify/blobs";
import {
  DEFAULT_PORTFOLIO_DATA,
  GOOGLE_APPS_SCRIPT_TEMPLATE,
  buildConversationSummary,
  callGeminiChat,
  forwardToGoogleSheet,
  generateLocalTrainedReply,
  mergePortfolioData
} from "../../lib/portfolio-core.mjs";

const STORE_NAME = "sai-portfolio-data";
const PORTFOLIO_KEY = "portfolio-json";
const LOGS_KEY = "chat-logs-json";

function getEnv() {
  const get = (k) => (typeof Netlify !== "undefined" && Netlify?.env?.get ? Netlify.env.get(k) : process.env[k]) || "";
  return {
    GEMINI_API_KEY: get("GEMINI_API_KEY"),
    ADMIN_PASSCODE: get("ADMIN_PASSCODE") || "roshan2026",
    GOOGLE_SHEET_WEBHOOK_URL: get("GOOGLE_SHEET_WEBHOOK_URL")
  };
}

function signToken(passcode) {
  return crypto
    .createHmac("sha256", passcode)
    .update("sai-roshan-owner-studio-v1")
    .digest("hex");
}

function isAuthorized(req, env) {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return false;
  const expected = signToken(env.ADMIN_PASSCODE);
  if (token.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

async function readPortfolio(store) {
  const raw = await store.get(PORTFOLIO_KEY, { type: "json" });
  return raw ? mergePortfolioData(raw) : structuredClone(DEFAULT_PORTFOLIO_DATA);
}

async function writePortfolio(store, data) {
  const merged = mergePortfolioData(data);
  await store.setJSON(PORTFOLIO_KEY, merged);
  return merged;
}

async function readLogs(store) {
  const raw = await store.get(LOGS_KEY, { type: "json" });
  return Array.isArray(raw) ? raw : [];
}

async function upsertLog(store, entry) {
  const logs = await readLogs(store);
  const idx = logs.findIndex((item) => item.sessionId === entry.sessionId);
  if (idx >= 0) {
    logs[idx] = { ...logs[idx], ...entry };
  } else {
    logs.unshift(entry);
  }
  await store.setJSON(LOGS_KEY, logs.slice(0, 200));
  return logs[idx >= 0 ? idx : 0];
}

export default async (req) => {
  const url = new URL(req.url);
  const pathname = url.pathname;
  const env = getEnv();
  const store = getStore(STORE_NAME);

  try {
    if (req.method === "GET" && pathname.startsWith("/api/media/")) {
      const key = decodeURIComponent(pathname.slice("/api/media/".length));
      const entry = await store.getWithMetadata(`media/${key}`, { type: "arrayBuffer" });
      if (!entry) {
        return new Response("Not found", { status: 404 });
      }
      return new Response(entry.data, {
        status: 200,
        headers: {
          "Content-Type": entry.metadata?.mimeType || "application/octet-stream",
          "Cache-Control": "public, max-age=86400"
        }
      });
    }

    if (req.method === "GET" && pathname === "/api/portfolio") {
      const data = await readPortfolio(store);
      const effectiveSheetUrl = env.GOOGLE_SHEET_WEBHOOK_URL || data.googleSheetWebhookUrl || "";
      return Response.json({
        portfolio: data,
        status: {
          hasGeminiKey: Boolean(env.GEMINI_API_KEY),
          hasSheetWebhook: Boolean(effectiveSheetUrl),
          hasResume: Boolean(data.profile?.resumeUrl),
          isLocalDev: false
        }
      });
    }

    if (req.method === "POST" && pathname === "/api/auth") {
      const body = await req.json();
      if (body.action === "verify") {
        return Response.json({ authenticated: isAuthorized(req, env) });
      }
      if (String(body.passcode || "") === String(env.ADMIN_PASSCODE)) {
        return Response.json({ authenticated: true, token: signToken(env.ADMIN_PASSCODE) });
      }
      return Response.json({ authenticated: false, error: "Incorrect owner passcode" }, { status: 401 });
    }

    if (req.method === "PUT" && pathname === "/api/portfolio") {
      if (!isAuthorized(req, env)) {
        return Response.json({ error: "Owner authentication required" }, { status: 401 });
      }
      const body = await req.json();
      const current = await readPortfolio(store);
      const updated = await writePortfolio(store, {
        ...current,
        profile: body.profile ? { ...current.profile, ...body.profile } : current.profile,
        requirements: body.requirements
          ? { ...current.requirements, ...body.requirements }
          : current.requirements,
        skills: Array.isArray(body.skills) ? body.skills : current.skills,
        learningAreas: Array.isArray(body.learningAreas) ? body.learningAreas : current.learningAreas,
        strengths: Array.isArray(body.strengths) ? body.strengths : current.strengths,
        customBotNotes:
          typeof body.customBotNotes === "string" ? body.customBotNotes : current.customBotNotes,
        googleSheetWebhookUrl:
          typeof body.googleSheetWebhookUrl === "string"
            ? body.googleSheetWebhookUrl.trim()
            : current.googleSheetWebhookUrl
      });
      return Response.json({ portfolio: updated });
    }

    if (pathname === "/api/works") {
      if (!isAuthorized(req, env)) {
        return Response.json({ error: "Owner authentication required" }, { status: 401 });
      }
      const current = await readPortfolio(store);
      const body = await req.json();
      const itemKind = body.kind === "moment" ? "moment" : "work";
      const listKey = itemKind === "moment" ? "moments" : "works";

      if (req.method === "POST") {
        const newItem = {
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
          ...body.item
        };
        current[listKey] = [newItem, ...(current[listKey] || [])];
        const saved = await writePortfolio(store, current);
        return Response.json({ portfolio: saved, item: newItem }, { status: 201 });
      }
      if (req.method === "PUT") {
        current[listKey] = (current[listKey] || []).map((item) =>
          item.id === body.id ? { ...item, ...body.item, id: item.id } : item
        );
        const saved = await writePortfolio(store, current);
        return Response.json({ portfolio: saved });
      }
      if (req.method === "DELETE") {
        current[listKey] = (current[listKey] || []).filter((item) => item.id !== body.id);
        const saved = await writePortfolio(store, current);
        return Response.json({ portfolio: saved });
      }
    }

    if (req.method === "POST" && pathname === "/api/upload") {
      if (!isAuthorized(req, env)) {
        return Response.json({ error: "Owner authentication required" }, { status: 401 });
      }
      const body = await req.json();
      const base64 = String(body.dataBase64 || "").replace(/^data:[^;]+;base64,/, "");
      if (!base64) {
        return Response.json({ error: "Missing file data" }, { status: 400 });
      }
      const cleanName = `${Date.now()}-${String(body.filename || "asset").replace(/[^a-zA-Z0-9._-]/g, "-")}`;
      const buf = Buffer.from(base64, "base64");
      await store.set(`media/${cleanName}`, buf, {
        metadata: { mimeType: body.mimeType || "application/octet-stream" }
      });

      const mediaUrl = `/api/media/${encodeURIComponent(cleanName)}`;
      if (body.kind === "resume") {
        const current = await readPortfolio(store);
        current.profile.resumeUrl = mediaUrl;
        await writePortfolio(store, current);
      }
      return Response.json({ url: mediaUrl, filename: cleanName }, { status: 201 });
    }

    if (req.method === "POST" && pathname === "/api/chat") {
      const body = await req.json();
      const data = await readPortfolio(store);
      const visitor = body.visitor || { name: "Visitor" };
      const messages = Array.isArray(body.messages) ? body.messages : [];
      const sessionId = String(body.sessionId || crypto.randomUUID());
      const latestUser = messages[messages.length - 1]?.text || "";

      let result;
      if (env.GEMINI_API_KEY) {
        try {
          result = await callGeminiChat({
            apiKey: env.GEMINI_API_KEY,
            data,
            visitor,
            messages
          });
        } catch (err) {
          const fallback = generateLocalTrainedReply(data, visitor, messages, latestUser);
          result = {
            ...fallback,
            mode: "local-fallback",
            geminiError: err?.message || "Gemini call failed"
          };
        }
      } else {
        result = generateLocalTrainedReply(data, visitor, messages, latestUser);
      }

      const existingLogs = await readLogs(store);
      const prev = existingLogs.find((l) => l.sessionId === sessionId);
      const wannaMakeCall =
        prev?.wannaMakeCall === "Yes" || result.wannaMakeCall === "Yes" ? "Yes" : "No";
      const wannaMakeMeeting =
        prev?.wannaMakeMeeting === "Yes" || result.wannaMakeMeeting === "Yes" ? "Yes" : "No";

      const logEntry = await upsertLog(store, {
        sessionId,
        name: visitor.name || "Visitor",
        role: visitor.role || prev?.role || "",
        conversationSummary: result.conversationSummary,
        wannaMakeCall,
        wannaMakeMeeting,
        contactInfo: prev?.contactInfo || visitor.contactInfo || "",
        preferredTime: prev?.preferredTime || "",
        updatedAt: new Date().toISOString()
      });

      const webhookUrl = env.GOOGLE_SHEET_WEBHOOK_URL || data.googleSheetWebhookUrl || "";
      const sheetResult = await forwardToGoogleSheet(webhookUrl, logEntry);

      return Response.json({
        ...result,
        wannaMakeCall,
        wannaMakeMeeting,
        sessionId,
        sheetSynced: sheetResult.synced
      });
    }

    if (req.method === "POST" && pathname === "/api/schedule-call") {
      const body = await req.json();
      const data = await readPortfolio(store);
      const sessionId = String(body.sessionId || crypto.randomUUID());
      const existingLogs = await readLogs(store);
      const prev = existingLogs.find((l) => l.sessionId === sessionId);

      const requestType = body.requestType || "call";
      const wannaMakeCall =
        requestType === "call" || requestType === "both" || prev?.wannaMakeCall === "Yes"
          ? "Yes"
          : "No";
      const wannaMakeMeeting =
        requestType === "meeting" || requestType === "both" || prev?.wannaMakeMeeting === "Yes"
          ? "Yes"
          : "No";

      const visitorName = body.visitor?.name || prev?.name || "Visitor";
      const summary = buildConversationSummary(visitorName, body.messages || [], {
        type:
          requestType === "both"
            ? "a phone call & meeting"
            : requestType === "meeting"
            ? "a meeting"
            : "a phone call",
        preferredTime: body.preferredTime
      });

      const logEntry = await upsertLog(store, {
        sessionId,
        name: visitorName,
        role: body.visitor?.role || prev?.role || "",
        conversationSummary: prev?.conversationSummary
          ? `${prev.conversationSummary} Scheduled ${requestType} (${body.preferredTime || "flexible"}).`
          : summary,
        wannaMakeCall,
        wannaMakeMeeting,
        contactInfo: body.contactInfo || prev?.contactInfo || "",
        preferredTime: body.preferredTime || "",
        notes: body.notes || "",
        updatedAt: new Date().toISOString()
      });

      const webhookUrl = env.GOOGLE_SHEET_WEBHOOK_URL || data.googleSheetWebhookUrl || "";
      const sheetResult = await forwardToGoogleSheet(webhookUrl, logEntry);

      return Response.json({
        ok: true,
        logEntry,
        sheetSynced: sheetResult.synced
      });
    }

    if (req.method === "GET" && pathname === "/api/logs") {
      if (!isAuthorized(req, env)) {
        return Response.json({ error: "Owner authentication required" }, { status: 401 });
      }
      const data = await readPortfolio(store);
      return Response.json({
        logs: await readLogs(store),
        appsScriptTemplate: GOOGLE_APPS_SCRIPT_TEMPLATE,
        hasEnvWebhook: Boolean(env.GOOGLE_SHEET_WEBHOOK_URL),
        savedWebhookUrl: data.googleSheetWebhookUrl || ""
      });
    }

    return Response.json({ error: "API route not found" }, { status: 404 });
  } catch (err) {
    return Response.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
};

export const config = {
  path: "/api/*"
};
