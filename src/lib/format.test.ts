import { describe, expect, it } from "vitest";
import { formatAed, formatDate, formatNumber, vatBreakdown } from "./format";

describe("vatBreakdown", () => {
  it("splits a 5% VAT-inclusive total into net and VAT", () => {
    expect(vatBreakdown(105)).toEqual({ net: 100, vat: 5, total: 105 });
  });

  it("rounds to fils and keeps net + VAT equal to the total", () => {
    const { net, vat, total } = vatBreakdown(119);
    expect(net).toBe(113.33);
    expect(vat).toBe(5.67);
    expect(Math.round((net + vat) * 100) / 100).toBe(total);
  });

  it("returns zeros for a zero total", () => {
    expect(vatBreakdown(0)).toEqual({ net: 0, vat: 0, total: 0 });
  });
});

describe("Arabic number and date formatting", () => {
  it("uses Western digits in Arabic, matching the copy", () => {
    expect(formatAed(149, "ar")).toMatch(/149/);
    expect(formatNumber(12000, "ar")).toMatch(/12[,٬]000/);
    expect(formatAed(149, "ar")).not.toMatch(/[\u0660-\u0669]/);
  });

  it("formats a date-input value as that same calendar day", () => {
    expect(formatDate("2027-01-10", "en")).toMatch(/10/);
    expect(formatDate("2027-01-10", "en")).toMatch(/2027/);
    expect(formatDate("2027-01-10", "ar")).not.toMatch(/[\u0660-\u0669]/);
  });
});
