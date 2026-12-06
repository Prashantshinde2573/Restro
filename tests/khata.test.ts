import { describe, expect, it } from "vitest";
import { balances, balanceOf, billsOn, khataBillFor, khataMessage, waNumber } from "@/lib/khata-math";
import { dailyReport } from "@/lib/report-calc";
import { dayAccount } from "@/lib/expenses-math";
import { byMethod } from "@/lib/stats";
import type { KhataEntry, Order } from "@/lib/types";

const at = (d: string, h = 12) => new Date(`${d}T${String(h).padStart(2, "0")}:00:00+05:30`).toISOString();
const order = (id: string, day: string, payments: Order["payments"], status: Order["status"] = "paid", total = 500): Order =>
  ({ id, number: Number(id.replace(/\D/g, "")) || 1, type: "dine-in", channel: "pos", status, createdAt: at(day), outletId: "o1", lines: [{ itemId: "m1", name: "Thali", qty: 1, price: total }], payments, payment: payments?.[0]?.method }) as Order;
const line = (id: string, accountId: string, kind: KhataEntry["kind"], amount: number, date: string, extra: Partial<KhataEntry> = {}): KhataEntry =>
  ({ id, accountId, kind, amount, date, at: at(date), by: "Owner", outletId: "o1", ...extra });

describe("khata", () => {
  it("due = bills − payments, per guest", () => {
    const e = [line("b1", "k1", "bill", 240, "2026-12-01"), line("b2", "k1", "bill", 160, "2026-12-02"), line("p1", "k1", "payment", 300, "2026-12-03"), line("b3", "k2", "bill", 90, "2026-12-03")];
    const b = balances(e);
    expect(b.get("k1")).toMatchObject({ billed: 400, paid: 300, due: 100, bills: 2 });
    expect(b.get("k2")?.due).toBe(90);
    expect(balanceOf(e, "k9").due).toBe(0);
    // more paid than billed = advance
    expect(balanceOf([...e, line("p2", "k1", "payment", 150, "2026-12-04")], "k1").due).toBe(-50);
  });
  it("a bill's khata line follows its order", () => {
    const paidOnKhata = order("o7", "2026-12-06", [{ method: "khata", amount: 500, khataId: "k1", khataName: "Rahul" }]);
    expect(khataBillFor(paidOnKhata)).toMatchObject({ id: "b-o7", accountId: "k1", kind: "bill", amount: 500, date: "2026-12-06", orderNo: 7 });
    // part cash, part khata: only the khata part
    expect(khataBillFor(order("o8", "2026-12-06", [{ method: "cash", amount: 200 }, { method: "khata", amount: 300, khataId: "k1" }]))?.amount).toBe(300);
    // changed to cash, or marked unpaid: no line
    expect(khataBillFor(order("o7", "2026-12-06", [{ method: "cash", amount: 500 }]))).toBeNull();
    expect(khataBillFor({ ...paidOnKhata, status: "served", payments: undefined })).toBeNull();
    // a khata part with no guest is ignored (never a line nobody owns)
    expect(khataBillFor(order("o9", "2026-12-06", [{ method: "khata", amount: 500 }]))).toBeNull();
  });
  it("today's bills for the WhatsApp", () => {
    const e = [line("b1", "k1", "bill", 240, "2026-12-06"), line("b2", "k1", "bill", 60, "2026-12-06"), line("b3", "k1", "bill", 99, "2026-12-05"), line("p1", "k1", "payment", 100, "2026-12-06")];
    expect(billsOn(e, "k1", "2026-12-06")).toEqual({ count: 2, amount: 300 });
    const t = (s: string, ...a: (string | number)[]) => s.replace(/\{(\d)\}/g, (_, i) => String(a[Number(i)]));
    const msg = khataMessage(t, { name: "Rahul Patil", restaurant: "Annapurna Cafe", today: { count: 2, amount: 300 }, due: 1860, rs: (n) => `₹${n}` });
    expect(msg).toContain("Hello Rahul,");
    expect(msg).toContain("₹300");
    expect(msg).toContain("Total due: ₹1860.");
    expect(msg).toContain("— Annapurna Cafe");
  });
  it("WhatsApp numbers", () => {
    expect(waNumber("98765 43210")).toBe("919876543210");
    expect(waNumber("+91 98765-43210")).toBe("919876543210");
    expect(waNumber("12345")).toBeNull();
    expect(waNumber("0123456789")).toBeNull();
  });
  it("khata sales count as sales but not as money in the drawer; khata cash paid in does", () => {
    const orders = [order("o1", "2026-12-06", [{ method: "cash", amount: 500 }]), order("o2", "2026-12-06", [{ method: "khata", amount: 500, khataId: "k1" }])];
    const m = byMethod(orders);
    expect(m.cash).toBe(500);
    expect(m.khata).toBe(500);
    const acc = dayAccount(orders, [], "o1", "2026-12-06", 1000, 200);
    expect(acc.sales).toBe(1000);
    expect(acc.cashIn).toBe(500);
    expect(acc.drawer).toBe(1000 + 500 + 200);
    const r = dailyReport({ orders, expenses: [], menu: [], categories: [], outletId: "o1", outletName: "", gst: 0, day: "2026-12-06", opening: 1000, khata: [line("p1", "k1", "payment", 200, "2026-12-06", { mode: "cash" }), line("p2", "k1", "payment", 50, "2026-12-06", { mode: "upi" }), line("p3", "k1", "payment", 70, "2026-12-05", { mode: "cash" })] });
    expect(r.khataGiven).toBe(500);
    expect(r.khataIn).toEqual({ cash: 200, upi: 50, card: 0, total: 250 });
    expect(r.cash).toBe(500);
    expect(r.online).toBe(0);
    expect(r.drawer).toBe(1700);
  });
});
