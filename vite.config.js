import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { defineConfig } from "vite";
import {
  DEFAULT_PORTFOLIO_DATA,
  GOOGLE_APPS_SCRIPT_TEMPLATE,
  buildConversationSummary,
  callGeminiChat,
  forwardToGoogleSheet,
  generateLocalTrainedReply,
  mergePortfolioData
} from "./lib/portfolio-core.mjs";

const ROOT_DIR = process.cwd();
const DATA_DIR = path.join(ROOT_DIR, ".data");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const PORTFOLIO_FILE = path.join(DATA_DIR, "portfolio-data.json");
const LOGS_FILE = path.join(DATA_DIR, "chat-logs.json");

function ensureDataDirs() {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function readLocalEnv() {
  const envPath = path.join(ROOT_DIR, ".env");
  const parsed = {};
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      parsed[key] = val;
    }
  }
  return {
    GEMINI_API_KEY: parsed.GEMINI_API_KEY || process.env.GEMINI_API_KEY || "",
    ADMIN_PASSCODE: parsed.ADMIN_PASSCODE || process.env.ADMIN_PASSCODE || "roshan2026",
    GOOGLE_SHEET_WEBHOOK_URL:
      parsed.GOOGLE_SHEET_WEBHOOK_URL || process.env.GOOGLE_SHEET_WEBHOOK_URL || ""
  };
}

function signToken(passcode) {
  return crypto
    .createHmac("sha256", passcode)
    .update("sai-roshan-owner-studio-v1")
    .digest("hex");
}

