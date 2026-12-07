// The daily report and monthly profit & loss emails: Restropi logo on top, the numbers in tables
// (table layout with inline styles, so it looks the same in Gmail, Outlook and Apple Mail).
import { C, FONT, esc, layout } from "./templates";
import { rs } from "@/lib/report-pdf";
import type { DailyReport, MonthlyReport } from "@/lib/report-calc";

const MODE: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", bank: "Bank" };
const niceDay = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
};
const niceMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
};
/** "6 Dec 2026, 11:24 pm" in India time: when this email was made. */
const madeAt = (t: number) =>
  new Date(t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });

const ROSE = "#b5423a";
const money = (n: number) => esc(rs(n).replace("Rs. ", "₹"));
const minus = (n: number) => (n ? `- ${money(n)}` : money(0));

/** Three big numbers side by side. */
const tiles = (items: { label: string; value: string; color?: string }[]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;border-collapse:separate;border-spacing:0">
  <tr>${items
    .map(
      (t, i) =>
        `<td width="${Math.floor(100 / items.length)}%" style="background:${C.jadeSoft};border-radius:14px;padding:14px 12px;vertical-align:top;${i ? "border-left:6px solid #ffffff" : ""}">
          <div style="font-family:${FONT};font-size:12px;color:${C.muted};line-height:1.3">${esc(t.label)}</div>
          <div style="font-family:${FONT};font-size:17px;font-weight:700;color:${t.color ?? C.jadeDeep};line-height:1.3;margin-top:4px">${t.value}</div>
        </td>`,
    )
    .join("")}</tr></table>`;

const heading = (t: string) => `<div style="font-family:${FONT};font-size:15px;font-weight:700;color:${C.jade};margin:22px 0 8px">${esc(t)}</div>`;

type Line = { label: string; value: string; strong?: boolean; color?: string };
/** label | amount rows in a bordered table */
const sumTable = (lines: Line[]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${C.line};border-radius:12px;border-collapse:separate;border-spacing:0">${lines
    .map(
      (l, i) =>
        `<tr><td style="padding:10px 14px;font-family:${FONT};font-size:14px;color:${l.strong ? C.ink : C.muted};${l.strong ? "font-weight:700;" : ""}${i ? `border-top:1px solid ${C.line}` : ""}">${esc(l.label)}</td><td align="right" style="padding:10px 14px;font-family:${FONT};font-size:14px;white-space:nowrap;color:${l.color ?? C.ink};${l.strong ? "font-weight:700;" : ""}${i ? `border-top:1px solid ${C.line}` : ""}">${l.value}</td></tr>`,
    )
    .join("")}</table>`;

/** a table with a header row; the last column is money (right aligned) */
const listTable = (head: string[], rows: string[][]) => {
  const cell = (v: string, i: number, last: boolean, th: boolean, top: boolean) =>
    `<${th ? "th" : "td"} align="${last ? "right" : "left"}" style="padding:${th ? "8px" : "9px"} 10px;font-family:${FONT};font-size:${th ? "11.5px" : "13.5px"};${th ? `color:${C.muted};font-weight:600;text-transform:uppercase;letter-spacing:.03em;background:${C.canvas};` : `color:${C.ink};`}${last ? "white-space:nowrap;" : ""}vertical-align:top;${top ? `border-top:1px solid ${C.line}` : ""}">${v}</${th ? "th" : "td"}>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${C.line};border-radius:12px;border-collapse:separate;border-spacing:0;overflow:hidden">
  <tr>${head.map((h, i) => cell(esc(h), i, i === head.length - 1, true, false)).join("")}</tr>
  ${rows.map((r) => `<tr>${r.map((v, i) => cell(v, i, i === r.length - 1, false, true)).join("")}</tr>`).join("")}</table>`;
};
const note = (t: string) => `<p style="margin:8px 2px 0;font-family:${FONT};font-size:12.5px;line-height:1.5;color:${C.muted}">${t}</p>`;

const footer = (settings: string) =>
  `Sent by Restropi. The full report is attached as a PDF.<br>To change the time or stop these emails: Settings &rarr; Reports by email${settings ? "" : ""}.`;

/** The email shows only the day's key numbers; everything else is in the attached PDF. */
function dailyBlock(r: DailyReport, multi: boolean) {
  return `${multi ? `<div style="font-family:${FONT};font-size:16px;font-weight:700;color:${C.ink};margin:22px 0 8px">${esc(r.outletName)}</div>` : ""}
  ${sumTable([
    { label: `Total sales (${r.bills} bills)`, value: money(r.sales), strong: true },
    { label: "UPI", value: money(r.methods.upi) },
    { label: "Card", value: money(r.methods.card) },
    { label: "Cash", value: money(r.methods.cash) },
    ...(r.khataGiven ? [{ label: "On khata (to be paid later)", value: money(r.khataGiven) }] : []),
    { label: "Expenses total", value: money(r.spent) },
    { label: "Opening cash (morning)", value: r.opening ? money(r.opening) : `<span style="color:${C.muted}">Not added</span>` },
    { label: "Expected cash in drawer", value: money(r.drawer), strong: true, color: r.drawer < 0 ? ROSE : C.jadeDeep },
  ])}`;
}

export function dailyReportEmail(restaurant: string, day: string, reports: DailyReport[], now = Date.now()) {
  const multi = reports.length > 1;
  const sum = reports.reduce((s, r) => ({ sales: s.sales + r.sales, spent: s.spent + r.spent, drawer: s.drawer + r.drawer, cash: s.cash + r.cash, online: s.online + r.online, bills: s.bills + r.bills }), { sales: 0, spent: 0, drawer: 0, cash: 0, online: 0, bills: 0 });
  const html = layout({
    preheader: `Sales ${rs(sum.sales)} · Cash ${rs(sum.cash)} · Online ${rs(sum.online)} · Expenses ${rs(sum.spent)}`,
    title: "Daily report",
    body:
      `<p style="margin:-4px 0 18px;font-family:${FONT};font-size:14.5px;color:${C.muted}"><b style="color:${C.ink}">${esc(restaurant)}</b> &middot; ${esc(niceDay(day))}${!multi && reports[0]?.outletName ? ` &middot; ${esc(reports[0].outletName)}` : ""}</p>` +
      reports.map((r) => dailyBlock(r, multi)).join("") +
      note(`The full report (sales, money received, khata, every expense, cash drawer, top dishes) is in the attached PDF. Made on ${esc(madeAt(now))}.`),
    footer: footer(""),
  });
  const text = [
    `${restaurant} · Daily report · ${niceDay(day)}`,
    "",
    ...reports.flatMap((r) => [
      ...(multi ? [`— ${r.outletName} —`] : []),
      `Paid bills: ${r.bills}`,
      `Sales: ${rs(r.sales)}`,
      `Cash: ${rs(r.cash)}`,
      `Online (UPI + card): ${rs(r.online)}`,
      `Expenses: ${rs(r.spent)}`,
      `Left after expenses: ${rs(r.left)}`,
      `Opening cash: ${r.opening ? rs(r.opening) : "Not added"}`,
      `Expected cash in drawer: ${rs(r.drawer)}`,
      ...(r.khataGiven || r.khataIn.total ? [`Khata: given ${rs(r.khataGiven)}, paid in ${rs(r.khataIn.total)}`] : []),
      "",
    ]),
    `Made on ${madeAt(now)}. The full report is attached (PDF).`,
  ].join("\n");
  return { subject: `${restaurant} · Daily report · ${niceDay(day)}`, html, text };
}

function monthlyBlock(r: MonthlyReport, multi: boolean) {
  const loss = r.profit < 0;
  return `${multi ? `<div style="font-family:${FONT};font-size:16px;font-weight:700;color:${C.ink};margin:22px 0 8px">${esc(r.outletName)}</div>` : ""}
  ${sumTable([
    { label: `Total sales (${r.bills} bills)`, value: money(r.sales) },
    { label: "Sales without GST", value: money(r.netSales) },
    { label: "UPI + card", value: money(r.online) },
    { label: "Cash", value: money(r.cash) },
    { label: "Expenses total", value: money(r.expenses) },
    { label: loss ? "Loss" : "Profit", value: money(Math.abs(r.profit)), strong: true, color: loss ? ROSE : C.jadeDeep },
  ])}`;
}

export function monthlyReportEmail(restaurant: string, month: string, reports: MonthlyReport[], now = Date.now()) {
  const multi = reports.length > 1;
  const sum = reports.reduce((s, r) => ({ net: s.net + r.netSales, exp: s.exp + r.expenses, profit: s.profit + r.profit }), { net: 0, exp: 0, profit: 0 });
  const html = layout({
    preheader: `${sum.profit < 0 ? "Loss" : "Profit"} ${rs(Math.abs(sum.profit))} · Sales without GST ${rs(sum.net)} · Expenses ${rs(sum.exp)}`,
    title: "Profit & loss",
    body:
      `<p style="margin:-4px 0 18px;font-family:${FONT};font-size:14.5px;color:${C.muted}"><b style="color:${C.ink}">${esc(restaurant)}</b> &middot; ${esc(niceMonth(month))}</p>` +
      reports.map((r) => monthlyBlock(r, multi)).join("") +
      note(`Profit = sales without GST − daily expenses − monthly expenses. The full report with every expense is in the attached PDF. Made on ${esc(madeAt(now))}.`),
    footer: footer(""),
  });
  const text = [
    `${restaurant} · Profit & loss · ${niceMonth(month)}`,
    "",
    ...reports.flatMap((r) => [
      ...(multi ? [`— ${r.outletName} —`] : []),
      `Sales without GST: ${rs(r.netSales)}`,
      `Expenses: ${rs(r.expenses)}`,
      `${r.profit < 0 ? "Loss" : "Profit"}: ${rs(Math.abs(r.profit))}`,
      "",
    ]),
    `Made on ${madeAt(now)}. The full report is attached (PDF).`,
  ].join("\n");
  return { subject: `${restaurant} · Profit & loss · ${niceMonth(month)}`, html, text };
}
