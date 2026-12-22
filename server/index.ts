import "dotenv/config";
import express from "express";
import cors from "cors";
import OpenAI from "openai";
import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";

const app = express();
app.use(cors());
app.use(express.json({ limit: "256kb" }));

const PORT = Number(process.env.API_PORT ?? 8787);
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL ?? "deepseek-chat";
function normalizeDeepSeekBaseUrl(raw?: string): string {
  const fallback = "https://api.deepseek.com/v1";
  const value = (raw ?? fallback).trim();
  // Accept either a root base URL (.../v1) or a mistakenly pasted full endpoint
  // (.../v1/chat/completions) and normalize to the API root.
  return value.replace(/\/chat\/completions\/?$/i, "").replace(/\/+$/, "");
}
const DEEPSEEK_BASE_URL = normalizeDeepSeekBaseUrl(process.env.DEEPSEEK_BASE_URL);

const client = DEEPSEEK_API_KEY
  ? new OpenAI({ apiKey: DEEPSEEK_API_KEY, baseURL: DEEPSEEK_BASE_URL })
  : null;

type ChatRole = "system" | "user" | "assistant";
interface IncomingMessage {
  role: ChatRole;
  content: string;
}
interface ChatBody {
  messages: IncomingMessage[];
  temperature?: number;
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    hasKey: Boolean(DEEPSEEK_API_KEY),
    model: DEEPSEEK_MODEL,
  });
});

app.post("/api/local-archive", async (req, res) => {
  try {
    const archiveDir = path.resolve(process.cwd(), "local-archive");
    await mkdir(archiveDir, { recursive: true });
    const record = {
      ...req.body,
      persistedAt: new Date().toISOString(),
    };
    await appendFile(
      path.join(archiveDir, "study-records.jsonl"),
      `${JSON.stringify(record)}\n`,
      "utf8",
    );
    res.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown local archive error";
    res.status(500).json({ ok: false, error: message });
  }
});

/**
 * Streaming chat completion via SSE.
 * Frames: `data: {"delta": "..."}\n\n` ... terminated by `data: [DONE]\n\n`.
 */
app.post("/api/chat", async (req, res) => {
  if (!client) {
    return res.status(500).json({
      error:
        "DEEPSEEK_API_KEY is not set on the server. Copy .env.example to .env and add your key.",
    });
  }

  const body = req.body as ChatBody;
  if (!body?.messages?.length) {
    return res.status(400).json({ error: "messages[] is required" });
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  // Express-compatible flushHeaders is not always typed
  (res as unknown as { flushHeaders?: () => void }).flushHeaders?.();

  const send = (obj: unknown) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

  const abortController = new AbortController();
  // Cancel the upstream request if the *client* disconnects before we finish.
  // We listen on the response (not the request) because Node emits `close` on
  // `req` once the request body has been fully read, which would prematurely
  // abort the upstream stream.
  let finished = false;
  res.on("close", () => {
    if (!finished) abortController.abort();
  });

  try {
    const stream = await client.chat.completions.create(
      {
        model: DEEPSEEK_MODEL,
        messages: body.messages,
        temperature: body.temperature ?? 0.3,
        stream: true,
      },
      { signal: abortController.signal },
    );

    for await (const chunk of stream) {
      const delta = chunk.choices?.[0]?.delta?.content ?? "";
      if (delta) send({ delta });
    }
    finished = true;
    res.write("data: [DONE]\n\n");
    res.end();
  } catch (err) {
    finished = true;
    const message = err instanceof Error ? err.message : "Unknown error";
    send({ error: message });
    res.end();
  }
});

interface FollowupsBody {
  /** Conversation history (already cleaned). */
  messages: IncomingMessage[];
  /** Optional context summary the client wants the model to take into account. */
  context?: string;
}

const FOLLOWUPS_SYSTEM = `You generate exactly three short, distinct, useful follow-up questions a clinician could ask next.

Hard requirements:
- Output ONLY a JSON array of exactly 3 strings. No prose, no code fences, no commentary.
- Each string is < 14 words, ends with a question mark.
- Tone: collegial, clinical, neutral; suggest-only language.
- Make the questions concretely actionable in the next reply (probe data, ask for trade-offs, propose a refinement).
- Avoid repeating language from the prior assistant reply.`;

/**
 * Best-effort extraction of the first JSON array of strings from messy model output.
 * Adapted from EcoCare's parseFollowUps.
 */
function extractFirstStringArray(text: string): string[] | null {
  if (!text) return null;
  const cleaned = text.replace(/```json|```/g, "").trim();
  // Try direct JSON parse
  try {
    const parsed = JSON.parse(cleaned);
    if (Array.isArray(parsed) && parsed.every((x) => typeof x === "string")) {
      return parsed as string[];
    }
  } catch {
    // fall through
  }
  // Find the first [...] block
  const match = cleaned.match(/\[[\s\S]*?\]/);
  if (match) {
    try {
      const parsed = JSON.parse(match[0]);
      if (Array.isArray(parsed) && parsed.every((x) => typeof x === "string")) {
        return parsed as string[];
      }
    } catch {
      // continue
    }
  }
  // Fallback: collect quoted strings
  const quoted = Array.from(cleaned.matchAll(/"([^"\n]{4,140})"/g)).map((m) => m[1]);
  if (quoted.length >= 3) return quoted.slice(0, 3);
  return null;
}

app.post("/api/followups", async (req, res) => {
  if (!client) {
    return res.json({ followUps: [] });
  }
  const body = req.body as FollowupsBody;
  if (!body?.messages?.length) {
    return res.status(400).json({ error: "messages[] is required" });
  }

  // Take a small slice of recent turns to keep the prompt focused.
  const recent = body.messages.slice(-6).map((m) => ({
    role: m.role,
    content: m.content,
  }));

  try {
    const completion = await client.chat.completions.create({
      model: DEEPSEEK_MODEL,
      temperature: 0.4,
      messages: [
        { role: "system", content: FOLLOWUPS_SYSTEM },
        ...(body.context
          ? [{ role: "system" as const, content: `Context:\n${body.context}` }]
          : []),
        ...recent,
        {
          role: "user",
          content:
            "Now produce the JSON array of 3 follow-up questions. Output JSON only.",
        },
      ],
    });

    const raw = completion.choices?.[0]?.message?.content ?? "";
    const parsed = extractFirstStringArray(raw) ?? [];
    const seen = new Set<string>();
    const followUps = parsed
      .map((s) => s.trim())
      .filter((s) => {
        const k = s.toLowerCase();
        if (!s || seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 3);
    res.json({ followUps });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    res.status(502).json({ error: "Failed to contact DeepSeek", detail: message });
  }
});

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(
    `[CareWork API] listening on http://localhost:${PORT} (model=${DEEPSEEK_MODEL}, key=${
      DEEPSEEK_API_KEY ? "set" : "missing"
    })`,
  );
});
