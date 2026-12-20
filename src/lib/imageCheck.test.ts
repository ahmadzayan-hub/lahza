import { describe, expect, it } from "vitest";
import { checkFile, failedCheck, measure, pixelIssues, resolutionIssue, toLuma, verdictFor, MAX_FILE_BYTES } from "./imageCheck";

describe("checkFile", () => {
  it("accepts JPG and PNG within the size limit", () => {
    expect(checkFile({ type: "image/jpeg", size: 1000 })).toEqual([]);
    expect(checkFile({ type: "image/png", size: MAX_FILE_BYTES })).toEqual([]);
  });
  it("rejects other types and oversized files", () => {
    expect(checkFile({ type: "image/gif", size: 10 })).toContain("unsupportedType");
    expect(checkFile({ type: "application/pdf", size: 10 })).toContain("unsupportedType");
    expect(checkFile({ type: "image/jpeg", size: MAX_FILE_BYTES + 1 })).toContain("tooLarge");
  });
});

describe("resolutionIssue", () => {
  it("blocks tiny images, warns on modest ones, passes large ones", () => {
    expect(resolutionIssue(400, 400)).toBe("tooSmall");
    expect(resolutionIssue(800, 1000)).toBe("lowRes");
    expect(resolutionIssue(3000, 4000)).toBeNull();
  });
});

describe("measure + pixelIssues", () => {
  const W = 64;
  const H = 64;
  function lumaOf(fn: (x: number, y: number) => number) {
    const rgba = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const v = fn(x, y);
        const i = (y * W + x) * 4;
        rgba[i] = rgba[i + 1] = rgba[i + 2] = v;
        rgba[i + 3] = 255;
      }
    return measure(toLuma(rgba), W, H);
  }

  it("flags a solid image as blank", () => {
    expect(pixelIssues(lumaOf(() => 128))).toEqual(["blank"]);
  });
  it("passes a sharp, well-exposed pattern", () => {
    expect(pixelIssues(lumaOf((x, y) => ((x >> 2) + (y >> 2)) % 2 ? 200 : 60))).toEqual([]);
  });
  it("flags a smooth gradient as blurry", () => {
    expect(pixelIssues(lumaOf((x) => 60 + x * 2))).toContain("blurry");
  });
  it("flags dark and bright exposure", () => {
    expect(pixelIssues(lumaOf((x, y) => ((x + y) % 2 ? 50 : 10)))).toContain("tooDark");
    expect(pixelIssues(lumaOf((x, y) => ((x + y) % 2 ? 255 : 230)))).toContain("tooBright");
  });
});

describe("verdictFor / failedCheck", () => {
  it("blocking issues make the verdict bad, warnings make it warn", () => {
    expect(verdictFor([])).toBe("good");
    expect(verdictFor(["blurry", "lowRes"])).toBe("warn");
    expect(verdictFor(["lowRes", "tooSmall"])).toBe("bad");
    expect(failedCheck(["unreadable"]).verdict).toBe("bad");
  });
});
