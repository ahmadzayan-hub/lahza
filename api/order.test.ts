import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./order";

declare const process: { env: Record<string, string | undefined> };

const order = {
  ref: "LHZ-2026-K7Q2M", createdAt: "2026-12-20T10:00:00.000Z", lang: "en", mode: "link",
  packageId: "keepsake", packageName: "The Keepsake", subtotal: 149, deliveryFee: 40, total: 189,
  recipientName: "", giftMessage: "", deliverName: "Omar", deliverPhone: "0501234567", emirate: "abu-dhabi",
  area: "", date: "2026-12-24", slot: "evening", leaveAtDoor: true,
  photoCheck: { verdict: "good", width: 1600, height: 1600, issues: [] },
  photo: "data:image/jpeg;base64,/9j/4AAQ",
};
const req = (body: unknown, origin = "https://lahza-x.vercel.app") =>
  new Request("https://site/api/order", { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) });

describe("POST /api/order", () => {
  beforeEach(() => {
    process.env.LAHZA_SHEET_WEBHOOK_URL = "https://script.google.com/macros/s/x/exec";
    process.env.LAHZA_SHEET_SECRET = "s3cret";
  });
  afterEach(() => vi.unstubAllGlobals());

  it("returns 503 when not configured, so the site falls back to WhatsApp", async () => {
    delete process.env.LAHZA_SHEET_SECRET;
    expect((await POST(req(order))).status).toBe(503);
  });
  it("forwards a valid order with the secret and reports success", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true })));
    vi.stubGlobal("fetch", fetchMock);
    const res = await POST(req(order));
    expect(res.status).toBe(200);
    const sent = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(sent.secret).toBe("s3cret");
    expect(sent.order.ref).toBe(order.ref);
  });
  it("rejects invalid orders and foreign origins without calling the sheet", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await POST(req({ ...order, deliverPhone: "x" }))).status).toBe(422);
    expect((await POST(req(order, "https://evil.example"))).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("reports a sheet failure as 502", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: false, error: "auth" }))));
    expect((await POST(req(order))).status).toBe(502);
  });
});
