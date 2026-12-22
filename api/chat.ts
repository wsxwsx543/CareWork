/**
 * Vercel Edge Function — POST /api/chat
 *
 * Streams a chat completion from DeepSeek (OpenAI-compatible) and re-frames
 * the upstream SSE into the simpler `{ "delta": "..." }` / `[DONE]` format
 * that the React client (`src/lib/ai.ts → streamChat`) already speaks. The
 * Express server in `server/index.ts` produces the same wire format for
 * local development, so the frontend code is unchanged.
 *
 * The DEEPSEEK_API_KEY lives only in the Vercel project environment — it is
 * never shipped to the browser bundle.
 */

export const config = {
  runtime: "edge",
};

type ChatRole = "system" | "user" | "assistant";

interface IncomingMessage {
  role: ChatRole;
  content: string;
}

interface ChatBody {
  messages: IncomingMessage[];
  temperature?: number;
}

interface UpstreamChunk {
  choices?: Array<{ delta?: { content?: string } }>;
}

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

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const apiKey = process.env.DEEPSEEK_API_KEY;
  const model = process.env.DEEPSEEK_MODEL ?? "deepseek-chat";
  const baseUrl = normalizeDeepSeekBaseUrl(process.env.DEEPSEEK_BASE_URL);

  if (!apiKey) {
    return jsonResponse(
      {
        error:
          "DEEPSEEK_API_KEY is not set in this Vercel project. Add it under Project Settings → Environment Variables and redeploy.",
      },
      500,
    );
  }

  let body: ChatBody;
  try {
    body = (await req.json()) as ChatBody;
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  if (!body?.messages?.length) {
    return jsonResponse({ error: "messages[] is required" }, 400);
  }

  // Forward the abort from the browser to the upstream call so we don't keep
  // generating tokens for a request the client already gave up on.
  const upstream = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: body.messages,
      temperature: body.temperature ?? 0.3,
      stream: true,
    }),
    signal: req.signal,
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => "");
    return jsonResponse(
      {
        error: `Upstream DeepSeek error (${upstream.status}): ${
          detail || upstream.statusText
        }`,
      },
      502,
    );
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstream.body!.getReader();
      let buffer = "";
      let finished = false;

      const send = (obj: unknown) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
      };

      try {
        while (!finished) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let sep: number;
          // Upstream SSE frames are separated by blank lines (\n\n).
          while ((sep = buffer.indexOf("\n\n")) !== -1) {
            const frame = buffer.slice(0, sep).trim();
            buffer = buffer.slice(sep + 2);
            if (!frame.startsWith("data:")) continue;
            const payload = frame.slice(5).trim();
            if (payload === "[DONE]") {
              controller.enqueue(encoder.encode("data: [DONE]\n\n"));
              finished = true;
              break;
            }
            try {
              const obj = JSON.parse(payload) as UpstreamChunk;
              const delta = obj.choices?.[0]?.delta?.content ?? "";
              if (delta) send({ delta });
            } catch {
              // Skip malformed frames silently — matches the client behaviour.
            }
          }
        }

        if (!finished) {
          // Reader closed without an explicit [DONE]; send one so the client
          // resolves cleanly instead of stalling on the final await.
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        }
        controller.close();
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Stream error from DeepSeek";
        send({ error: message });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      // Disable Nginx-style buffering on edges that honour it.
      "X-Accel-Buffering": "no",
    },
  });
}
