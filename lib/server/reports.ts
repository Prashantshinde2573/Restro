// Emailed reports: the daily report (at the owner's chosen time) and last month's profit & loss
// (on the 1st). Server only — reads with the service role, one restaurant at a time.
import { admin } from "./supabase-admin";
import { FROM_SUPPORT, log, mask } from "./env";
import { sendEmail } from "./resend";
import { dailyReport, istDayRange, istMonthRange, istParts, monthlyReport } from "@/lib/report-calc";
import { dailyPdf, monthlyPdf, rs } from "@/lib/report-pdf";
import type { CashFloat, Category, Expense, MenuItem, Order, Outlet } from "@/lib/types";

export interface ReportSettings {
  email: string;
  dailyOn: boolean;
  /** HH:MM, India time. Before noon = the day before's report; noon or later = that day's. */
  dailyTime: string;
  monthlyOn: boolean;
}
export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,120}\.[^\s@]{2,20}$/;
export const TIME_RE = /^([01]\d|2[0-3]):(00|30)$/;
export const DEFAULTS: ReportSettings = { email: "", dailyOn: false, dailyTime: "00:00", monthlyOn: false };

type Row = { rid: string; email: string | null; daily_on: boolean; daily_time: string; monthly_on: boolean; last_daily: string | null; last_monthly: string | null };
export const toSettings = (r?: Partial<Row> | null): ReportSettings => ({
  email: r?.email ?? "",
  dailyOn: !!r?.daily_on,
  dailyTime: r?.daily_time && TIME_RE.test(r.daily_time) ? r.daily_time : "00:00",
  monthlyOn: !!r?.monthly_on,
});

const DAY = 86_400_000;
const addDay = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const prevMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};
const at = (day: string, hm: string) => Date.parse(`${day}T${hm}:00+05:30`);

/** Which daily report is due at `now` (and since when), for a chosen time. */
export function dailyDue(now: number, time: string): { day: string; sendAt: number } {
  const today = istParts(now).day;
  if (time < "12:00") {
    // e.g. 00:00 → yesterday's report, sent just after midnight
    const sendToday = at(today, time);
    return now >= sendToday ? { day: addDay(today, -1), sendAt: sendToday } : { day: addDay(today, -2), sendAt: sendToday - DAY };
  }
  // e.g. 23:00 → today's report, sent at 11 pm
  const sendToday = at(today, time);
  return now >= sendToday ? { day: today, sendAt: sendToday } : { day: addDay(today, -1), sendAt: sendToday - DAY };
}
/** Last month's profit & loss is due on the 1st at the chosen time. */
export function monthlyDue(now: number, time: string): { month: string; sendAt: number } {
  const p = istParts(now);
  return { month: prevMonth(p.month), sendAt: at(`${p.month}-01`, time) };
}

async function paged<T>(q: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < 100; i++) {
    const { data, error } = await q(i * 1000, i * 1000 + 999);
    if (error) throw new Error(error.message);
    const rows = (data as { id: string; data: Record<string, unknown>; number?: number }[]) ?? [];
    for (const r of rows) out.push({ ...r.data, id: r.id, ...(r.number !== undefined ? { number: r.number } : {}) } as T);
    if (rows.length < 1000) break;
  }
  return out;
}

