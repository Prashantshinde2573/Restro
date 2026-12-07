// The numbers in the daily report and the monthly profit & loss PDFs. Plain functions with no app
// state, so the same code runs in the app (Download / Share) and on the server (the email).
// They follow lib/stats.ts and lib/expenses-math.ts exactly (tests check they agree).
import type { Category, Expense, KhataEntry, MenuItem, Order, OrderChannel, PayMethod } from "./types";
import { drawerOf } from "./expenses-math";

const money = (n: number) => Math.round(n * 100) / 100;
const pad = (n: number) => String(n).padStart(2, "0");
/** [start, end) of a YYYY-MM-DD day in India time, as ms. Works the same on a phone and on the server. */
export const istDayRange = (day: string): [number, number] => {
  const start = Date.parse(`${day}T00:00:00+05:30`);
  return [start, start + 86_400_000];
};
/** [start, end) of a YYYY-MM month in India time. */
export const istMonthRange = (month: string): [number, number] => {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`;
  return [Date.parse(`${month}-01T00:00:00+05:30`), Date.parse(`${next}-01T00:00:00+05:30`)];
};
/** India-time date parts of a moment. */
export const istParts = (t: number) => {
  const d = new Date(t + 5.5 * 3_600_000);
  return { day: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, month: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`, hm: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`, date: d.getUTCDate() };
};

/** The bill of an order (lines + GST), when no payment was recorded. Same as lib/live billOf. */
export const billWith = (o: Order, gst: number) => Math.round(o.lines.reduce((s, l) => s + l.qty * l.price, 0) * (1 + gst));
/** What was collected: the payments, else the bill. Same as lib/stats paidAmount. */
export const collected = (o: Order, gst: number) => (o.payments?.length ? o.payments.reduce((s, p) => s + p.amount, 0) : billWith(o, gst));
/** GST inside an amount that includes GST. Same as lib/stats gstIn. */
export const gstInside = (amt: number, gst: number) => Math.round((amt - amt / (1 + gst)) * 100) / 100;

const inRange = (o: { createdAt: string }, from: number, to: number) => {
  const t = new Date(o.createdAt).getTime();
  return t >= from && t < to;
};
const mineOrders = (orders: Order[], outletId: string, from: number, to: number) => orders.filter((o) => (!o.outletId || o.outletId === outletId) && inRange(o, from, to));

const CHANNELS: Record<OrderChannel, string> = { pos: "Counter & captains", qr: "Table / counter QR", whatsapp: "WhatsApp", swiggy: "Swiggy", zomato: "Zomato", voice: "Voice" };

export interface DailyReport {
  day: string;
  outletName: string;
  bills: number;
  cancelled: number;
  sales: number;
  gst: number;
  netSales: number;
  avgBill: number;
  discounts: number;
  /** money by how it was paid */
  methods: Record<PayMethod, number>;
  /** how many paid bills used each way (a split bill counts for each) */
  methodBills: Record<PayMethod, number>;
  /** every guest's khata due now (only when given) */
  khataDue?: number;
  cash: number;
  online: number;
  expenses: { category: string; amount: number; mode: string; note?: string; by: string }[];
  spent: number;
  spentCash: number;
  /** sales − daily expenses */
  left: number;
  /** cash collected − daily expenses paid in cash */
  cashLeft: number;
  /** opening cash put in the drawer (0 when none) */
  opening: number;
  /** staff salary / advances paid in cash (0 when none) */
  paidOut: number;
  /** drawerOf: opening + cash collected + khata paid in cash − expenses paid in cash − cash paid out */
  drawer: number;
  /** bills put on khata today (sales, not money yet) */
  khataGiven: number;
  /** money paid into khatas today, by how it came */
  khataIn: { cash: number; upi: number; card: number; total: number };
  topDishes: { name: string; qty: number; sales: number }[];
  categories: { name: string; sales: number }[];
  channels: { name: string; bills: number }[];
}

export function dailyReport(input: { orders: Order[]; expenses: Expense[]; menu: MenuItem[]; categories: Category[]; outletId: string; outletName: string; gst: number; day: string; opening?: number; khata?: KhataEntry[]; khataDue?: number; paidOut?: number }): DailyReport {
  const { orders, expenses, menu, categories, outletId, outletName, gst, day } = input;
  const [from, to] = istDayRange(day);
  const all = mineOrders(orders, outletId, from, to);
  const bills = all.filter((o) => o.status === "paid");
  const sales = money(bills.reduce((s, o) => s + collected(o, gst), 0));
  const tax = money(bills.reduce((s, o) => s + gstInside(collected(o, gst), gst), 0));
  const methods: Record<PayMethod, number> = { upi: 0, cash: 0, card: 0, khata: 0 };
  for (const o of bills) {
    if (o.payments?.length) o.payments.forEach((p) => (methods[p.method] = money(methods[p.method] + p.amount)));
    else if (o.payment && o.payment !== "split") methods[o.payment] = money(methods[o.payment] + billWith(o, gst));
    else methods.cash = money(methods.cash + billWith(o, gst));
  }
  const exp = expenses.filter((e) => e.kind === "daily" && e.outletId === outletId && e.date === day);
  const spent = money(exp.reduce((s, e) => s + e.amount, 0));
  const spentCash = money(exp.filter((e) => e.mode === "cash").reduce((s, e) => s + e.amount, 0));
  const methodBills: Record<PayMethod, number> = { upi: 0, cash: 0, card: 0, khata: 0 };
  for (const o of bills) {
    const used = new Set<PayMethod>(o.payments?.length ? o.payments.map((p) => p.method) : [o.payment && o.payment !== "split" ? o.payment : "cash"]);
    used.forEach((m) => (methodBills[m] += 1));
  }
  const kin = { cash: 0, upi: 0, card: 0, total: 0 };
  for (const e of input.khata ?? []) {
    if (e.kind !== "payment" || e.outletId !== outletId || e.date !== day || !(e.amount > 0)) continue;
    const m = e.mode ?? "cash";
    kin[m] = money(kin[m] + e.amount);
    kin.total = money(kin.total + e.amount);
  }
  const dish = new Map<string, { name: string; qty: number; sales: number }>();
  const catOf = new Map(menu.map((m) => [m.id, m.categoryId]));
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const cats = new Map<string, number>();
  for (const o of bills)
    for (const l of o.lines) {
      const d = dish.get(l.itemId) ?? { name: l.name, qty: 0, sales: 0 };
      d.qty += l.qty;
      d.sales = money(d.sales + l.qty * l.price);
      dish.set(l.itemId, d);
      const c = catName.get(catOf.get(l.itemId) ?? "") || "Other";
      cats.set(c, money((cats.get(c) ?? 0) + l.qty * l.price));
    }
  const ch = new Map<string, number>();
  for (const o of bills) ch.set(CHANNELS[o.channel] ?? o.channel, (ch.get(CHANNELS[o.channel] ?? o.channel) ?? 0) + 1);
  return {
    day,
    outletName,
    bills: bills.length,
    cancelled: all.filter((o) => o.status === "cancelled").length,
    sales,
    gst: tax,
    netSales: money(sales - tax),
    avgBill: bills.length ? Math.round(sales / bills.length) : 0,
    discounts: money(bills.reduce((s, o) => s + (o.discounts ?? []).reduce((a, d) => a + (d.amount > 0 ? d.amount : 0), 0), 0)),
    methods,
    methodBills,
    ...(input.khataDue !== undefined ? { khataDue: money(input.khataDue) } : {}),
    cash: methods.cash,
    online: money(methods.upi + methods.card),
    expenses: exp.map((e) => ({ category: e.category, amount: e.amount, mode: e.mode, note: e.note, by: e.by })),
    spent,
    spentCash,
    left: money(sales - spent),
    cashLeft: money(methods.cash - spentCash),
    opening: money(Math.max(0, input.opening ?? 0)),
    paidOut: money(Math.max(0, input.paidOut ?? 0)),
    drawer: drawerOf({ opening: input.opening, cashSales: methods.cash, otherIn: kin.cash, cashExpenses: spentCash, paidOut: input.paidOut }),
    khataGiven: methods.khata,
    khataIn: kin,
    topDishes: [...dish.values()].sort((a, b) => b.qty - a.qty).slice(0, 10),
    categories: [...cats.entries()].map(([name, s]) => ({ name, sales: s })).sort((a, b) => b.sales - a.sales),
    channels: [...ch.entries()].map(([name, n]) => ({ name, bills: n })).sort((a, b) => b.bills - a.bills),
  };
}

export interface MonthlyReport {
  month: string;
  outletName: string;
  bills: number;
  sales: number;
  gst: number;
  netSales: number;
  daily: number;
  monthly: number;
  expenses: number;
  profit: number;
  margin: number | null;
  cash: number;
  online: number;
  byCategory: { category: string; amount: number }[];
  list: { day: string; kind: "daily" | "monthly"; category: string; amount: number; mode: string; note?: string; by: string }[];
}

export function monthlyReport(input: { orders: Order[]; expenses: Expense[]; outletId: string; outletName: string; gst: number; month: string }): MonthlyReport {
  const { orders, expenses, outletId, outletName, gst, month } = input;
  const [from, to] = istMonthRange(month);
  const bills = mineOrders(orders, outletId, from, to).filter((o) => o.status === "paid");
  const sales = money(bills.reduce((s, o) => s + collected(o, gst), 0));
  const tax = money(bills.reduce((s, o) => s + gstInside(collected(o, gst), gst), 0));
  let cash = 0;
  let online = 0;
  for (const o of bills) {
    if (o.payments?.length) o.payments.forEach((p) => (p.method === "cash" ? (cash += p.amount) : (online += p.amount)));
    else if (o.payment === "upi" || o.payment === "card") online += billWith(o, gst);
    else cash += billWith(o, gst);
  }
  const mine = expenses.filter((e) => e.outletId === outletId && (e.kind === "daily" ? (e.date ?? "").slice(0, 7) === month : e.month === month));
  const daily = money(mine.filter((e) => e.kind === "daily").reduce((s, e) => s + e.amount, 0));
  const monthly = money(mine.filter((e) => e.kind === "monthly").reduce((s, e) => s + e.amount, 0));
  const total = money(daily + monthly);
  const netSales = money(sales - tax);
  const profit = money(netSales - total);
  const cats = new Map<string, number>();
  for (const e of mine) cats.set(e.category, money((cats.get(e.category) ?? 0) + e.amount));
  return {
    month,
    outletName,
    bills: bills.length,
    sales,
    gst: tax,
    netSales,
    daily,
    monthly,
    expenses: total,
    profit,
    margin: netSales > 0 ? Math.round((profit / netSales) * 1000) / 10 : null,
    cash: money(cash),
    online: money(online),
    byCategory: [...cats.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
    list: mine
      .map((e) => ({ day: e.kind === "daily" ? e.date ?? "" : e.month, kind: e.kind, category: e.category, amount: e.amount, mode: e.mode, note: e.note, by: e.by }))
      .sort((a, b) => a.day.localeCompare(b.day) || a.kind.localeCompare(b.kind)),
  };
}
