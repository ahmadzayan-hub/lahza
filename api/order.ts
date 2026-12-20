import { validateOrderPayload } from "../src/lib/orderPayload.js"; // explicit .js: the deployed function runs as Node ESM

/**
 * POST /api/order
 * Receives a finished order from the customize flow and forwards it, with the
 * print photo, to the back office: a Google Apps Script web app bound to the
 * master sheet (see ops/order-sheet). The script saves the photo to Drive and
 * appends a "Pending review" row. Nothing is printed until a person approves it.
 *
 * Config (Vercel project env vars, never in the browser):
 *   LAHZA_SHEET_WEBHOOK_URL  the Apps Script web app URL (…/exec)
 *   LAHZA_SHEET_SECRET       shared secret, same value as the script's SECRET property
 * Without them this returns 503 and the site falls back to WhatsApp-only ordering.
 */
declare const process: { env: Record<string, string | undefined> };

const ALLOWED_HOSTS = [/\.vercel\.app$/, /^lahza\.ae$/, /^www\.lahza\.ae$/, /^localhost(:\d+)?$/];

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

export async function POST(request: Request): Promise<Response> {
  const url = process.env.LAHZA_SHEET_WEBHOOK_URL;
  const secret = process.env.LAHZA_SHEET_SECRET;
  if (!url || !secret) return json(503, { ok: false, error: "not_configured" });

  // Only our own pages may submit (blocks casual cross-site abuse; not a security boundary).
  const origin = request.headers.get("origin");
  if (origin) {
    let host = "";
    try {
      host = new URL(origin).host;
    } catch {
      /* invalid origin */
    }
    if (!ALLOWED_HOSTS.some((re) => re.test(host))) return json(403, { ok: false, error: "origin" });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, { ok: false, error: "bad_json" });
  }
  const parsed = validateOrderPayload(body);
  if (!parsed.ok) return json(422, { ok: false, error: "invalid", field: parsed.field });

  try {
    // Apps Script answers POST with a redirect to the result; fetch follows it.
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "text/plain;charset=utf-8" }, // avoids an Apps Script CORS preflight quirk
      body: JSON.stringify({ secret, order: parsed.value }),
      redirect: "follow",
      signal: AbortSignal.timeout(20_000),
    });
    const out = (await res.json().catch(() => null)) as { ok?: boolean; duplicate?: boolean } | null;
    if (!res.ok || !out?.ok) return json(502, { ok: false, error: "sheet" });
    return json(200, { ok: true, ref: parsed.value.ref, duplicate: Boolean(out.duplicate) });
  } catch {
    return json(504, { ok: false, error: "sheet_timeout" });
  }
}

export function GET(): Response {
  return json(405, { ok: false, error: "method_not_allowed" });
}