async function load(rid: string, from: number, to: number, months: string[]) {
  const db = admin();
  const [{ data: rest }, outlets, orders, expenses, menu, categories] = await Promise.all([
    db.from("restaurants").select("name").eq("id", rid).maybeSingle(),
    paged<Outlet>((a, b) => db.from("outlets").select("id, data").eq("rid", rid).order("id").range(a, b)),
    paged<Order>((a, b) => db.from("orders").select("id, data, number").eq("rid", rid).gte("data->>createdAt", new Date(from).toISOString()).lt("data->>createdAt", new Date(to).toISOString()).order("id").range(a, b)),
    paged<Expense>((a, b) => db.from("expenses").select("id, data").eq("rid", rid).in("data->>month", months).order("id").range(a, b)),
    paged<MenuItem>((a, b) => db.from("menu_items").select("id, data").eq("rid", rid).order("id").range(a, b)),
    paged<Category>((a, b) => db.from("categories").select("id, data").eq("rid", rid).order("id").range(a, b)),
  ]);
  const list = outlets.length ? outlets : [{ id: "", name: "" } as Outlet];
  return { name: (rest?.name as string) || "Your restaurant", outlets: list, orders, expenses, menu, categories };
}
const gstOf = (o: Outlet) => (typeof o.gstRate === "number" && o.gstRate >= 0 && o.gstRate < 1 ? o.gstRate : 0.05);
const b64 = (u: Uint8Array) => Buffer.from(u).toString("base64");
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function sendDaily(rid: string, day: string, to: string) {
  const [from, end] = istDayRange(day);
  const d = await load(rid, from, end, [day.slice(0, 7)]);
  const floats = await paged<CashFloat>((a, b) => admin().from("cash_floats").select("id, data").eq("rid", rid).eq("data->>date", day).order("id").range(a, b));
  const openingOf = (outletId: string) => floats.find((f) => f.outletId === outletId)?.amount ?? 0;
  const reports = d.outlets.map((o) => dailyReport({ orders: d.orders, expenses: d.expenses, menu: d.menu, categories: d.categories, outletId: o.id, outletName: d.outlets.length > 1 ? o.name : "", gst: gstOf(o), day, opening: openingOf(o.id) }));
  const pdf = await dailyPdf(d.name, reports);
  const sum = reports.reduce((s, r) => ({ sales: s.sales + r.sales, cash: s.cash + r.cash, online: s.online + r.online, spent: s.spent + r.spent, bills: s.bills + r.bills, opening: s.opening + r.opening, drawer: s.drawer + r.drawer }), { sales: 0, cash: 0, online: 0, spent: 0, bills: 0, opening: 0, drawer: 0 });
  const lines: [string, string][] = [["Paid bills", String(sum.bills)], ["Sales", rs(sum.sales)], ["Cash", rs(sum.cash)], ["Online (UPI + card)", rs(sum.online)], ["Expenses", rs(sum.spent)], ["Left after expenses", rs(sum.sales - sum.spent)], ...(sum.opening ? ([["Opening cash", rs(sum.opening)]] as [string, string][]) : []), ["Should be in the drawer", rs(sum.drawer)]];
  const text = `${d.name} · daily report for ${day}\n\n${lines.map(([a, b]) => `${a}: ${b}`).join("\n")}\n\nThe full report is attached (PDF).`;
  const html = `<div style="font-family:Arial,sans-serif;color:#16201C"><p style="color:#0E7A5F;font-weight:bold">${esc(d.name)}</p><h2 style="margin:0 0 12px">Daily report · ${day}</h2><table cellpadding="6" style="border-collapse:collapse">${lines.map(([a, b]) => `<tr><td style="color:#56635D">${a}</td><td style="font-weight:bold;text-align:right">${esc(b)}</td></tr>`).join("")}</table><p>The full report is attached (PDF).</p><p style="color:#8A958F;font-size:12px">Sent by Restropi. Change the time or turn this off in Settings → Reports by email.</p></div>`;
  return sendEmail({ from: FROM_SUPPORT, to, subject: `${d.name} · Daily report ${day}`, html, text, tag: "daily_report", attachments: [{ filename: `Restropi-daily-${day}.pdf`, content: b64(pdf) }] });
}

