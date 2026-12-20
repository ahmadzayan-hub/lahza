import { inject, track as vercelTrack } from "@vercel/analytics";

/**
 * Funnel analytics (Vercel Web Analytics). Cookie-free and anonymous.
 *
 * Privacy rule: events carry only coarse, non-identifying values
 * (step names, verdicts, package ids, emirate ids). Never pass names,
 * phone numbers, gift messages, addresses or photos into track().
 *
 * Data shows in the Vercel dashboard only after Web Analytics is enabled
 * for the project. Until then the calls are harmless no-ops.
 */
export type FunnelEvent =
  | "customize_step" // { step }
  | "photo_checked" // { verdict, issues }
  | "order_submitted" // { mode, package, emirate }
  | "order_synced" // { ok }: order + photo recorded in the back office
  | "giftfinder_start"
  | "giftfinder_result"; // { package }

type Props = Record<string, string | number | boolean | null>;

export function initAnalytics(): void {
  inject({ mode: import.meta.env.PROD ? "production" : "development" });
}

export function track(event: FunnelEvent, props?: Props): void {
  try {
    vercelTrack(event, props);
  } catch {
    // analytics must never break ordering
  }
}
