/**
 * Vercel Edge Function — GET /api/health
 *
 * Tiny diagnostic endpoint used to confirm a Vercel deployment has the
 * DEEPSEEK_API_KEY wired up. Never returns the key itself — just whether
 * it is present, and which model the proxy will use.
 */

export const config = {
  runtime: "edge",
};

export default async function handler(): Promise<Response> {
  return new Response(
    JSON.stringify({
      ok: true,
      hasKey: Boolean(process.env.DEEPSEEK_API_KEY),
      model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
    }),
    {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    },
  );
}
