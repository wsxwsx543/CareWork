/**
 * Vercel Edge Function — POST /api/followups
 *
 * Generates exactly three short follow-up questions a clinician could ask
 * next, given the recent conversation and an optional context block. Mirrors
 * `server/index.ts → /api/followups` so the React client (`fetchFollowups`)
 * works against either runtime.
 */

export const config = {
  runtime: "edge",
};

type ChatRole = "system" | "user" | "assistant";

interface IncomingMessage {
  role: ChatRole;
  content: string;
}

interface FollowupsBody {
  messages: IncomingMessage[];
  context?: string;
}

interface UpstreamCompletion {
  choices?: Array<{ message?: { content?: string } }>;
}

const FOLLOWUPS_SYSTEM = `You generate exactly three short, distinct, useful follow-up questions a clinician could ask next.

Hard requirements:
- Output ONLY a JSON array of exactly 3 strings. No prose, no code fences, no commentary.
- Each string is < 14 words, ends with a question mark.
- Tone: collegial, clinical, neutral; suggest-only language.
- Make the questions concretely actionable in the next reply (probe data, ask for trade-offs, propose a refinement).
- Avoid repeating language from the prior assistant reply.`;

function normalizeDeepSeekBaseUrl(raw?: string): string {
  const fallback = "https://api.deepseek.com/v1";
  const value = (raw ?? fallback).trim();
  return value.replace(/\/chat\/completions\/?$/i, "").replace(/\/+$/, "");
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function extractFirstStringArray(text: string): string[] | null {
  if (!text) return null;
  const cleaned = text.replace(/```json|```/g, "").trim();
  try {
    const parsed = JSON.parse(cleaned);
    if (Array.isArray(parsed) && parsed.every((x) => typeof x === "string")) {
      return parsed as string[];
    }
  } catch {
    // fall through
  }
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
  const quoted = Array.from(cleaned.matchAll(/"([^"\n]{4,140})"/g)).map(
    (m) => m[1],
  );
  if (quoted.length >= 3) return quoted.slice(0, 3);
  return null;
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const apiKey = process.env.DEEPSEEK_API_KEY;
  const model = process.env.DEEPSEEK_MODEL ?? "deepseek-chat";
  const baseUrl = normalizeDeepSeekBaseUrl(process.env.DEEPSEEK_BASE_URL);

  if (!apiKey) {
    // Mirror the Express behaviour: silently degrade to an empty list when
    // there is no key, so the UI stays functional even on a key-less deploy.
    return jsonResponse({ followUps: [] });
  }

  let body: FollowupsBody;
  try {
    body = (await req.json()) as FollowupsBody;
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  if (!body?.messages?.length) {
    return jsonResponse({ error: "messages[] is required" }, 400);
  }

  const recent = body.messages.slice(-6).map((m) => ({
    role: m.role,
    content: m.content,
  }));

  try {
    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        messages: [
          { role: "system", content: FOLLOWUPS_SYSTEM },
          ...(body.context
            ? [{ role: "system", content: `Context:\n${body.context}` }]
            : []),
          ...recent,
          {
            role: "user",
            content:
              "Now produce the JSON array of 3 follow-up questions. Output JSON only.",
          },
        ],
      }),
      signal: req.signal,
    });

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      return jsonResponse(
        {
          error: "Failed to contact DeepSeek",
          detail: detail || upstream.statusText,
        },
        502,
      );
    }

    const data = (await upstream.json()) as UpstreamCompletion;
    const raw = data.choices?.[0]?.message?.content ?? "";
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
    return jsonResponse({ followUps });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return jsonResponse({ error: "Failed to contact DeepSeek", detail: message }, 502);
  }
}
