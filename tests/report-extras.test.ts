import { describe, expect, it } from "vitest";
import { daysBetween, drawerDays, expensesIn, khataByGuest, monthsBetween } from "@/lib/report-extras";
import { byMethod } from "@/lib/stats";
import type { CashFloat, Expense, KhataAccount, KhataEntry, Order } from "@/lib/types";

const at = (d: string, h = 13) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), h).toISOString();
const bill = (id: string, d: string, payments: { method: "cash" | "upi" | "card" | "khata"; amount: number }[], extra: Partial<Order> = {}): Order =>
  ({ id, number: 1, type: "dine-in", channel: "pos", status: "paid", createdAt: at(d), outletId: "o1", lines: [], payments, ...extra }) as unknown as Order;
const ex = (id: string, kind: "daily" | "monthly", amount: number, date: string, mode: Expense["mode"] = "cash", outletId = "o1"): Expense =>
  ({ id, kind, amount, category: kind === "daily" ? "Gas" : "Rent", mode, outletId, by: "Owner", createdAt: "", ...(kind === "daily" ? { date, month: date.slice(0, 7) } : { month: date }) }) as Expense;
const acc = (id: string, name: string, outletId = "o1", closed = false): KhataAccount => ({ id, name, phone: "9000000000", outletId, by: "Owner", createdAt: "", closed });
const ke = (id: string, accountId: string, kind: "bill" | "payment", amount: number, date: string, mode?: "cash" | "upi" | "card"): KhataEntry =>
  ({ id, accountId, kind, amount, date, at: at(date), mode, outletId: "o1", by: "Owner" }) as KhataEntry;

