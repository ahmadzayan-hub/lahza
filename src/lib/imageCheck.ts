/**
 * Pre-order photo checks that run entirely in the browser, so no photo leaves
 * the device before checkout.
 *
 * What this can judge: whether the file is a usable photo for printing
 * (type, size, resolution, blank/solid images, blur, exposure).
 * What it cannot judge: content (nudity, violence, logos, people's consent).
 * That needs a server-side model (see moderateImage in ai.ts) or a human.
 * During the pilot every photo is reviewed by a person before printing, and
 * the result of these checks travels with the order so the reviewer sees it.
 *
 * Thresholds are heuristics calibrated on sample photos, so blur and exposure
 * only ever warn; they never block an order on their own.
 */

export const MAX_FILE_BYTES = 15 * 1024 * 1024; // matches the "up to 15 MB" copy
export const ACCEPTED_TYPES = ["image/jpeg", "image/png"] as const;

/** Every issue the check can raise. Each has EN/AR copy under customize.upload.issues. */
export type IssueCode =
  | "unsupportedType" // block
  | "tooLarge" // block
  | "unreadable" // block
  | "tooSmall" // block
  | "blank" // block: solid colour / almost no detail
  | "lowRes" // warn
  | "blurry" // warn
  | "tooDark" // warn
  | "tooBright"; // warn

export const BLOCKING: ReadonlySet<IssueCode> = new Set<IssueCode>([
  "unsupportedType",
  "tooLarge",
  "unreadable",
  "tooSmall",
  "blank",
]);

export type Verdict = "good" | "warn" | "bad";

export interface PhotoCheck {
  verdict: Verdict;
  issues: IssueCode[];
  width: number;
  height: number;
  /** Raw measurements, kept for the order note and for tuning thresholds. */
  metrics: { sharpness: number; meanLuma: number; contrast: number };
}

/** File-level checks that need no decoding. */
export function checkFile(file: { type: string; size: number }): IssueCode[] {
  const issues: IssueCode[] = [];
  if (!(ACCEPTED_TYPES as readonly string[]).includes(file.type)) issues.push("unsupportedType");
  if (file.size > MAX_FILE_BYTES) issues.push("tooLarge");
  return issues;
}

/** Resolution rule (same thresholds the studio used before). */
export function resolutionIssue(width: number, height: number): IssueCode | null {
  const mp = (width * height) / 1_000_000;
  const minSide = Math.min(width, height);
  if (minSide < 500 || mp < 0.4) return "tooSmall";
  if (minSide < 900 || mp < 1.2) return "lowRes";
  return null;
}

/** Rec. 601 luma of RGBA pixel data, one value per pixel (0-255). */
export function toLuma(rgba: Uint8ClampedArray): Float32Array {
  const n = rgba.length / 4;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    out[i] = 0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2];
  }
  return out;
}

/**
 * Pixel metrics on a downscaled greyscale image:
 * - sharpness: variance of the 4-neighbour Laplacian (low = blurry or flat)
 * - meanLuma: average brightness
 * - contrast: standard deviation of brightness (near 0 = blank)
 */
export function measure(luma: Float32Array, w: number, h: number) {
  let sum = 0;
  for (let i = 0; i < luma.length; i++) sum += luma[i];
  const meanLuma = sum / luma.length;

  let sq = 0;
  for (let i = 0; i < luma.length; i++) sq += (luma[i] - meanLuma) ** 2;
  const contrast = Math.sqrt(sq / luma.length);

  let lapSum = 0;
  let lapSq = 0;
  let count = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = luma[i - 1] + luma[i + 1] + luma[i - w] + luma[i + w] - 4 * luma[i];
      lapSum += lap;
      lapSq += lap * lap;
      count++;
    }
  }
  const lapMean = count ? lapSum / count : 0;
  const sharpness = count ? lapSq / count - lapMean * lapMean : 0;

  return {
    sharpness: Math.round(sharpness * 10) / 10,
    meanLuma: Math.round(meanLuma * 10) / 10,
    contrast: Math.round(contrast * 10) / 10,
  };
}

// Calibrated on a 256px-wide downscale (see analysePixels).
const BLANK_CONTRAST = 6;
// Calibrated on the gallery photos plus blurred/darkened/brightened variants.
// Edge energy alone punishes clean low-contrast shots (white backgrounds), so a photo
// counts as blurry only when edge energy is low in absolute terms AND relative to its contrast.
const BLUR_SHARPNESS = 40;
const BLUR_RATIO = 0.06; // sharpness / contrast^2
const DARK_LUMA = 75;
const BRIGHT_LUMA = 240;

/** Pixel-level issues from measured metrics. */
export function pixelIssues(m: { sharpness: number; meanLuma: number; contrast: number }): IssueCode[] {
  if (m.contrast < BLANK_CONTRAST) return ["blank"]; // nothing else is meaningful on a blank image
  const issues: IssueCode[] = [];
  const ratio = m.sharpness / (m.contrast * m.contrast);
  if (m.sharpness < BLUR_SHARPNESS && ratio < BLUR_RATIO) issues.push("blurry");
  if (m.meanLuma < DARK_LUMA) issues.push("tooDark");
  else if (m.meanLuma > BRIGHT_LUMA) issues.push("tooBright");
  return issues;
}

export function verdictFor(issues: IssueCode[]): Verdict {
  if (issues.some((i) => BLOCKING.has(i))) return "bad";
  return issues.length ? "warn" : "good";
}

/** Downscale to ANALYSIS_WIDTH and read pixels (browser only). */
const ANALYSIS_WIDTH = 256;
function analysePixels(img: HTMLImageElement) {
  const w = ANALYSIS_WIDTH;
  const h = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * w));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  return measure(toLuma(data), w, h);
}

/** Full check for a decoded image. */
export function checkImage(img: HTMLImageElement): PhotoCheck {
  const width = img.naturalWidth;
  const height = img.naturalHeight;
  const issues: IssueCode[] = [];
  const res = resolutionIssue(width, height);
  if (res) issues.push(res);
  const metrics = analysePixels(img) ?? { sharpness: 0, meanLuma: 0, contrast: 0 };
  if (metrics.contrast || metrics.sharpness || metrics.meanLuma) issues.push(...pixelIssues(metrics));
  return { verdict: verdictFor(issues), issues, width, height, metrics };
}

/** Result for a file that was rejected before or while decoding. */
export function failedCheck(issues: IssueCode[]): PhotoCheck {
  return { verdict: "bad", issues, width: 0, height: 0, metrics: { sharpness: 0, meanLuma: 0, contrast: 0 } };
}
