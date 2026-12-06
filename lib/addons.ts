// Add-ons: a feature of a higher plan bought on its own (e.g. Khata on Starter).
// The super admin sets a monthly price per feature; a restaurant's add-ons are in restaurants.addons.
// Plain functions (used by the app, the plan sheet, the payment server and tests).
import { FEATURES, PLAN_NAME, planAtLeast, type Feature, type PlanId } from "./access";
import { cyclePrice, type Cycle } from "./plans";

export type AddonPrices = Partial<Record<Feature, number>>;

/** Features that can be sold as an add-on: everything that isn't in Starter (WhatsApp API has its own switch). */
export const ADDON_FEATURES = (Object.keys(FEATURES) as Feature[]).filter((f) => FEATURES[f].plan !== "starter" && f !== "waApi");

export const isAddonFeature = (f: string): f is Feature => (ADDON_FEATURES as string[]).includes(f);

/** A clean price list: only add-on features, whole rupees from ₹1 to ₹1 lakh. */
export function cleanPrices(raw: unknown): AddonPrices {
  const out: AddonPrices = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = Math.round(Number(v));
    if (isAddonFeature(k) && Number.isFinite(n) && n >= 1 && n <= 100000) out[k] = n;
  }
  return out;
}

/** Add-ons the plan doesn't already include (the ones that still mean something and cost money). */
export const addonsBeyond = (plan: PlanId, addons: readonly string[]) =>
  [...new Set(addons)].filter((f): f is Feature => isAddonFeature(f) && !planAtLeast(plan, FEATURES[f].plan));

/** Add-ons the owner can buy on this plan (priced by the super admin, not in the plan). */
export const buyable = (plan: PlanId, prices: AddonPrices) => ADDON_FEATURES.filter((f) => (prices[f] ?? 0) > 0 && !planAtLeast(plan, FEATURES[f].plan));

/** What the add-ons cost for a plan cycle: the same deal as the plan (6 months = 5, a year = 10). */
export function addonsCycleTotal(prices: AddonPrices, list: readonly Feature[], cycle: Cycle): number {
  return list.reduce((s, f) => s + (cyclePrice({ monthly: prices[f] ?? 0, yearly: (prices[f] ?? 0) * 10 }, cycle) ?? 0), 0);
}

/** Months left in a running plan, for an add-on bought in the middle (part of a month counts as a month). */
export function monthsLeft(renewsAt: string | number, now = Date.now()): number {
  const end = new Date(renewsAt).getTime();
  if (!(end > now)) return 0;
  return Math.min(12, Math.max(1, Math.ceil((end - now) / (30 * 86_400_000))));
}

export const addonLabel = (f: Feature) => FEATURES[f].label;
export const addonFrom = (f: Feature) => PLAN_NAME[FEATURES[f].plan];