describe("ranges", () => {
  it("days and months, across a year end", () => {
    expect(daysBetween("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(monthsBetween("2026-11-28", "2026-12-03")).toEqual(["2026-11", "2026-12"]);
    expect(daysBetween("2026-12-07", "2026-12-07")).toEqual(["2026-12-07"]);
  });
});

describe("expenses in a range", () => {
  const all = [ex("a", "daily", 100, "2026-12-01"), ex("b", "daily", 50.5, "2026-12-07", "upi"), ex("c", "daily", 999, "2026-11-30"), ex("d", "monthly", 20000, "2026-12"), ex("e", "daily", 70, "2026-12-02", "cash", "o2")];
  it("daily by date, monthly by the month, only this outlet", () => {
    const r = expensesIn(all, "o1", "2026-12-01", "2026-12-07");
    expect(r.daily).toBe(150.5);
    expect(r.monthly).toBe(20000);
    expect(r.total).toBe(20150.5);
    expect(r.rows.map((e) => e.id)).toEqual(["d", "a", "b"]);
    expect(r.byCategory).toEqual([{ category: "Rent", amount: 20000 }, { category: "Gas", amount: 150.5 }]);
  });
});

describe("cash drawer day by day", () => {
  it("opening + cash bills + khata cash − cash expenses", () => {
    const orders = [bill("1", "2026-12-07", [{ method: "cash", amount: 300 }, { method: "upi", amount: 200 }]), bill("2", "2026-12-07", [{ method: "khata", amount: 315 }]), bill("3", "2026-12-06", [{ method: "cash", amount: 80 }])];
    const floats: CashFloat[] = [{ id: "o1|2026-12-07", date: "2026-12-07", amount: 1000, outletId: "o1", by: "Owner", at: "" }];
    const khata = [ke("p1", "k1", "payment", 200, "2026-12-07", "cash"), ke("p2", "k1", "payment", 50, "2026-12-07", "upi")];
    const exps = [ex("a", "daily", 120, "2026-12-07"), ex("b", "daily", 40, "2026-12-07", "upi")];
    const [d6, d7] = drawerDays(orders, exps, floats, khata, "o1", ["2026-12-06", "2026-12-07"]);
    expect(d6).toMatchObject({ opening: 0, cashBills: 80, khataCash: 0, cashSpent: 0, drawer: 80 });
    expect(d7).toMatchObject({ opening: 1000, cashBills: 300, khataCash: 200, cashSpent: 120, drawer: 1380 });
  });
});

describe("khata by guest", () => {
  // the case from the shop: 315 on khata, 200 paid → 115 still due
  const accounts = [acc("k1", "Ravi"), acc("k2", "Sunil"), acc("k3", "Old", "o1", true), acc("k4", "Other outlet", "o2")];
  const entries = [ke("b-1", "k1", "bill", 315, "2026-12-05"), ke("p1", "k1", "payment", 200, "2026-12-07", "cash"), ke("b-2", "k2", "bill", 100, "2026-11-20"), ke("b-3", "k3", "bill", 50, "2026-10-01"), ke("p3", "k3", "payment", 50, "2026-10-02", "upi")];
  it("given and paid in the range, due from everything", () => {
    const rows = khataByGuest(accounts, entries, "o1", "2026-12-01", "2026-12-07");
    expect(rows.map((r) => [r.name, r.given, r.paid, r.due])).toEqual([["Ravi", 315, 200, 115], ["Sunil", 0, 0, 100]]);
  });
  it("only the payment falls in today's range", () => {
    const [ravi] = khataByGuest(accounts, entries, "o1", "2026-12-07", "2026-12-07");
    expect([ravi.given, ravi.paid, ravi.due]).toEqual([0, 200, 115]);
  });
});

describe("money received", () => {
  it("a bill without recorded payments counts as its method, else cash", () => {
    const old = { ...bill("x", "2026-12-07", []), payments: undefined, payment: "upi", lines: [{ price: 100, qty: 2 }] } as unknown as Order;
    const m = byMethod([old, bill("y", "2026-12-07", [{ method: "khata", amount: 315 }])]);
    expect(m.khata).toBe(315);
    expect(m.upi + m.cash + m.card).toBeGreaterThan(0);
  });
});

import { dayAccount, drawerOf, staffCashOut } from "@/lib/expenses-math";
import { dailyReport } from "@/lib/report-calc";
import type { PayEntry } from "@/lib/payroll-math";

describe("day's account: the example from the brief", () => {
  // opening 2,000 · sales 735 (cash 525 + UPI 210) · no expenses → drawer 2,525
  const day = "2026-12-07";
  const orders = [bill("a", day, [{ method: "cash", amount: 525 }]), bill("b", day, [{ method: "upi", amount: 210 }])];
  it("UPI never goes in the drawer; nothing is taken off twice", () => {
    const a = dayAccount(orders, [], "o1", day, 2000);
    expect([a.sales, a.cashIn, a.online, a.spent, a.left, a.spentCash, a.paidOut, a.drawer]).toEqual([735, 525, 210, 0, 735, 0, 0, 2525]);
  });
  it("cash expenses and staff cash pay come off the drawer; UPI expenses only off net sales", () => {
    const ex1 = { id: "e1", kind: "daily", date: day, month: day.slice(0, 7), amount: 100, category: "Gas", mode: "cash", outletId: "o1", by: "", createdAt: "" } as Expense;
    const ex2 = { ...ex1, id: "e2", amount: 40, mode: "upi" } as Expense;
    const a = dayAccount(orders, [ex1, ex2], "o1", day, 2000, 50, 300);
    expect(a.left).toBe(595); // 735 − 140
    expect(a.drawer).toBe(2000 + 525 + 50 - 100 - 300);
    // the emailed / PDF report says the same
    const r = dailyReport({ orders, expenses: [ex1, ex2], menu: [], categories: [], outletId: "o1", outletName: "", gst: 0.05, day, opening: 2000, paidOut: 300, khata: [ke("p", "k1", "payment", 50, day, "cash")] });
    expect([r.drawer, r.left, r.paidOut]).toEqual([a.drawer, a.left, 300]);
  });
  it("missing and zero values", () => {
    expect(drawerOf({ cashSales: 0, cashExpenses: 0 })).toBe(0);
    expect(drawerOf({ opening: -5, cashSales: 100, otherIn: -1, cashExpenses: 30, paidOut: -9 })).toBe(70);
    expect(dayAccount([], [], "o1", day).drawer).toBe(0);
  });
  it("staff cash pay: cash salary and advance only, that day, that outlet", () => {
    const e = (id: string, memberId: string, type: PayEntry["type"], amount: number, method?: PayEntry["method"], date = day): PayEntry => ({ id, memberId, month: day.slice(0, 7), type, amount, date, method });
    const entries = [e("1", "m1", "advance", 500, "cash"), e("2", "m1", "paid", 1000, "upi"), e("3", "m2", "paid", 2000, "cash"), e("4", "m1", "bonus", 100), e("5", "m1", "advance", 70, "cash", "2026-12-06")];
    const team = [{ id: "m1", outletIds: ["o1"] }, { id: "m2", outletIds: ["o1", "o2"] }];
    expect(staffCashOut(entries, team, "o1", 1, day)).toBe(2500);
    expect(staffCashOut(entries, team, "o1", 2, day)).toBe(500); // m2 works in two outlets
    expect(staffCashOut(entries, team, "o2", 2, day)).toBe(0);
  });
});
