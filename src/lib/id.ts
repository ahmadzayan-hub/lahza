/** Human-friendly order / quotation references. */
export function makeRef(prefix: "LHZ" | "QT"): string {
  // 5 random base-36 characters (about 60 million per year), so refs stay unique
  // in the order sheet, which uses the ref to ignore duplicate submissions.
  const n = Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("");
  const y = new Date().getFullYear();
  return `${prefix}-${y}-${n}`;
}
