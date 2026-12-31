import { describe, expect, it } from "vitest";
import { dailyReport, istDayRange, istMonthRange, istParts, monthlyReport } from "@/lib/report-calc";
import { dayAccount, monthPL } from "@/lib/expenses-math";
import { byMethod, totals } from "@/lib/stats";
import { setGstRate } from "@/lib/format";
import { dailyPdf, monthlyPdf } from "@/lib/report-pdf";
import type { Category, Expense, MenuItem, Order } from "@/lib/types";

setGstRate(0.05);
const ist = (s: string) => new Date(`${s}+05:30`).toISOString();
const line = (itemId: string, name: string, qty: number, price: number) => ({ itemId, name, qty, price, station: "kitchen" as const });
const o = (id: string, when: string, extra: Partial<Order>): Order =>
  ({ id, number: 1, type: "dine-in", channel: "pos", status: "paid", createdAt: ist(when), outletId: "o1", lines: [line("m1", "पनीर टिक्का", 2, 200)], ...extra }) as unknown as Order;
const orders: Order[] = [
  o("a", "2026-12-05T13:00:00", { payments: [{ method: "cash", amount: 420 }] }),
  o("b", "2026-12-05T20:00:00", { payments: [{ method: "upi", amount: 630 }], lines: [line("m2", "Naan", 6, 100)], channel: "qr" }),
  o("c", "2026-12-05T21:00:00", { payment: "card" } as Partial<Order>), // no payments: the bill
  o("d", "2026-12-05T22:00:00", { status: "cancelled" } as Partial<Order>),
  o("e", "2026-12-04T23:59:00", { payments: [{ method: "cash", amount: 999 }] }), // the day before
  o("f", "2026-12-06T00:00:00", { payments: [{ method: "cash", amount: 777 }] }), // the next day
];
const ex = (id: string, kind: "daily" | "monthly", amount: number, when: string, mode: Expense["mode"] = "cash"): Expense => ({
  id, kind, amount, mode, category: kind === "daily" ? "Gas" : "Rent", outletId: "o1", by: "Owner", createdAt: "",
  ...(kind === "daily" ? { date: when, month: when.slice(0, 7) } : { month: when }),
});
const expenses = [ex("1", "daily", 150, "2026-12-05"), ex("2", "daily", 50, "2026-12-05", "upi"), ex("3", "monthly", 15000, "2026-12"), ex("4", "daily", 99, "2026-11-30")];
const menu = [{ id: "m1", categoryId: "c1" }, { id: "m2", categoryId: "c2" }] as MenuItem[];
const cats = [{ id: "c1", name: "Starters" }, { id: "c2", name: "Breads" }] as Category[];

describe("India-time days", () => {
  it("a day runs midnight to midnight in India", () => {
    const [a, b] = istDayRange("2026-12-05");
    expect(new Date(a).toISOString()).toBe("2026-12-04T18:30:00.000Z");
    expect(b - a).toBe(86_400_000);
    const [m1, m2] = istMonthRange("2026-12");
    expect(new Date(m2).toISOString()).toBe("2026-12-31T18:30:00.000Z");
    expect(m1).toBe(a - 4 * 86_400_000);
    expect(istParts(Date.parse("2026-12-05T18:30:00Z"))).toMatchObject({ day: "2026-12-06", hm: "00:00", date: 6 });
  });
});

describe("daily report", () => {
  const r = dailyReport({ orders, expenses, menu, categories: cats, outletId: "o1", outletName: "Baner", gst: 0.05, day: "2026-12-05" });
  it("money, cash and online add up", () => {
    expect(r.bills).toBe(3);
    expect(r.cancelled).toBe(1);
    expect(r.sales).toBe(420 + 630 + 420);
    expect(r.methods).toEqual({ cash: 420, upi: 630, card: 420, khata: 0 });
    expect(r.cash + r.online).toBe(r.sales);
    expect(r.spent).toBe(200);
    expect(r.spentCash).toBe(150);
    expect(r.left).toBe(1270);
    expect(r.cashLeft).toBe(270);
  });
  it("agrees with the app's own numbers (Reports and the Expenses day's account)", () => {
    const day = orders.filter((x) => x.createdAt >= ist("2026-12-05T00:00:00") && x.createdAt < ist("2026-12-06T00:00:00"));
    const t = totals(day);
    expect(r.sales).toBe(t.sales);
    expect(r.gst).toBeCloseTo(t.gst, 0);
    expect(r.methods).toEqual(byMethod(day));
    const a = dayAccount(orders, expenses, "o1", "2026-12-05");
    expect([a.sales, a.spent, a.left, a.cashIn, a.cashLeft]).toEqual([r.sales, r.spent, r.left, r.cash, r.cashLeft]);
  });
  it("dishes and categories", () => {
    expect(r.topDishes[0]).toEqual({ name: "Naan", qty: 6, sales: 600 });
    expect(r.categories).toEqual([{ name: "Starters", sales: 800 }, { name: "Breads", sales: 600 }]);
    expect(r.channels[0]).toEqual({ name: "Counter & captains", bills: 2 });
  });
});

