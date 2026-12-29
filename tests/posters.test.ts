import { describe, expect, it } from "vitest";
import { FESTIVALS, addDays, assignDesigns, canOffer, cleanOffer, clearsOn, inAudience, phaseOf, planRunning, postersOn, todayIN } from "@/lib/posters";

const rs = (city: string, n: number, p = city) => Array.from({ length: n }, (_, i) => ({ rid: `${p}-${i + 1}`, city }));
const count = (rows: { designNo: number }[]) => rows.reduce<Record<number, number>>((m, r) => ((m[r.designNo] = (m[r.designNo] ?? 0) + 1), m), {});

describe("festival posters: sharing out designs", () => {
  it("5 restaurants in one city with 5 designs all get different ones", () => {
    const out = assignDesigns([1, 2, 3, 4, 5], rs("Pune", 5), []);
    expect(out).toHaveLength(5);
    expect(new Set(out.map((x) => x.designNo)).size).toBe(5);
  });
  it("more restaurants than designs: spread evenly", () => {
    const c = count(assignDesigns([1, 2], rs("Pune", 5), []));
    expect(Math.abs((c[1] ?? 0) - (c[2] ?? 0))).toBeLessThanOrEqual(1);
  });
  it("each city on its own: two cities, two designs, one restaurant each can share a design", () => {
    const out = assignDesigns([1, 2], [...rs("Pune", 2), ...rs("Nashik", 2)], []);
    const pune = out.filter((x) => x.rid.startsWith("Pune")).map((x) => x.designNo);
    const nashik = out.filter((x) => x.rid.startsWith("Nashik")).map((x) => x.designNo);
    expect(new Set(pune).size).toBe(2);
    expect(new Set(nashik).size).toBe(2);
  });
  it("city names match whatever the case or spaces", () => {
    const out = assignDesigns([1, 2], [{ rid: "a", city: "Pune" }, { rid: "b", city: " pune " }], []);
    expect(new Set(out.map((x) => x.designNo)).size).toBe(2);
  });
  it("an assignment stays; a restaurant added later gets the least-used design in its city", () => {
    const first = assignDesigns([1, 2, 3], rs("Pune", 2), []);
    const used = new Set(first.map((x) => x.designNo));
    const later = assignDesigns([1, 2, 3], rs("Pune", 3), first);
    expect(later).toHaveLength(1); // only the new one
    expect(later[0].rid).toBe("Pune-3");
    expect(used.has(later[0].designNo)).toBe(false);
  });
  it("a removed design: its restaurants move to one that is left", () => {
    const first = [{ rid: "Pune-1", designNo: 1 }, { rid: "Pune-2", designNo: 2 }];
    const out = assignDesigns([1], rs("Pune", 2), first);
    expect(out).toEqual([{ rid: "Pune-2", designNo: 1 }]);
  });
  it("no designs: nothing", () => {
    expect(assignDesigns([], rs("Pune", 3), [])).toEqual([]);
  });
  it("the same input gives the same answer (stable)", () => {
    expect(assignDesigns([1, 2, 3], rs("Pune", 4), [])).toEqual(assignDesigns([3, 2, 1], rs("Pune", 4), []));
  });
});

describe("festival posters: dates", () => {
  const o = { show_from: "2026-10-24", last_day: "2026-10-29" };
  it("images go 8 days after the last day", () => {
    expect(clearsOn("2026-10-29")).toBe("2026-11-06");
    expect(addDays("2026-12-28", 8)).toBe("2027-01-05");
  });
  it("phases", () => {
    expect(phaseOf(o, "2026-10-20")).toBe("soon");
    expect(phaseOf(o, "2026-10-24")).toBe("live");
    expect(phaseOf(o, "2026-10-29")).toBe("live");
    expect(phaseOf(o, "2026-10-30")).toBe("ending");
    expect(phaseOf(o, "2026-11-05")).toBe("ending");
    expect(phaseOf(o, "2026-11-06")).toBe("expired");
    expect(phaseOf({ ...o, cleared_at: "2026-10-30T00:00:00Z" }, "2026-10-25")).toBe("expired");
  });
  it("today is India's date", () => {
    // 20:00 UTC on 30 Nov is 1:30 am on 1 Dec in India
    expect(todayIN(Date.parse("2026-11-30T20:00:00Z"))).toBe("2026-12-01");
  });
  it("the festival list has real dates and unique keys", () => {
    expect(new Set(FESTIVALS.map((f) => f.key)).size).toBe(FESTIVALS.length);
    for (const f of FESTIVALS) expect(Number.isNaN(Date.parse(f.date))).toBe(false);
  });
});

