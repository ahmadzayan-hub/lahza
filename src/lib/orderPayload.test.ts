import { describe, expect, it } from "vitest";
import { validateOrderPayload } from "./orderPayload";

const good = {
  ref: "LHZ-2026-K7Q2M",
  createdAt: "2026-12-20T10:00:00.000Z",
  lang: "ar",
  mode: "now",
  packageId: "keepsake",
  packageName: "The Keepsake",
  subtotal: 149,
  deliveryFee: 0,
  total: 149,
  recipientName: "",
  giftMessage: "Happy birthday",
  deliverName: "Aisha",
  deliverPhone: "+971 50 123 4567",
  emirate: "dubai",
  area: "Al Barsha",
  date: "2026-12-24",
  slot: "morning",
  leaveAtDoor: false,
  photoCheck: { verdict: "warn", width: 1200, height: 1200, issues: ["lowRes"] },
  photo: "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
};

describe("validateOrderPayload", () => {
  it("accepts a complete order", () => {
    const r = validateOrderPayload(good);
    expect(r.ok).toBe(true);
  });
  it("names the first bad field", () => {
    expect(validateOrderPayload({ ...good, deliverPhone: "call me" })).toEqual({ ok: false, field: "deliverPhone" });
    expect(validateOrderPayload({ ...good, ref: "LHZ-2026-1" })).toEqual({ ok: false, field: "ref" });
    expect(validateOrderPayload({ ...good, date: "24/12/2026" })).toEqual({ ok: false, field: "date" });
  });
  it("never accepts a photo that failed the check, or a non-image", () => {
    expect(validateOrderPayload({ ...good, photoCheck: { ...good.photoCheck, verdict: "bad" } }).ok).toBe(false);
    expect(validateOrderPayload({ ...good, photo: "data:text/html;base64,PHNjcmlwdD4=" })).toEqual({ ok: false, field: "photo" });
  });
  it("rejects oversized text", () => {
    expect(validateOrderPayload({ ...good, giftMessage: "x".repeat(401) })).toEqual({ ok: false, field: "giftMessage" });
  });
});
