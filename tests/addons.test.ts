import { describe, expect, it } from "vitest";
import { ADDON_FEATURES, addonsBeyond, addonsCycleTotal, buyable, cleanPrices, monthsLeft } from "@/lib/addons";
import { featureState } from "@/lib/access";

describe("add-ons", () => {
  it("only higher-plan features can be add-ons, and Khata is one", () => {
    expect(ADDON_FEATURES).toContain("khata");
    expect(ADDON_FEATURES).toContain("stock");
    expect(ADDON_FEATURES).not.toContain("pos");
    expect(ADDON_FEATURES).not.toContain("waApi");
  });
  it("an add-on unlocks its feature on a lower plan, nothing else", () => {
    expect(featureState("khata", "starter", "cafe")).toBe("plan");
    expect(featureState("khata", "starter", "cafe", ["khata"])).toBe("ok");
    expect(featureState("stock", "starter", "cafe", ["khata"])).toBe("plan");
    expect(featureState("khata", "growth", "cafe")).toBe("ok");
    // the business type still rules
    expect(featureState("splitByGuest", "starter", "cafe", ["splitByGuest"])).toBe("type");
  });
  it("cleans the price list", () => {
    expect(cleanPrices({ khata: "199", stock: 0, pos: 50, nope: 10, insights: 99.6 })).toEqual({ khata: 199, insights: 100 });
    expect(cleanPrices(null)).toEqual({});
  });
  it("keeps only add-ons the plan doesn't already have", () => {
    expect(addonsBeyond("starter", ["khata", "khata", "pos", "voice"])).toEqual(["khata", "voice"]);
    expect(addonsBeyond("growth", ["khata", "voice"])).toEqual(["voice"]);
    expect(addonsBeyond("pro", ["khata", "voice"])).toEqual([]);
  });
  it("offers only priced features above the plan", () => {
    const prices = { khata: 199, voice: 299 };
    expect(buyable("starter", prices)).toEqual(expect.arrayContaining(["khata", "voice"]));
    expect(buyable("growth", prices)).toEqual(["voice"]);
  });
  it("charges add-ons like the plan: 6 months = 5, a year = 10", () => {
    const prices = { khata: 199, voice: 300 };
    expect(addonsCycleTotal(prices, ["khata"], "monthly")).toBe(199);
    expect(addonsCycleTotal(prices, ["khata"], "half")).toBe(995);
    expect(addonsCycleTotal(prices, ["khata", "voice"], "yearly")).toBe(4990);
    expect(addonsCycleTotal(prices, [], "yearly")).toBe(0);
  });
  it("months left in a running plan (part of a month counts)", () => {
    const now = Date.UTC(2026, 11, 7);
    expect(monthsLeft(now + 1 * 86_400_000, now)).toBe(1);
    expect(monthsLeft(now + 30 * 86_400_000, now)).toBe(1);
    expect(monthsLeft(now + 31 * 86_400_000, now)).toBe(2);
    expect(monthsLeft(now + 400 * 86_400_000, now)).toBe(12);
    expect(monthsLeft(now - 1000, now)).toBe(0);
  });
});