describe("festival posters: who gets them", () => {
  it("Growth and up by plan; the super admin can switch Starter on, or anyone off", () => {
    expect(postersOn("starter", "auto")).toBe(false);
    expect(postersOn("starter", undefined)).toBe(false);
    expect(postersOn("starter", "on")).toBe(true);
    expect(postersOn("growth", "auto")).toBe(true);
    expect(postersOn("pro", undefined)).toBe(true);
    expect(postersOn("chain", "off")).toBe(false);
  });
  it("offers only on Growth and up, even when Starter is switched on", () => {
    expect(canOffer("starter")).toBe(false);
    expect(canOffer("growth")).toBe(true);
    expect(canOffer("chain")).toBe(true);
  });
  it("plan must be running", () => {
    const now = Date.parse("2026-11-30T10:00:00Z");
    expect(planRunning({ status: "active", renews_at: "2026-12-30T00:00:00Z" }, now)).toBe(true);
    expect(planRunning({ status: "active", renews_at: "2026-11-01T00:00:00Z", grace_until: "2026-12-05T00:00:00Z" }, now)).toBe(true);
    expect(planRunning({ status: "active", renews_at: "2026-11-01T00:00:00Z" }, now)).toBe(false);
    expect(planRunning({ status: "suspended", renews_at: "2026-12-30T00:00:00Z" }, now)).toBe(false);
  });
  it("audience: everyone, one city, picked", () => {
    const r = { id: "r1", city: "Pune" };
    expect(inAudience({ audience: "all", city: "", rids: [] }, r)).toBe(true);
    expect(inAudience({ audience: "city", city: " PUNE", rids: [] }, r)).toBe(true);
    expect(inAudience({ audience: "city", city: "Nashik", rids: [] }, r)).toBe(false);
    expect(inAudience({ audience: "city", city: "", rids: [] }, { id: "r2", city: "" })).toBe(false);
    expect(inAudience({ audience: "pick", city: "", rids: ["r1"] }, r)).toBe(true);
    expect(inAudience({ audience: "pick", city: "", rids: ["r9"] }, r)).toBe(false);
  });
  it("offer text: one line, at most 60 characters", () => {
    expect(cleanOffer({ text: "  10% off \n on every thali " })).toEqual({ text: "10% off on every thali" });
    expect(cleanOffer({ text: "x".repeat(90) })!.text).toHaveLength(60);
    expect(cleanOffer({ text: "   " })).toBeNull();
    expect(cleanOffer(null)).toBeNull();
    expect(cleanOffer({ text: "Free dessert", couponId: "c1" })).toEqual({ text: "Free dessert", couponId: "c1" });
  });
});

import { getsOccasion } from "@/lib/posters";
describe("getsOccasion", () => {
  const now = Date.parse("2026-12-29T10:00:00Z");
  const run = { status: "active", renews_at: "2027-01-27T00:00:00Z", grace_until: null };
  const starter = { id: "s1", city: "Latur", plan: "starter", ...run };
  const growth = { id: "g1", city: "Latur", plan: "growth", ...run };
  const pick = { audience: "pick", city: "", rids: ["s1", "g1"] };
  const all = { audience: "all", city: "", rids: [] };
  it("a hand-picked Starter gets the poster", () => expect(getsOccasion(pick, starter, undefined, now)).toBe(true));
  it("not picked: Starter still doesn't", () => expect(getsOccasion({ ...pick, rids: ["g1"] }, starter, undefined, now)).toBe(false));
  it("Starter doesn't get 'all' occasions", () => expect(getsOccasion(all, starter, undefined, now)).toBe(false));
  it("Growth gets 'all'", () => expect(getsOccasion(all, growth, undefined, now)).toBe(true));
  it("switched off stays off, even when picked", () => expect(getsOccasion(pick, starter, "off", now)).toBe(false));
  it("plan not running: no poster, even when picked", () => expect(getsOccasion(pick, { ...starter, renews_at: "2026-12-20T00:00:00Z" }, "on", now)).toBe(false));
});