function isAuthorized(req, env) {
  const authHeader = req.headers["authorization"] || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return false;
  const expected = signToken(env.ADMIN_PASSCODE);
  if (token.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

function readPortfolio() {
  ensureDataDirs();
  if (!fs.existsSync(PORTFOLIO_FILE)) {
    const initial = structuredClone(DEFAULT_PORTFOLIO_DATA);
    fs.writeFileSync(PORTFOLIO_FILE, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(PORTFOLIO_FILE, "utf8"));
    return mergePortfolioData(raw);
  } catch {
    return structuredClone(DEFAULT_PORTFOLIO_DATA);
  }
}

function writePortfolio(data) {
  ensureDataDirs();
  const merged = mergePortfolioData(data);
  fs.writeFileSync(PORTFOLIO_FILE, JSON.stringify(merged, null, 2), "utf8");
  return merged;
}

function readLogs() {
  ensureDataDirs();
  if (!fs.existsSync(LOGS_FILE)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(LOGS_FILE, "utf8"));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function upsertLog(entry) {
  const logs = readLogs();
  const idx = logs.findIndex((item) => item.sessionId === entry.sessionId);
  if (idx >= 0) {
    logs[idx] = { ...logs[idx], ...entry };
  } else {
    logs.unshift(entry);
  }
  fs.writeFileSync(LOGS_FILE, JSON.stringify(logs.slice(0, 200), null, 2), "utf8");
  return logs[idx >= 0 ? idx : 0];
}

function readJsonBody(req, limitBytes = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

function getMimeFromExt(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  if (ext === ".svg") return "image/svg+xml";
  if (ext === ".pdf") return "application/pdf";
  return "application/octet-stream";
}

function createLocalApiMiddleware() {
  return async (req, res, next) => {
    const urlObj = new URL(req.url, "http://localhost");
    const pathname = urlObj.pathname;
    if (!pathname.startsWith("/api/")) {
      return next();
    }

    const env = readLocalEnv();

    try {
      // Serve uploaded local media
      if (req.method === "GET" && pathname.startsWith("/api/media/")) {
        const rawName = decodeURIComponent(pathname.slice("/api/media/".length));
        const safeName = path.basename(rawName);
        const target = path.join(UPLOADS_DIR, safeName);
        if (!fs.existsSync(target)) {
          return sendJson(res, 404, { error: "File not found" });
        }
        res.statusCode = 200;
        res.setHeader("Content-Type", getMimeFromExt(safeName));
        res.setHeader("Cache-Control", "public, max-age=3600");
        fs.createReadStream(target).pipe(res);
        return;
      }

      if (req.method === "GET" && pathname === "/api/portfolio") {
        const data = readPortfolio();
        const hasPublicResume = fs.existsSync(path.join(ROOT_DIR, "public", "resume.pdf"));
        const effectiveSheetUrl = env.GOOGLE_SHEET_WEBHOOK_URL || data.googleSheetWebhookUrl || "";
        return sendJson(res, 200, {
          portfolio: data,
          status: {
            hasGeminiKey: Boolean(env.GEMINI_API_KEY),
            hasSheetWebhook: Boolean(effectiveSheetUrl),
            hasResume: Boolean(data.profile?.resumeUrl || hasPublicResume),
            isLocalDev: true
          }
        });
      }

      if (req.method === "POST" && pathname === "/api/auth") {
        const body = await readJsonBody(req);
        if (body.action === "verify") {
          return sendJson(res, 200, { authenticated: isAuthorized(req, env) });
        }
        if (String(body.passcode || "") === String(env.ADMIN_PASSCODE)) {
          return sendJson(res, 200, {
            authenticated: true,
            token: signToken(env.ADMIN_PASSCODE)
          });
        }
        return sendJson(res, 401, { authenticated: false, error: "Incorrect owner passcode" });
      }

      if (req.method === "PUT" && pathname === "/api/portfolio") {
        if (!isAuthorized(req, env)) {
          return sendJson(res, 401, { error: "Owner authentication required" });
        }
        const body = await readJsonBody(req);
        const current = readPortfolio();
        const updated = writePortfolio({
          ...current,
          profile: body.profile ? { ...current.profile, ...body.profile } : current.profile,
          requirements: body.requirements
            ? { ...current.requirements, ...body.requirements }
            : current.requirements,
          skills: Array.isArray(body.skills) ? body.skills : current.skills,
          learningAreas: Array.isArray(body.learningAreas)
            ? body.learningAreas
            : current.learningAreas,
          strengths: Array.isArray(body.strengths) ? body.strengths : current.strengths,
          customBotNotes:
            typeof body.customBotNotes === "string"
              ? body.customBotNotes
              : current.customBotNotes,
          googleSheetWebhookUrl:
            typeof body.googleSheetWebhookUrl === "string"
              ? body.googleSheetWebhookUrl.trim()
              : current.googleSheetWebhookUrl
        });
        return sendJson(res, 200, { portfolio: updated });
      }

      if (pathname === "/api/works") {
        if (!isAuthorized(req, env)) {
          return sendJson(res, 401, { error: "Owner authentication required" });
        }
        const current = readPortfolio();
        if (req.method === "POST") {
          const body = await readJsonBody(req);
          const itemKind = body.kind === "moment" ? "moment" : "work";
          const newItem = {
            id: crypto.randomUUID(),
            createdAt: new Date().toISOString(),
            ...body.item
          };
          if (itemKind === "moment") {
            current.moments = [newItem, ...(current.moments || [])];
          } else {
            current.works = [newItem, ...(current.works || [])];
          }
          const saved = writePortfolio(current);
          return sendJson(res, 201, { portfolio: saved, item: newItem });
        }
        if (req.method === "PUT") {
          const body = await readJsonBody(req);
          const itemKind = body.kind === "moment" ? "moment" : "work";
          const listKey = itemKind === "moment" ? "moments" : "works";
          current[listKey] = (current[listKey] || []).map((item) =>
            item.id === body.id ? { ...item, ...body.item, id: item.id } : item
          );
          const saved = writePortfolio(current);
          return sendJson(res, 200, { portfolio: saved });
        }
        if (req.method === "DELETE") {
          const body = await readJsonBody(req);
          const itemKind = body.kind === "moment" ? "moment" : "work";
          const listKey = itemKind === "moment" ? "moments" : "works";
          current[listKey] = (current[listKey] || []).filter((item) => item.id !== body.id);
          const saved = writePortfolio(current);
          return sendJson(res, 200, { portfolio: saved });
        }
      }

      if (req.method === "POST" && pathname === "/api/upload") {
        if (!isAuthorized(req, env)) {
          return sendJson(res, 401, { error: "Owner authentication required" });
        }
        const body = await readJsonBody(req);
        const base64 = String(body.dataBase64 || "").replace(/^data:[^;]+;base64,/, "");
        if (!base64) {
          return sendJson(res, 400, { error: "Missing file data" });
        }
        ensureDataDirs();
        const rawExt = path.extname(body.filename || "") || ".bin";
        const cleanBase = path
          .basename(body.filename || "upload", rawExt)
          .replace(/[^a-zA-Z0-9_-]/g, "-")
          .slice(0, 40);
        const savedName = `${Date.now()}-${cleanBase || "asset"}${rawExt.toLowerCase()}`;
        const buffer = Buffer.from(base64, "base64");
        fs.writeFileSync(path.join(UPLOADS_DIR, savedName), buffer);

        const mediaUrl = `/api/media/${encodeURIComponent(savedName)}`;
        if (body.kind === "resume") {
          const current = readPortfolio();
          current.profile.resumeUrl = mediaUrl;
          writePortfolio(current);
        }
        return sendJson(res, 201, { url: mediaUrl, filename: savedName });
      }

      if (req.method === "POST" && pathname === "/api/chat") {
        const body = await readJsonBody(req);
        const data = readPortfolio();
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

        const existingLogs = readLogs();
        const prev = existingLogs.find((l) => l.sessionId === sessionId);
        const wannaMakeCall =
          prev?.wannaMakeCall === "Yes" || result.wannaMakeCall === "Yes" ? "Yes" : "No";
        const wannaMakeMeeting =
          prev?.wannaMakeMeeting === "Yes" || result.wannaMakeMeeting === "Yes" ? "Yes" : "No";

        const logEntry = upsertLog({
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

        return sendJson(res, 200, {
          ...result,
          wannaMakeCall,
          wannaMakeMeeting,
          sessionId,
          sheetSynced: sheetResult.synced
        });
      }

      if (req.method === "POST" && pathname === "/api/schedule-call") {
        const body = await readJsonBody(req);
        const data = readPortfolio();
        const sessionId = String(body.sessionId || crypto.randomUUID());
        const existingLogs = readLogs();
        const prev = existingLogs.find((l) => l.sessionId === sessionId);

        const requestType = body.requestType || "call"; // "call" | "meeting" | "both"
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

        const logEntry = upsertLog({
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

        return sendJson(res, 200, {
          ok: true,
          logEntry,
          sheetSynced: sheetResult.synced
        });
      }

      if (req.method === "GET" && pathname === "/api/logs") {
        if (!isAuthorized(req, env)) {
          return sendJson(res, 401, { error: "Owner authentication required" });
        }
        const data = readPortfolio();
        return sendJson(res, 200, {
          logs: readLogs(),
          appsScriptTemplate: GOOGLE_APPS_SCRIPT_TEMPLATE,
          hasEnvWebhook: Boolean(env.GOOGLE_SHEET_WEBHOOK_URL),
          savedWebhookUrl: data.googleSheetWebhookUrl || ""
        });
      }

      return sendJson(res, 404, { error: "API route not found" });
    } catch (err) {
      return sendJson(res, 500, { error: err?.message || "Internal server error" });
    }
  };
}

function localPortfolioApiPlugin() {
  const middleware = createLocalApiMiddleware();
  return {
    name: "local-portfolio-api",
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    }
  };
}

export default defineConfig({
  plugins: [localPortfolioApiPlugin()],
  server: {
    port: 5173,
    strictPort: false
  }
});