describe("monthly report", () => {
  it("is the same profit as the screen", () => {
    const m = monthlyReport({ orders, expenses, outletId: "o1", outletName: "Baner", gst: 0.05, month: "2026-12" });
    const p = monthPL(orders, expenses, "o1", "2026-12");
    expect([m.sales, m.netSales, m.daily, m.monthly, m.profit, m.margin]).toEqual([p.sales, p.netSales, p.daily, p.monthly, p.profit, p.margin]);
    expect(m.cash + m.online).toBe(m.sales);
    expect(m.list.map((x) => x.amount)).toEqual([15000, 150, 50]);
  });
});

describe("PDF", () => {
  it("makes both PDFs, Marathi names included", async () => {
    const d = await dailyPdf("अन्नपूर्णा कॅफे", [dailyReport({ orders, expenses, menu, categories: cats, outletId: "o1", outletName: "बाणेर", gst: 0.05, day: "2026-12-05" })]);
    const m = await monthlyPdf("Annapurna", [monthlyReport({ orders, expenses, outletId: "o1", outletName: "Baner", gst: 0.05, month: "2026-12" })]);
    expect(new TextDecoder().decode(d.slice(0, 5))).toBe("%PDF-");
    expect(m.length).toBeGreaterThan(1000);
  });
});

import { dailyReportEmail, monthlyReportEmail } from "@/lib/server/report-email";
describe("report emails", () => {
  const base = dailyReport({ orders, expenses, menu: [], categories: [], outletId: "o1", outletName: "", gst: 0.05, day: "2026-12-05" });
  it("says 'Not added' when there is no opening cash, and shows it when there is", () => {
    const none = dailyReportEmail("Cafe <b>", "2026-12-05", [base]);
    expect(none.html).toContain("Not added");
    expect(none.html).not.toContain("Cafe <b>"); // names are escaped
    expect(none.text).toContain("Opening cash: Not added");
    const withCash = dailyReportEmail("Cafe", "2026-12-05", [dailyReport({ orders, expenses, menu: [], categories: [], outletId: "o1", outletName: "", gst: 0.05, day: "2026-12-05", opening: 2000 })]);
    expect(withCash.text).toContain("Opening cash: Rs. 2,000");
    expect(withCash.html).toContain("Made on");
  });
  it("monthly email shows profit or loss", () => {
    const m = monthlyReport({ orders, expenses, outletId: "o1", outletName: "", gst: 0.05, month: "2026-12" });
    const e = monthlyReportEmail("Cafe", "2026-12", [m]);
    expect(e.subject).toContain("Profit & loss");
    expect(e.text).toMatch(/(Profit|Loss): Rs\./);
  });
});

import { billTotals as bt, chargesTotal } from "@/lib/bill-totals";
describe("extra charges on a bill", () => {
  it("no charges: the bill is exactly what it was before", () => {
    expect(bt(500, 50)).toEqual(bt(500, 50, 0));
    expect(bt(500, 50, 0)).not.toHaveProperty("charges");
  });
  it("a charge is added after the discount and taxed at the bill's rate", () => {
    const plain = bt(500, 50);
    const t = bt(500, 50, 100);
    expect(t.charges).toBe(100);
    expect(t.taxable).toBe(plain.taxable + 100);
    expect(t.total).toBeGreaterThan(plain.total);
  });
  it("adds up charges across a bill's orders, ignoring empty ones", () => {
    expect(chargesTotal([{ charges: [{ amount: 100 }, { amount: 0 }] }, {}, { charges: [{ amount: 50 }] }])).toBe(150);
  });
});
