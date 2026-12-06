// Khata sums: what each regular guest owes. Plain functions, tested.
//   due = every bill put on the khata − every payment into it
// A bill's line is kept in step with its order: if the bill is changed to cash, or marked unpaid,
// or cancelled, its khata line goes away (see khataBillFor).
import type { KhataEntry, Order } from "./types";

const money = (n: number) => Math.round(n * 100) / 100;
const pad = (n: number) => String(n).padStart(2, "0");
/** YYYY-MM-DD in this device's time (India). */
export const khataDay = (t: number | string | Date = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export interface KhataBalance {
  billed: number;
  paid: number;
  /** what the guest still owes (negative: paid in advance) */
  due: number;
  bills: number;
  lastAt: string;
}
export function balances(entries: readonly KhataEntry[]): Map<string, KhataBalance> {
  const out = new Map<string, KhataBalance>();
  for (const e of entries) {
    if (!(e.amount > 0)) continue;
    const b = out.get(e.accountId) ?? { billed: 0, paid: 0, due: 0, bills: 0, lastAt: "" };
    if (e.kind === "bill") {
      b.billed = money(b.billed + e.amount);
      b.bills++;
    } else b.paid = money(b.paid + e.amount);
    b.due = money(b.billed - b.paid);
    if (e.at > b.lastAt) b.lastAt = e.at;
    out.set(e.accountId, b);
  }
  return out;
}
export const balanceOf = (entries: readonly KhataEntry[], accountId: string): KhataBalance =>
  balances(entries.filter((e) => e.accountId === accountId)).get(accountId) ?? { billed: 0, paid: 0, due: 0, bills: 0, lastAt: "" };

/** A guest's bills on one day (for the evening WhatsApp). */
export function billsOn(entries: readonly KhataEntry[], accountId: string, day: string) {
  const list = entries.filter((e) => e.accountId === accountId && e.kind === "bill" && e.date === day);
  return { count: list.length, amount: money(list.reduce((s, e) => s + e.amount, 0)) };
}

/** The khata line an order should have: its khata part, while it is paid. Null = no line. */
export function khataBillFor(o: Order): Omit<KhataEntry, "by"> | null {
  if (o.status !== "paid") return null;
  const parts = (o.payments ?? []).filter((p) => p.method === "khata" && p.khataId && p.amount > 0);
  if (!parts.length) return null;
  const at = o.createdAt; // a bill counts on the day it was made, like in Reports
  return {
    id: `b-${o.id}`,
    accountId: parts[0].khataId!,
    kind: "bill",
    amount: money(parts.reduce((s, p) => s + p.amount, 0)),
    date: khataDay(at),
    at,
    orderId: o.id,
    orderNo: o.number || undefined,
    outletId: o.outletId ?? "",
  };
}

/** The guest's WhatsApp text. `t` translates (the app's language). */
export function khataMessage(
  t: (s: string, ...a: (string | number)[]) => string,
  o: { name: string; restaurant: string; today: { count: number; amount: number }; due: number; rs: (n: number) => string },
) {
  const first = o.name.trim().split(/\s+/)[0] || o.name;
  const lines = [t("Hello {0},", first)];
  if (o.today.count) lines.push(t("Today {0} went on your khata ({1} bill(s)).", o.rs(o.today.amount), o.today.count));
  lines.push(o.due > 0 ? t("Total due: {0}.", o.rs(o.due)) : o.due < 0 ? t("You have {0} paid in advance.", o.rs(-o.due)) : t("Nothing is due. Thank you!"));
  lines.push(`— ${o.restaurant}`);
  return lines.join("\n");
}

/** Indian mobile for wa.me: 10 digits get 91 in front. Null when it doesn't look like a mobile. */
export function waNumber(phone: string): string | null {
  const d = phone.replace(/\D/g, "");
  if (d.length === 10 && /^[6-9]/.test(d)) return `91${d}`;
  if (d.length === 12 && d.startsWith("91") && /^[6-9]/.test(d.slice(2))) return d;
  return null;
}
