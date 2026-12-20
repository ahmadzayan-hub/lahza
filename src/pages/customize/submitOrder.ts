import type { Lang } from "@/i18n/I18nContext";
import type { OrderPayload } from "@/lib/orderPayload";
import { computeTotals } from "./totals";
import type { OrderDraft } from "./types";

export function buildOrderPayload(draft: OrderDraft, ref: string, lang: Lang, mode: "now" | "link"): OrderPayload | null {
  const { pkg, subtotal, deliveryFee, total } = computeTotals(draft);
  const check = draft.assessment;
  if (!pkg || !check || !draft.imageProcessed) return null;
  return {
    ref,
    createdAt: new Date().toISOString(),
    lang,
    mode,
    packageId: pkg.id,
    packageName: pkg.name.en,
    subtotal,
    deliveryFee,
    total,
    recipientName: draft.recipientName,
    giftMessage: draft.message,
    deliverName: draft.deliverName,
    deliverPhone: draft.deliverPhone,
    emirate: draft.emirate,
    area: draft.area,
    date: draft.date,
    slot: draft.slot,
    leaveAtDoor: draft.leaveAtDoor,
    photoCheck: { verdict: check.verdict, width: check.width, height: check.height, issues: [...check.issues] },
    photo: draft.imageProcessed,
  };
}

/**
 * Sends the order and print photo to the back office. Resolves true only when the
 * order is safely recorded; any failure resolves false, and the customer is asked
 * to attach the photo on WhatsApp instead, so an order is never lost.
 */
export async function submitOrder(payload: OrderPayload | null): Promise<boolean> {
  if (!payload) return false;
  try {
    const res = await fetch("/api/order", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const out = (await res.json().catch(() => null)) as { ok?: boolean } | null;
    return res.ok && Boolean(out?.ok);
  } catch {
    return false;
  }
}