export async function sendMonthly(rid: string, month: string, to: string) {
  const [from, end] = istMonthRange(month);
  const d = await load(rid, from, end, [month]);
  const reports = d.outlets.map((o) => monthlyReport({ orders: d.orders, expenses: d.expenses, outletId: o.id, outletName: d.outlets.length > 1 ? o.name : "", gst: gstOf(o), month }));
  const pdf = await monthlyPdf(d.name, reports);
  const sum = reports.reduce((s, r) => ({ net: s.net + r.netSales, exp: s.exp + r.expenses, profit: s.profit + r.profit }), { net: 0, exp: 0, profit: 0 });
  const lines: [string, string][] = [["Sales without GST", rs(sum.net)], ["Expenses", rs(sum.exp)], [sum.profit < 0 ? "Loss" : "Profit", rs(Math.abs(sum.profit))]];
  const text = `${d.name} · profit & loss for ${month}\n\n${lines.map(([a, b]) => `${a}: ${b}`).join("\n")}\n\nThe full report is attached (PDF).`;
  const html = `<div style="font-family:Arial,sans-serif;color:#16201C"><p style="color:#0E7A5F;font-weight:bold">${esc(d.name)}</p><h2 style="margin:0 0 12px">Profit &amp; loss · ${month}</h2><table cellpadding="6" style="border-collapse:collapse">${lines.map(([a, b]) => `<tr><td style="color:#56635D">${a}</td><td style="font-weight:bold;text-align:right">${esc(b)}</td></tr>`).join("")}</table><p>The full report with every expense is attached (PDF).</p><p style="color:#8A958F;font-size:12px">Sent by Restropi. Turn this off in Settings → Reports by email.</p></div>`;
  return sendEmail({ from: FROM_SUPPORT, to, subject: `${d.name} · Profit & loss ${month}`, html, text, tag: "monthly_report", attachments: [{ filename: `Restropi-profit-loss-${month}.pdf`, content: b64(pdf) }] });
}

/** Every 15 minutes: send what is due. Each report goes once (last_daily / last_monthly). */
export async function runScheduledReports(now = Date.now()) {
  const db = admin();
  const { data, error } = await db.from("report_settings").select("rid, email, daily_on, daily_time, monthly_on, last_daily, last_monthly").or("daily_on.eq.true,monthly_on.eq.true");
  if (error) throw new Error(error.message);
  const rows = (data as Row[]) ?? [];
  const { data: active } = await db.from("restaurants").select("id, status, renews_at, grace_until, trial_until").in("id", rows.map((r) => r.rid));
  const live = new Set(((active as { id: string; status: string; renews_at: string; grace_until: string | null; trial_until: string | null }[]) ?? []).filter((r) => r.status === "active" && (Date.parse(r.renews_at) > now || (r.grace_until && Date.parse(r.grace_until) > now) || (r.trial_until && Date.parse(r.trial_until) > now))).map((r) => r.id));
  let daily = 0, monthly = 0, failed = 0;
  for (const r of rows.slice(0, 200)) {
    const s = toSettings(r);
    if (!live.has(r.rid) || !EMAIL_RE.test(s.email)) continue;
    try {
      if (s.dailyOn) {
        const due = dailyDue(now, s.dailyTime);
        // not twice, and not an old one if the server was down for more than a day
        if (now >= due.sendAt && now - due.sendAt < DAY && (r.last_daily ?? "") < due.day) {
          await db.from("report_settings").update({ last_daily: due.day }).eq("rid", r.rid);
          const res = await sendDaily(r.rid, due.day, s.email);
          if (res.ok) daily++;
          else { failed++; await db.from("report_settings").update({ last_daily: r.last_daily }).eq("rid", r.rid); }
        }
      }
      if (s.monthlyOn) {
        const due = monthlyDue(now, s.dailyTime);
        if (now >= due.sendAt && now - due.sendAt < 7 * DAY && (r.last_monthly ?? "") < due.month) {
          await db.from("report_settings").update({ last_monthly: due.month }).eq("rid", r.rid);
          const res = await sendMonthly(r.rid, due.month, s.email);
          if (res.ok) monthly++;
          else { failed++; await db.from("report_settings").update({ last_monthly: r.last_monthly }).eq("rid", r.rid); }
        }
      }
    } catch (e) {
      failed++;
      log("reports.failed", { reason: (e as Error).message.slice(0, 160), to: mask(s.email) });
    }
  }
  return { checked: rows.length, daily, monthly, failed };
}
