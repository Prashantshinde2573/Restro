import { describe, expect, it } from "vitest";
import { addDays, addMonths, dayAccount, dayKey, monthKey, monthPL, okAmount, okOpening, openingFor } from "@/lib/expenses-math";
import { setGstRate } from "@/lib/format";
import type { Expense, Order } from "@/lib/types";

setGstRate(0.05);
const at = (y: number, m: number, d: number, h = 13) => new Date(y, m - 1, d, h).toISOString();
const bill = (id: string, amount: number, when: string, extra: Partial<Order> = {}): Order =>
  ({ id, number: 1, type: "dine-in", channel: "pos", status: "paid", createdAt: when, outletId: "o1", lines: [], payments: [{ method: "upi", amount }], ...extra }) as unknown as Order;
const ex = (id: string, kind: "daily" | "monthly", amount: number, date: string, extra: Partial<Expense> = {}): Expense => ({
  id, kind, amount, category: kind === "daily" ? "Gas" : "Rent", mode: "cash", outletId: "o1", by: "Owner", createdAt: "",
  ...(kind === "daily" ? { date, month: date.slice(0, 7) } : { month: date }),
  ...extra,
});

describe("day keys", () => {
  it("days and months move across month and year ends", () => {
    expect(dayKey(new Date(2026, 11, 5, 23, 59))).toBe("2026-12-05");
    expect(monthKey(new Date(2026, 0, 1))).toBe("2026-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
  });
  it("only real amounts", () => {
    expect(okAmount(250)).toBe(true);
    expect(okAmount(0)).toBe(false);
    expect(okAmount(-5)).toBe(false);
    expect(okAmount(NaN)).toBe(false);
  });
});

describe("a day's account", () => {
  const orders = [
    bill("a", 1050, at(2026, 12, 5)),
    bill("b", 525, at(2026, 12, 5), { payments: [{ method: "cash", amount: 525 }] }),
    bill("c", 999, at(2026, 12, 4)), // yesterday
    bill("d", 700, at(2026, 12, 5), { status: "cancelled" } as Partial<Order>), // cancelled: not money
    bill("e", 300, at(2026, 12, 5), { outletId: "o2" }), // another outlet
  ];
  const expenses = [
    ex("1", "daily", 200, "2026-12-05"),
    ex("2", "daily", 100, "2026-12-05", { mode: "upi" }),
    ex("3", "daily", 50, "2026-12-04"),
    ex("4", "monthly", 15000, "2026-12"), // monthly: never in the day's account
    ex("5", "daily", 80, "2026-12-05", { outletId: "o2" }),
  ];
  it("counts that day's paid bills and that day's daily expenses only", () => {
    const d = dayAccount(orders, expenses, "o1", "2026-12-05");
    expect(d.bills).toBe(2);
    expect(d.sales).toBe(1575);
    expect(d.spent).toBe(300);
    expect(d.left).toBe(1275);
    expect(d.cashIn).toBe(525);
    expect(d.spentCash).toBe(200);
    expect(d.cashLeft).toBe(325);
    expect(d.opening).toBe(0);
    expect(d.drawer).toBe(325);
  });
  it("adds the opening cash to what should be in the drawer, and nowhere else", () => {
    const floats = [
      { id: "o1|2026-12-05", date: "2026-12-05", amount: 2000, outletId: "o1", by: "Owner", at: "" },
      { id: "o2|2026-12-05", date: "2026-12-05", amount: 999, outletId: "o2", by: "Owner", at: "" },
      { id: "o1|2026-12-04", date: "2026-12-04", amount: 500, outletId: "o1", by: "Owner", at: "" },
    ];
    const opening = openingFor(floats, "o1", "2026-12-05");
    expect(opening).toBe(2000);
    const d = dayAccount(orders, expenses, "o1", "2026-12-05", opening);
    expect(d.drawer).toBe(2325);
    // sales, expenses and what is left don't change
    expect(d.sales).toBe(1575);
    expect(d.left).toBe(1275);
    expect(d.cashLeft).toBe(325);
    expect(openingFor(floats, "o1", "2026-12-06")).toBe(0);
    expect(okOpening(0)).toBe(true);
    expect(okOpening(-1)).toBe(false);
    expect(okOpening(NaN)).toBe(false);
    // and the month's profit is the same with or without it
    expect(monthPL(orders, expenses, "o1", "2026-12").profit).toBe(monthPL(orders, expenses, "o1", "2026-12").profit);
  });
});

describe("a month's profit and loss", () => {
  const orders = [
    bill("a", 10500, at(2026, 12, 1)),
    bill("b", 21000, at(2026, 12, 31, 22)),
    bill("c", 5000, at(2026, 11, 30, 23)), // last month
    bill("d", 4000, at(2027, 1, 1, 0)), // next month
  ];
  const expenses = [
    ex("1", "daily", 1200, "2026-12-01"),
    ex("2", "daily", 800, "2026-12-31"),
    ex("3", "daily", 999, "2026-11-30"), // last month
    ex("4", "monthly", 15000, "2026-12"),
    ex("5", "monthly", 3000, "2026-12", { category: "Electricity" }),
    ex("6", "monthly", 15000, "2026-11"), // last month's rent
  ];
  it("sales without GST minus this month's daily and monthly expenses", () => {
    const p = monthPL(orders, expenses, "o1", "2026-12");
    expect(p.bills).toBe(2);
    expect(p.sales).toBe(31500);
    expect(p.gst).toBe(1500); // 5% inside 31,500
    expect(p.netSales).toBe(30000);
    expect(p.daily).toBe(2000);
    expect(p.monthly).toBe(18000);
    expect(p.expenses).toBe(20000);
    expect(p.profit).toBe(10000);
    expect(p.margin).toBe(33.3);
    expect(p.byCategory[0]).toEqual({ category: "Rent", amount: 15000 });
  });
  it("a loss shows as a minus, and no sales means no margin", () => {
    const p = monthPL([], expenses, "o1", "2026-12");
    expect(p.profit).toBe(-20000);
    expect(p.margin).toBeNull();
  });
  it("sum of all daily + monthly expenses of the month is never counted twice", () => {
    const p = monthPL(orders, expenses, "o1", "2026-12");
    expect(p.daily + p.monthly).toBe(p.expenses);
    expect(p.byCategory.reduce((s, c) => s + c.amount, 0)).toBe(p.expenses);
  });
});
