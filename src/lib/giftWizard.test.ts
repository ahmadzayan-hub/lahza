import { describe, expect, it } from "vitest";
import { EVENT_PACKAGES, BULK_TIERS } from "@/lib/catalog";
import { INITIAL_WIZARD_ANSWERS, MOOD_OPTIONS, isComplete, recommend } from "@/lib/giftWizard";

describe("gift finder recommendations", () => {
  it("maps every mood to a real gift package and the customise flow", () => {
    for (const mood of MOOD_OPTIONS) {
      const rec = recommend({ ...INITIAL_WIZARD_ANSWERS, path: "personal", mood });
      expect(rec?.kind).toBe("personal");
      expect(rec?.ctaTo).toMatch(/^\/customize\?package=/);
    }
  });

  it("only recommends event packages and bulk tiers that exist in the catalog", () => {
    for (const pkg of EVENT_PACKAGES) {
      expect(recommend({ ...INITIAL_WIZARD_ANSWERS, path: "event", eventPackageId: pkg.id })?.ctaTo).toBe("/corporate#quote");
    }
    BULK_TIERS.forEach((_, i) => {
      expect(recommend({ ...INITIAL_WIZARD_ANSWERS, path: "bulk", bulkTierIndex: i })?.kind).toBe("bulk");
    });
    expect(recommend({ ...INITIAL_WIZARD_ANSWERS, path: "event", eventPackageId: "does-not-exist" })).toBeNull();
  });

  it("is incomplete until the path-specific answer is given", () => {
    expect(isComplete(INITIAL_WIZARD_ANSWERS)).toBe(false);
    expect(isComplete({ ...INITIAL_WIZARD_ANSWERS, path: "personal" })).toBe(false);
    expect(isComplete({ ...INITIAL_WIZARD_ANSWERS, path: "personal", mood: "simple" })).toBe(true);
  });
});
