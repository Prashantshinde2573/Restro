import { describe, expect, it } from "vitest";
import { getOrders, orderActions } from "@/lib/live";
import { kotJobs, baseline } from "@/lib/print/kot-diff";

const line = (name: string, qty = 1) => ({ itemId: name, name, qty, price: 100, station: "kitchen" as const });
const now = () => new Date().toISOString();

describe("staff add more to a counter / takeaway order", () => {
  it("adds into the same order as a new round; the kitchen prints only the new dishes", () => {
    const o = orderActions.add({ type: "takeaway", channel: "pos", lines: [line("Dosa", 2)], status: "accepted", createdAt: now(), staff: "Owner" });
    const printed = baseline(getOrders().find((x) => x.id === o.id)!);
    expect(orderActions.staffAddOn(o.id, [line("Tea", 3)])).toBe(true);
    const x = getOrders().find((y) => y.id === o.id)!;
    expect(x.lines.map((l) => [l.name, l.qty, l.addOn ?? false, l.round ?? 1])).toEqual([["Dosa", 2, false, 1], ["Tea", 3, true, 2]]);
    const jobs = kotJobs(x, x.status, printed);
    expect(jobs.add.map((l) => [l.name, l.qty])).toEqual([["Tea", 3]]);
    expect(jobs.addKind).toBe("addon");
    expect(getOrders().filter((y) => y.id === o.id)).toHaveLength(1); // one order, one bill
  });
  it("food already ready goes back to the kitchen with only the new dishes open", () => {
    const o = orderActions.add({ type: "takeaway", channel: "pos", lines: [line("Dosa")], status: "accepted", createdAt: now(), staff: "Owner" });
    orderActions.setStatus(o.id, "ready");
    expect(orderActions.staffAddOn(o.id, [line("Lassi")])).toBe(true);
    const x = getOrders().find((y) => y.id === o.id)!;
    expect(x.status).toBe("accepted");
    expect(x.lines.filter((l) => !l.done).map((l) => l.name)).toEqual(["Lassi"]);
  });
  it("refuses paid, cancelled, paying or bill-asked orders, and empty adds", () => {
    const mk = (extra: object) => orderActions.add({ type: "takeaway", channel: "pos", lines: [line("Dosa")], status: "accepted", createdAt: now(), staff: "Owner", ...extra });
    const a = mk({});
    expect(orderActions.staffAddOn(a.id, [])).toBe(false);
    orderActions.setStatus(a.id, "cancelled");
    expect(orderActions.staffAddOn(a.id, [line("Tea")])).toBe(false);
    expect(orderActions.staffAddOn(mk({ payPreference: "online" }).id, [line("Tea")])).toBe(false);
    expect(orderActions.staffAddOn("nope", [line("Tea")])).toBe(false);
  });
});
