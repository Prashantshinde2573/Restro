// The extra report sections (expenses, cash drawer, khata, salary) as plain functions, so the Reports
// screen, the Build-a-report PDF / Excel and the tests all use the same numbers.
import { payslip, type Attendance, type PayEntry, type StaffPay } from "./payroll-math";
import { paidAmount } from "./stats";
import { drawerOf } from "./expenses-math";
import type { CashFloat, Expense, KhataAccount, KhataEntry, Order } from "./types";

const money = (n: number) => Math.round(n * 100) / 100;
const pad = (n: number) => String(n).padStart(2, "0");
/** YYYY-MM-DD in this device's time (India). */
export const isoDay = (t: number | string | Date) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
/** Every day from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let t = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const end = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  for (let i = 0; t <= end && i < 400; i++, t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}
/** Every month (YYYY-MM) the days touch. */
export const monthsBetween = (from: string, to: string) => [...new Set(daysBetween(from, to).map((d) => d.slice(0, 7)))];

/* ---------------- expenses ---------------- */
export interface ExpenseReport {
  rows: Expense[];
  daily: number;
  monthly: number;
  total: number;
  byCategory: { category: string; amount: number }[];
}
/** Daily expenses dated in the range, and monthly expenses of the months the range touches. */
export function expensesIn(all: readonly Expense[], outletId: string, from: string, to: string): ExpenseReport {
  const months = new Set(monthsBetween(from, to));
  const rows = all
    .filter((e) => e.outletId === outletId && e.amount > 0 && (e.kind === "daily" ? !!e.date && e.date >= from && e.date <= to : months.has(e.month)))
    .sort((a, b) => (a.date ?? `${a.month}-00`).localeCompare(b.date ?? `${b.month}-00`));
  const cat = new Map<string, number>();
  for (const e of rows) cat.set(e.category, money((cat.get(e.category) ?? 0) + e.amount));
  const daily = money(rows.filter((e) => e.kind === "daily").reduce((s, e) => s + e.amount, 0));
  const monthly = money(rows.filter((e) => e.kind === "monthly").reduce((s, e) => s + e.amount, 0));
  return { rows, daily, monthly, total: money(daily + monthly), byCategory: [...cat].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount) };
}

/* ---------------- cash drawer, day by day ---------------- */
export interface DrawerDay {
  day: string;
  opening: number;
  cashBills: number;
  khataCash: number;
  cashSpent: number;
  /** staff salary / advances paid in cash */
  paidOut: number;
  /** drawerOf: opening + cash from bills + khata paid in cash − expenses paid in cash − cash paid out */
  drawer: number;
}
/** `paidOrders`: paid bills of the outlet (any range); only their cash part counts, on the day they were made. */
export function drawerDays(paidOrders: readonly Order[], expenses: readonly Expense[], floats: readonly CashFloat[], khata: readonly KhataEntry[], outletId: string, days: readonly string[], paidOutOf: (day: string) => number = () => 0): DrawerDay[] {
  const cashOf = (o: Order) => (o.payments?.length ? o.payments.filter((p) => p.method === "cash").reduce((s, p) => s + p.amount, 0) : o.payment === "cash" ? paidAmount(o) : 0);
  const cashByDay = new Map<string, number>();
  for (const o of paidOrders) {
    if (o.status !== "paid" || (o.outletId && o.outletId !== outletId)) continue;
    const d = isoDay(o.createdAt);
    cashByDay.set(d, (cashByDay.get(d) ?? 0) + cashOf(o));
  }
  return days.map((day) => {
    const opening = floats.find((f) => f.outletId === outletId && f.date === day)?.amount ?? 0;
    const cashBills = money(cashByDay.get(day) ?? 0);
    const khataCash = money(khata.filter((e) => e.kind === "payment" && e.mode === "cash" && e.outletId === outletId && e.date === day).reduce((s, e) => s + e.amount, 0));
    const cashSpent = money(expenses.filter((e) => e.kind === "daily" && e.outletId === outletId && e.date === day && e.mode === "cash").reduce((s, e) => s + e.amount, 0));
    const paidOut = money(Math.max(0, paidOutOf(day)));
    return { day, opening, cashBills, khataCash, cashSpent, paidOut, drawer: drawerOf({ opening, cashSales: cashBills, otherIn: khataCash, cashExpenses: cashSpent, paidOut }) };
  });
}

/* ---------------- khata, guest by guest ---------------- */
export interface KhataRow {
  id: string;
  name: string;
  phone: string;
  /** put on the khata in the range */
  given: number;
  /** paid into the khata in the range */
  paid: number;
  /** owed now (all time): every bill − every payment */
  due: number;
  closed?: boolean;
}
export function khataByGuest(accounts: readonly KhataAccount[], entries: readonly KhataEntry[], outletId: string, from: string, to: string): KhataRow[] {
  return accounts
    .filter((a) => a.outletId === outletId)
    .map((a) => {
      const mine = entries.filter((e) => e.accountId === a.id && e.amount > 0);
      const inRange = mine.filter((e) => e.date >= from && e.date <= to);
      const sum = (l: KhataEntry[], k: KhataEntry["kind"]) => money(l.filter((e) => e.kind === k).reduce((s, e) => s + e.amount, 0));
      return { id: a.id, name: a.name, phone: a.phone, given: sum(inRange, "bill"), paid: sum(inRange, "payment"), due: money(sum(mine, "bill") - sum(mine, "payment")), closed: a.closed };
    })
    .filter((r) => r.given || r.paid || r.due || !r.closed)
    .sort((a, b) => b.due - a.due || a.name.localeCompare(b.name));
}

/* ---------------- staff salary ---------------- */
export interface SalaryRow {
  month: string;
  memberId: string;
  name: string;
  type: "monthly" | "daily" | "";
  rate: number;
  worked: number;
  paidDays: number;
  base: number;
  ot: number;
  bonus: number;
  fine: number;
  advance: number;
  net: number;
  paid: number;
  due: number;
  inProgress: boolean;
}
/** One line per person per month (only people with a salary set, who worked here that month). */
export function salaryRows(people: readonly { id: string; name: string }[], pays: readonly StaffPay[], attendance: readonly Attendance[], entries: readonly PayEntry[], months: readonly string[], today?: string): SalaryRow[] {
  const out: SalaryRow[] = [];
  for (const month of months) {
    for (const p of people) {
      const pay = pays.find((x) => x.id === p.id);
      const mineDays = attendance.filter((a) => a.memberId === p.id);
      const mineEntries = entries.filter((e) => e.memberId === p.id);
      if (!pay && !mineEntries.some((e) => e.month === month)) continue;
      const s = payslip(month, pay, mineDays, mineEntries, today);
      if (!s.employed && !s.paid && !s.advance) continue;
      out.push({ month, memberId: p.id, name: p.name, type: pay?.type ?? "", rate: pay?.amount ?? 0, worked: s.workedDays, paidDays: s.paidDays, base: s.base, ot: s.ot, bonus: s.bonus, fine: s.fine, advance: s.advance, net: s.net, paid: s.paid, due: s.due, inProgress: s.inProgress });
    }
  }
  return out;
}
