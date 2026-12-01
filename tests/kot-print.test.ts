import { describe, expect, it } from "vitest";
import { baseline, kotJobs } from "@/lib/print/kot-diff";
import type { Order, OrderLine } from "@/lib/types";
import { DOTS, toMono } from "@/lib/print/escpos";

const l = (name: string, qty: number, extra: Partial<OrderLine> = {}): OrderLine => ({ itemId: name, name, qty, price: 100, station: "kitchen", ...extra });
type O = Pick<Order, "lines" | "cancelledLines" | "status" | "cancelReason">;
const names = (ls: { name: string; qty: number }[]) => ls.map((x) => `${x.qty} ${x.name}`);

describe("auto KOT: what to print", () => {
  it("a new order prints once, when it reaches the kitchen", () => {
    const o: O = { status: "new", lines: [l("Paneer Tikka", 2), l("Naan", 4)] };
    const a = kotJobs(o, "new", undefined);
    expect(a.add).toEqual([]); // waiting to be accepted
    const b = kotJobs({ ...o, status: "accepted" }, "accepted", a.next);
    expect(names(b.add)).toEqual(["2 Paneer Tikka", "4 Naan"]);
    expect(b.addKind).toBe("new");
    const c = kotJobs({ ...o, status: "preparing" }, "preparing", b.next);
    expect(c.add).toEqual([]); // never twice
  });
  it("an add-on prints only what was added", () => {
    const o: O = { status: "accepted", lines: [l("Naan", 2)] };
    const a = kotJobs(o, "accepted", undefined);
    const b = kotJobs({ ...o, lines: [l("Naan", 2), l("Naan", 1, { round: 1, addOn: true }), l("Lassi", 1, { round: 1, addOn: true })] }, "accepted", a.next);
    expect(names(b.add)).toEqual(["1 Naan", "1 Lassi"]);
    expect(b.addKind).toBe("addon");
  });
  it("a cancelled dish prints a cancel slip; the whole order too", () => {
    const o: O = { status: "accepted", lines: [l("Naan", 3), l("Dal", 1)] };
    const a = kotJobs(o, "accepted", undefined);
    const b = kotJobs({ ...o, lines: [l("Naan", 2), l("Dal", 1)], cancelledLines: [{ ...l("Naan", 1), cancelledAt: "", by: "Raj", reason: "Out of stock" }] }, "accepted", a.next);
    expect(names(b.cancel)).toEqual(["1 Naan"]);
    expect(b.reason).toBe("Out of stock");
    expect(b.add).toEqual([]);
    const c = kotJobs({ status: "cancelled", lines: [l("Naan", 2), l("Dal", 1)], cancelledLines: b.next.x ? [{ ...l("Naan", 1), cancelledAt: "", by: "Raj" }] : [], cancelReason: "Wrong order" }, "cancelled", b.next);
    expect(names(c.cancel)).toEqual(["2 Naan", "1 Dal"]);
    expect(kotJobs({ status: "cancelled", lines: [l("Naan", 2)] }, "cancelled", c.next).cancel).toEqual([]);
  });
  it("orders from before Auto KOT never print", () => {
    const o: O = { status: "preparing", lines: [l("Naan", 2)] };
    expect(kotJobs(o, "preparing", baseline(o)).add).toEqual([]);
  });
  it("a dish never sent to the kitchen and then cancelled prints nothing", () => {
    expect(kotJobs({ status: "cancelled", lines: [l("Naan", 1)] }, "cancelled", kotJobs({ status: "new", lines: [l("Naan", 1)] }, "new", undefined).next).cancel).toEqual([]);
  });
});

describe("printer bytes", () => {
  it("turns a picture into black and white rows", () => {
    const w = 16, h = 2;
    const data = new Uint8ClampedArray(w * h * 4).fill(255);
    data.set([0, 0, 0, 255], 0); // first dot black
    const m = toMono({ width: w, height: h, data } as unknown as ImageData);
    expect(m.bytesPerRow).toBe(2);
    expect(m.bits[0]).toBe(0x80);
    expect(m.bits[1]).toBe(0);
    expect(DOTS[58]).toBe(384);
  });
});
