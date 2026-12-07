// The sums behind Expenses and the monthly profit & loss. Plain functions, no screens, so they are tested.
//
//   Day's account (daily tab):   money collected that day − that day's DAILY expenses
//                                (cash: cash collected − daily expenses paid in cash = cash that should be in the drawer)
//   Month's profit & loss:       sales without GST − every DAILY expense of the month − every MONTHLY expense of the month
//
// A bill counts on the day (and month) it was made, the same as in Reports. GST is not the
// restaurant's money (it goes to the government), so profit starts from sales without GST.
import { paid, paidAmount, byMethod, taxSplit } from "./stats";
import type { CashFloat, Expense, Order } from "./types";
import type { PayEntry } from "./payroll-math";

const pad = (n: number) => String(n).padStart(2, "0");
/** YYYY-MM-DD of a moment, in this device's time (India). */
export const dayKey = (t: number | Date = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
/** YYYY-MM of a moment, in this device's time. */
export const monthKey = (t: number | Date = Date.now()) => dayKey(t).slice(0, 7);
/** [start, end) of a YYYY-MM-DD day in ms. */
export const dayRange = (day: string): [number, number] => {
  const [y, m, d] = day.split("-").map(Number);
  return [new Date(y, m - 1, d).getTime(), new Date(y, m - 1, d + 1).getTime()];
};
/** [start, end) of a YYYY-MM month in ms. */
export const monthRange = (month: string): [number, number] => {
  const [y, m] = month.split("-").map(Number);
  return [new Date(y, m - 1, 1).getTime(), new Date(y, m, 1).getTime()];
};
export const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split("-").map(Number);
  return dayKey(new Date(y, m - 1, d + n));
};
export const addMonths = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  return monthKey(new Date(y, m - 1 + n, 1));
};

const money = (n: number) => Math.round(n * 100) / 100;

/** The one cash-drawer rule, used by every screen, report and email. Online money (UPI, card) never goes in.
 *  opening + cash from bills + other cash in (khata paid in cash) − expenses paid in cash − cash paid out (staff pay) */
export function drawerOf(x: { opening?: number; cashSales: number; otherIn?: number; cashExpenses: number; paidOut?: number }) {
  const pos = (n?: number) => (n && n > 0 ? n : 0);
  return money(pos(x.opening) + x.cashSales + pos(x.otherIn) - x.cashExpenses - pos(x.paidOut));
}
/** Staff salary and advances paid in cash on a day, for one outlet. With more than one outlet, a person
 *  counts in an outlet only when they work only there (someone in several outlets can't be split). */
export function staffCashOut(entries: readonly PayEntry[], members: readonly { id: string; outletIds?: string[] }[], outletId: string, outletCount: number, day: string): number {
  const here = (memberId: string) => {
    if (outletCount <= 1) return true;
    const o = members.find((m) => m.id === memberId)?.outletIds ?? [];
    return o.length === 1 && o[0] === outletId;
  };
  return money(entries.filter((e) => (e.type === "paid" || e.type === "advance") && e.method === "cash" && e.date === day && e.amount > 0 && here(e.memberId)).reduce((s, e) => s + e.amount, 0));
}
/** A valid amount: more than 0, at most ₹1 crore, rupees and paise. */
export const okAmount = (n: number) => Number.isFinite(n) && n > 0 && n <= 1_00_00_000;

const billsIn = (orders: Order[], outletId: string, from: number, to: number) =>
  paid(orders).filter((o) => {
    if (o.outletId && o.outletId !== outletId) return false;
    const t = new Date(o.createdAt).getTime();
    return t >= from && t < to;
  });

