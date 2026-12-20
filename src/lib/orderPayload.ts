/**
 * The order record the site sends to the back office (master sheet + photo store).
 * Shared by the browser (builds it) and the /api/order function (validates it),
 * so it must stay free of browser-only imports.
 */
export const MAX_PHOTO_CHARS = 3_500_000; // ~2.6 MB of JPEG as base64; under Vercel's 4.5 MB body limit

export interface OrderPayload {
  ref: string;
  createdAt: string; // ISO
  lang: "en" | "ar";
  mode: "now" | "link"; // pay on delivery / send payment link
  packageId: string;
  packageName: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  recipientName: string;
  giftMessage: string;
  deliverName: string;
  deliverPhone: string;
  emirate: string;
  area: string;
  date: string; // YYYY-MM-DD
  slot: "morning" | "afternoon" | "evening";
  leaveAtDoor: boolean;
  photoCheck: { verdict: "good" | "warn" | "bad"; width: number; height: number; issues: string[] };
  photo: string; // data:image/jpeg;base64,...
}

const REF_RE = /^LHZ-\d{4}-[A-Z0-9]{4,8}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PHONE_RE = /^[+\d][\d\s()-]{6,19}$/;
const PHOTO_RE = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/;

function str(v: unknown, max: number, required = true): string | null {
  if (typeof v !== "string") return required ? null : "";
  const s = v.trim();
  if (required && !s) return null;
  return s.length <= max ? s : null;
}
function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1_000_000 ? v : null;
}

/** Returns a clean payload, or the name of the first invalid field. */
export function validateOrderPayload(input: unknown): { ok: true; value: OrderPayload } | { ok: false; field: string } {
  if (!input || typeof input !== "object") return { ok: false, field: "body" };
  const o = input as Record<string, unknown>;
  const fail = (field: string) => ({ ok: false as const, field });

  const ref = str(o.ref, 24);
  if (!ref || !REF_RE.test(ref)) return fail("ref");
  const createdAt = str(o.createdAt, 40);
  if (!createdAt || Number.isNaN(Date.parse(createdAt))) return fail("createdAt");
  if (o.lang !== "en" && o.lang !== "ar") return fail("lang");
  if (o.mode !== "now" && o.mode !== "link") return fail("mode");
  const packageId = str(o.packageId, 60);
  if (!packageId) return fail("packageId");
  const packageName = str(o.packageName, 120);
  if (!packageName) return fail("packageName");
  const subtotal = num(o.subtotal), deliveryFee = num(o.deliveryFee), total = num(o.total);
  if (subtotal === null) return fail("subtotal");
  if (deliveryFee === null) return fail("deliveryFee");
  if (total === null) return fail("total");
  const recipientName = str(o.recipientName, 80, false);
  if (recipientName === null) return fail("recipientName");
  const giftMessage = str(o.giftMessage, 400, false);
  if (giftMessage === null) return fail("giftMessage");
  const deliverName = str(o.deliverName, 80);
  if (!deliverName) return fail("deliverName");
  const deliverPhone = str(o.deliverPhone, 20);
  if (!deliverPhone || !PHONE_RE.test(deliverPhone)) return fail("deliverPhone");
  const emirate = str(o.emirate, 40);
  if (!emirate) return fail("emirate");
  const area = str(o.area, 120, false);
  if (area === null) return fail("area");
  const date = str(o.date, 10);
  if (!date || !DATE_RE.test(date)) return fail("date");
  if (o.slot !== "morning" && o.slot !== "afternoon" && o.slot !== "evening") return fail("slot");
  if (typeof o.leaveAtDoor !== "boolean") return fail("leaveAtDoor");

  const pc = o.photoCheck as Record<string, unknown> | undefined;
  if (!pc || (pc.verdict !== "good" && pc.verdict !== "warn" && pc.verdict !== "bad")) return fail("photoCheck");
  if (pc.verdict === "bad") return fail("photoCheck"); // a failed photo is never accepted for print
  const width = num(pc.width), height = num(pc.height);
  if (width === null || height === null) return fail("photoCheck");
  const issues = Array.isArray(pc.issues) && pc.issues.every((i) => typeof i === "string" && i.length < 30) ? (pc.issues as string[]).slice(0, 10) : null;
  if (!issues) return fail("photoCheck");

  const photo = typeof o.photo === "string" ? o.photo : "";
  if (photo.length > MAX_PHOTO_CHARS || !PHOTO_RE.test(photo)) return fail("photo");

  return {
    ok: true,
    value: {
      ref, createdAt, lang: o.lang, mode: o.mode, packageId, packageName, subtotal, deliveryFee, total,
      recipientName, giftMessage, deliverName, deliverPhone, emirate, area, date, slot: o.slot, leaveAtDoor: o.leaveAtDoor,
      photoCheck: { verdict: pc.verdict, width, height, issues }, photo,
    },
  };
}