export interface DayAccount {
  bills: number;
  /** money collected (with GST) */
  sales: number;
  cashIn: number;
  /** that day's daily expenses */
  spent: number;
  spentCash: number;
  /** sales − spent */
  left: number;
  /** cash collected − daily expenses paid in cash */
  cashLeft: number;
  /** opening cash put in the drawer that morning (0 when none was entered) */
  opening: number;
  /** what should be in the drawer: drawerOf(…) */
  drawer: number;
  /** khata paid in cash that day (other cash in) */
  khataCash: number;
  /** UPI + card part of the day's bills */
  online: number;
  /** bills put on khata that day: sales, not money yet */
  onKhata: number;
  /** staff salary / advances paid in cash */
  paidOut: number;
}
/** The opening cash an outlet entered for a day (0 when none). */
export const openingFor = (floats: CashFloat[], outletId: string, day: string) =>
  floats.find((f) => f.outletId === outletId && f.date === day)?.amount ?? 0;
/** One day's account: what came in, what went out (daily expenses only). */
/** Opening cash can be 0 (none) up to ₹10 lakh. */
export const okOpening = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1_000_000;
/** `khataCash`: money paid into khatas in cash that day (it goes in the drawer too). */
export function dayAccount(orders: Order[], expenses: Expense[], outletId: string, day: string, opening = 0, khataCash = 0, paidOut = 0): DayAccount {
  const [from, to] = dayRange(day);
  const bills = billsIn(orders, outletId, from, to);
  const sales = money(bills.reduce((s, o) => s + paidAmount(o), 0));
  const m = byMethod(bills);
  const cashIn = money(m.cash);
  const mine = expenses.filter((e) => e.kind === "daily" && e.outletId === outletId && e.date === day);
  const spent = money(mine.reduce((s, e) => s + e.amount, 0));
  const spentCash = money(mine.filter((e) => e.mode === "cash").reduce((s, e) => s + e.amount, 0));
  const open = okOpening(opening) ? money(opening) : 0;
  return { bills: bills.length, sales, cashIn, spent, spentCash, left: money(sales - spent), cashLeft: money(cashIn - spentCash), opening: open, drawer: drawerOf({ opening: open, cashSales: cashIn, otherIn: khataCash, cashExpenses: spentCash, paidOut }), khataCash: money(Math.max(0, khataCash)), online: money(m.upi + m.card), onKhata: money(m.khata), paidOut: money(Math.max(0, paidOut)) };
}

export interface MonthPL {
  bills: number;
  /** collected, with GST */
  sales: number;
  gst: number;
  /** sales − GST: the restaurant's own money */
  netSales: number;
  daily: number;
  monthly: number;
  expenses: number;
  profit: number;
  /** profit as % of net sales; null with no sales */
  margin: number | null;
  /** biggest first */
  byCategory: { category: string; amount: number }[];
}
/** One month's profit & loss for an outlet. */
export function monthPL(orders: Order[], expenses: Expense[], outletId: string, month: string): MonthPL {
  const [from, to] = monthRange(month);
  const bills = billsIn(orders, outletId, from, to);
  const sales = money(bills.reduce((s, o) => s + paidAmount(o), 0));
  const gst = money(bills.reduce((s, o) => s + taxSplit(o).gst, 0));
  const netSales = money(sales - gst);
  // a daily expense belongs to the month of its date; a monthly one to its month
  const mine = expenses.filter((e) => e.outletId === outletId && (e.kind === "daily" ? (e.date ?? "").slice(0, 7) === month : e.month === month));
  const daily = money(mine.filter((e) => e.kind === "daily").reduce((s, e) => s + e.amount, 0));
  const monthly = money(mine.filter((e) => e.kind === "monthly").reduce((s, e) => s + e.amount, 0));
  const total = money(daily + monthly);
  const profit = money(netSales - total);
  const cats = new Map<string, number>();
  for (const e of mine) cats.set(e.category, money((cats.get(e.category) ?? 0) + e.amount));
  return {
    bills: bills.length,
    sales,
    gst,
    netSales,
    daily,
    monthly,
    expenses: total,
    profit,
    margin: netSales > 0 ? Math.round((profit / netSales) * 1000) / 10 : null,
    byCategory: [...cats.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
  };
}
