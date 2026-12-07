"use client";

import { L } from "@/lib/i18n";
// Owner's report builder: pick what goes in, filter it, then get a designed PDF
// (the browser's print box saves it) or one Excel file with the same sections.
import clsx from "clsx";
import { asDate, xlsxBlob, type XCell } from "@/lib/xlsx";
import { Check, FileSpreadsheet, FileText } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button, Sheet, inputCls } from "./ui";
import { useToast } from "./toast";
import { billOf, methodLabel, paymentsText } from "@/lib/live";
import { DAY_MS, byMethod, live, paidAmount, startOfDay, taxSplit, topDishes } from "@/lib/stats";
import { halfGstLabel, inr } from "@/lib/format";
import type { CashFloat, Category, Expense, KhataAccount, KhataEntry, MenuItem, Order, PayMethod } from "@/lib/types";
import type { Attendance, PayEntry, StaffPay } from "@/lib/payroll-math";
import { daysBetween, drawerDays, expensesIn, isoDay, khataByGuest, monthsBetween, salaryRows } from "@/lib/report-extras";
import { monthLabel } from "@/lib/payroll-math";
import { staffCashOut } from "@/lib/expenses-math";

export type SectionId = "summary" | "days" | "methods" | "gst" | "items" | "categories" | "staff" | "types" | "discounts" | "cancelled" | "bills" | "expenses" | "drawer" | "khata" | "salary";
type Need = "pl" | "khata" | "payroll";
export const SECTIONS: { id: SectionId; label: string; hint: string; need?: Need }[] = [
  { id: "summary", label: "Summary", hint: "Sales, bills, average bill, GST" },
  { id: "days", label: "Sales by day", hint: "Date, day, bills, taxable, CGST, SGST, total" },
  { id: "methods", label: "Money received", hint: "Cash, UPI, card, khata" },
  { id: "gst", label: "GST summary", hint: "Taxable value and CGST / SGST" },
  { id: "items", label: "Item-wise sales", hint: "Every dish: qty and sales" },
  { id: "categories", label: "Sales by category", hint: "Starters, mains, drinks…" },
  { id: "staff", label: "Staff-wise sales", hint: "Bills and sales per person" },
  { id: "types", label: "Dine-in, counter, delivery, QR", hint: "Where orders came from" },
  { id: "discounts", label: "Discounts given", hint: "Bills paid below the bill amount" },
  { id: "cancelled", label: "Cancelled orders", hint: "What was cancelled and its value" },
  { id: "bills", label: "All bills", hint: "Every bill, one line each" },
  { id: "expenses", label: "Expenses", hint: "Every expense, and totals by category", need: "pl" },
  { id: "drawer", label: "Cash drawer by day", hint: "Morning change, cash in and out, what should be in the drawer", need: "pl" },
  { id: "khata", label: "Khata", hint: "Each guest: put on khata, paid, due now", need: "khata" },
  { id: "salary", label: "Staff salary", hint: "Each person, each month: days, salary, advance, paid, due", need: "payroll" },
];

/** Data for the sections beyond sales; a section shows only when its data is given (plan and permission). */
export interface BuilderExtra {
  outletId: string;
  expenses?: Expense[];
  floats?: CashFloat[];
  khata?: { accounts: KhataAccount[]; entries: KhataEntry[] };
  /** outlets in the restaurant: staff cash pay counts in an outlet only when the person works only there */
  outletCount?: number;
  payroll?: { people: { id: string; name: string; outletIds?: string[] }[]; pays: StaffPay[]; attendance: Attendance[]; entries: PayEntry[] };
}
const DEFAULT: SectionId[] = ["summary", "days", "methods", "gst", "items", "categories"];
const SAVE = "restropi.reportSections";

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const r2 = (n: number) => Math.round(n * 100) / 100;
const dateText = (t: number) => {
  const d = new Date(t);
  return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
};
const dayName = (t: number) => new Date(t).toLocaleDateString("en-IN", { weekday: "short" });
const typeLabel = (o: Order) => (o.channel === "qr" ? "QR (guest phone)" : o.type === "dine-in" ? "Dine-in" : o.type === "delivery" ? "Delivery" : "Counter / takeaway");

export function ReportBuilder({
  open,
  onClose,
  orders,
  from,
  end,
  rangeText,
  business,
  outletName,
  menu,
  cats,
  extra,
  only,
  title,
}: {
  extra?: BuilderExtra;
  /** show just these sections (e.g. the Khata screen's own report) */
  only?: SectionId[];
  title?: string;
  open: boolean;
  onClose: () => void;
  orders: Order[]; // already the date range and outlet
  from: number;
  end: number;
  rangeText: string;
  business: string;
  outletName: string;
  menu: MenuItem[];
  cats: Category[];
}) {
  const toast = useToast();
  const allowed = (n?: Need) => !n || (n === "pl" ? !!extra?.expenses : n === "khata" ? !!extra?.khata : !!extra?.payroll);
  const sections = SECTIONS.filter((x) => allowed(x.need) && (!only || only.includes(x.id)));
  const [sel0, setSel] = useState<SectionId[]>(only ?? DEFAULT);
  const sel = only ? sections.map((x) => x.id) : sel0.filter((id) => sections.some((x) => x.id === id));
  const [method, setMethod] = useState<"all" | PayMethod>("all");
  const [kind, setKind] = useState<"all" | "dine-in" | "takeaway" | "delivery" | "qr">("all");
  const [staff, setStaff] = useState("all");
  useEffect(() => {
    if (only) return;
    try {
      const raw = localStorage.getItem(SAVE);
      if (raw) setSel((JSON.parse(raw) as SectionId[]).filter((x) => SECTIONS.some((s) => s.id === x)));
    } catch {}
  }, [only]);
  const toggle = (id: SectionId) => {
    const next = sel0.includes(id) ? sel0.filter((x) => x !== id) : SECTIONS.map((s) => s.id).filter((x) => x === id || sel0.includes(x));
    setSel(next);
    try {
      localStorage.setItem(SAVE, JSON.stringify(next));
    } catch {}
  };

  const people = useMemo(() => [...new Set(orders.map((o) => o.staff).filter(Boolean))].sort(), [orders]);
  const list = useMemo(
    () =>
      orders.filter(
        (o) =>
          (staff === "all" || o.staff === staff) &&
          (kind === "all" || (kind === "qr" ? o.channel === "qr" : o.type === kind && o.channel !== "qr")) &&
          (method === "all" || (o.payments ?? []).some((p) => p.method === method)),
      ),
    [orders, staff, kind, method],
  );
  const filterText = [method !== "all" && `Paid by ${methodLabel[method]}`, kind !== "all" && (kind === "qr" ? "QR orders" : kind === "dine-in" ? "Dine-in" : kind === "delivery" ? "Delivery" : "Counter / takeaway"), staff !== "all" && `Staff: ${staff}`]
    .filter(Boolean)
    .join(" · ");

  // ---------- the numbers ----------
  const data = useMemo(() => {
    const paidList = live(list).filter((o) => o.status === "paid");
    const splits = paidList.map(taxSplit);
    const sales = r2(splits.reduce((s, x) => s + x.total, 0));
    const gst = r2(splits.reduce((s, x) => s + x.gst, 0));
    const taxable = r2(splits.reduce((s, x) => s + x.taxable, 0));
    const cgst = r2(splits.reduce((s, x) => s + x.cgst, 0));
    const sgst = r2(splits.reduce((s, x) => s + x.sgst, 0));
    const days = Math.max(1, Math.round((startOfDay(end) - startOfDay(from)) / DAY_MS) + 1);
    const dayRows = Array.from({ length: days }, (_, i) => {
      const d0 = startOfDay(from) + i * DAY_MS;
      const l = paidList.filter((o) => {
        const t = new Date(o.createdAt).getTime();
        return t >= d0 && t < d0 + DAY_MS;
      });
      const sp = l.map(taxSplit);
      return { d0, bills: l.length, taxable: r2(sp.reduce((s, x) => s + x.taxable, 0)), cgst: r2(sp.reduce((s, x) => s + x.cgst, 0)), sgst: r2(sp.reduce((s, x) => s + x.sgst, 0)), total: r2(sp.reduce((s, x) => s + x.total, 0)) };
    });
    // same rule as everywhere else: a bill without recorded payments counts as its method (or cash)
    const methods: Record<PayMethod, number> = byMethod(paidList);
    const catOf = new Map(menu.map((m) => [m.id, m.categoryId]));
    const catName = (id?: string) => cats.find((c) => c.id === id)?.name || "Other";
    const items = topDishes(paidList, 10000).map((d) => ({ ...d, cat: catName(catOf.get(d.id)) }));
    const catMap = new Map<string, { qty: number; sales: number }>();
    items.forEach((d) => {
      const c = catMap.get(d.cat) ?? { qty: 0, sales: 0 };
      c.qty += d.qty;
      c.sales += d.sales;
      catMap.set(d.cat, c);
    });
    const categories = [...catMap.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.sales - a.sales);
    const staffMap = new Map<string, { bills: number; sales: number }>();
    paidList.forEach((o) => {
      const k = o.staff || "—";
      const c = staffMap.get(k) ?? { bills: 0, sales: 0 };
      c.bills++;
      c.sales += paidAmount(o);
      staffMap.set(k, c);
    });
    const staffRows = [...staffMap.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.sales - a.sales);
    const typeMap = new Map<string, { bills: number; sales: number }>();
    paidList.forEach((o) => {
      const k = typeLabel(o);
      const c = typeMap.get(k) ?? { bills: 0, sales: 0 };
      c.bills++;
      c.sales += paidAmount(o);
      typeMap.set(k, c);
    });
    const types = [...typeMap.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.sales - a.sales);
    const discounts = paidList
      .map((o) => ({ o, bill: billOf(o), paid: paidAmount(o) }))
      .filter((x) => x.bill - x.paid >= 1)
      .map((x) => ({ ...x, off: x.bill - x.paid, why: (x.o.discounts ?? []).map((d) => d.label).join(", ") || "Discount" }));
    const cancelled = list.filter((o) => o.status === "cancelled");
    const open = live(list).filter((o) => o.status !== "paid");
    return { paidList, sales, gst, taxable, cgst, sgst, dayRows, methods, items, categories, staffRows, types, discounts, cancelled, open, avg: paidList.length ? Math.round(sales / paidList.length) : 0 };
  }, [list, from, end, menu, cats]);

  // ---------- the extra sections ----------
  const ex = useMemo(() => {
    const f = isoDay(from), t = isoDay(end);
    const days = daysBetween(f, t);
    const outletId = extra?.outletId ?? "";
    return {
      days,
      exp: extra?.expenses ? expensesIn(extra.expenses, outletId, f, t) : null,
      drawer: extra?.expenses ? drawerDays(data.paidList, extra.expenses, extra.floats ?? [], extra.khata?.entries ?? [], outletId, days, (d) => (extra.payroll ? staffCashOut(extra.payroll.entries, extra.payroll.people, outletId, extra.outletCount ?? 1, d) : 0)) : [],
      khata: extra?.khata ? khataByGuest(extra.khata.accounts, extra.khata.entries, outletId, f, t) : [],
      salary: extra?.payroll ? salaryRows(extra.payroll.people, extra.payroll.pays, extra.payroll.attendance, extra.payroll.entries, monthsBetween(f, t)) : [],
    };
  }, [extra, from, end, data.paidList]);
  const MODE: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", bank: "Bank" };
  const sum = <T,>(l: T[], f: (x: T) => number) => Math.round(l.reduce((a, x) => a + f(x), 0) * 100) / 100;

  // ---------- PDF ----------
  const pdf = () => {
    const w = window.open("", "_blank");
    if (!w) return toast(L("Allow pop-ups to save the PDF"));
    const has = (id: SectionId) => sel.includes(id);
    const money = (n: number) => esc(inr(Math.round(n)));
    const table = (head: string[], rows: (string | number)[][], foot?: (string | number)[], numFrom = 1) =>
      `<table><thead><tr>${head.map((h, i) => `<th class="${i >= numFrom ? "n" : ""}">${esc(h)}</th>`).join("")}</tr></thead><tbody>${
        rows.length ? rows.map((r) => `<tr>${r.map((c, i) => `<td class="${i >= numFrom ? "n" : ""}">${typeof c === "string" ? c : esc(c)}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${head.length}" class="none">Nothing in this period.</td></tr>`
      }</tbody>${foot ? `<tfoot><tr>${foot.map((c, i) => `<td class="${i >= numFrom ? "n" : ""}">${typeof c === "string" ? c : esc(c)}</td>`).join("")}</tr></tfoot>` : ""}</table>`;
    const sec = (title: string, body: string) => `<section><h2>${esc(title)}</h2>${body}</section>`;
    const mt = data.methods.upi + data.methods.cash + data.methods.card + data.methods.khata;
    const parts: string[] = [];
    if (has("summary"))
      parts.push(`<div class="kpis">
        <div><span>Sales (with GST)</span><b>${money(data.sales)}</b></div>
        <div><span>Paid bills</span><b>${data.paidList.length}</b></div>
        <div><span>Average bill</span><b>${data.avg ? money(data.avg) : "—"}</b></div>
        <div><span>GST collected</span><b>${money(data.gst)}</b></div>
      </div>
      ${data.open.length ? `<p class="note">${data.open.length} bill${data.open.length > 1 ? "s" : ""} not paid yet in this period (${money(data.open.reduce((s, o) => s + billOf(o), 0))}).</p>` : ""}`);
    if (has("days"))
      parts.push(
        sec(
          "Sales by day",
          table(
            ["Date", "Day", "Bills", "Taxable", `CGST ${halfGstLabel()}`, `SGST ${halfGstLabel()}`, "Total"],
            data.dayRows.map((d) => [dateText(d.d0), dayName(d.d0), d.bills, money(d.taxable), money(d.cgst), money(d.sgst), `<b>${money(d.total)}</b>`]),
            ["<b>Total</b>", "", data.paidList.length, money(data.taxable), money(data.cgst), money(data.sgst), `<b>${money(data.sales)}</b>`],
            2,
          ),
        ),
      );
    if (has("methods"))
      parts.push(
        sec(
          "Money received",
          table(
            ["Method", "Bills", "Amount", "Share"],
            (["cash", "upi", "card", "khata"] as const)
              .filter((m) => m !== "khata" || data.methods.khata > 0)
              .map((m) => [methodLabel[m], data.paidList.filter((o) => (o.payments?.length ? o.payments.some((p) => p.method === m) : (o.payment ?? "cash") === m)).length, money(data.methods[m]), `${mt ? Math.round((data.methods[m] / mt) * 100) : 0}%`]),
            ["<b>Total</b>", data.paidList.length, `<b>${money(mt)}</b>`, ""],
          ),
        ),
      );
    if (has("gst"))
      parts.push(
        sec(
          "GST summary",
          table(["", "Amount"], [["Taxable value", money(data.taxable)], [`CGST ${halfGstLabel()}`, money(data.cgst)], [`SGST ${halfGstLabel()}`, money(data.sgst)], ["Total GST", money(data.gst)]], ["<b>Total with GST</b>", `<b>${money(data.sales)}</b>`]),
        ),
      );
    if (has("items")) parts.push(sec("Item-wise sales", table(["Dish", "Category", "Qty", "Sales (before GST)"], data.items.map((d) => [esc(d.name), esc(d.cat), d.qty, money(d.sales)]), ["<b>Total</b>", "", sum(data.items, (d) => d.qty), `<b>${money(sum(data.items, (d) => d.sales))}</b>`], 2)));
    if (has("categories")) parts.push(sec("Sales by category", table(["Category", "Qty", "Sales (before GST)"], data.categories.map((c) => [esc(c.name), c.qty, money(c.sales)]), ["<b>Total</b>", sum(data.categories, (c) => c.qty), `<b>${money(sum(data.categories, (c) => c.sales))}</b>`])));
    if (has("staff")) parts.push(sec("Staff-wise sales", table(["Person", "Bills", "Sales"], data.staffRows.map((s) => [esc(s.name), s.bills, money(s.sales)]), ["<b>Total</b>", sum(data.staffRows, (x) => x.bills), `<b>${money(sum(data.staffRows, (x) => x.sales))}</b>`])));
    if (has("types")) parts.push(sec("Where orders came from", table(["Type", "Bills", "Sales"], data.types.map((t) => [esc(t.name), t.bills, money(t.sales)]), ["<b>Total</b>", sum(data.types, (x) => x.bills), `<b>${money(sum(data.types, (x) => x.sales))}</b>`])));
    if (has("discounts"))
      parts.push(
        sec(
          "Discounts given",
          table(["Bill", "Date", "Staff", "For", "Bill amount", "Paid", "Discount"], data.discounts.map((x) => [`#${x.o.number}`, dateText(new Date(x.o.createdAt).getTime()), esc(x.o.staff), esc(x.why), money(x.bill), money(x.paid), `<b>${money(x.off)}</b>`]), data.discounts.length ? ["<b>Total</b>", "", "", "", "", "", `<b>${money(data.discounts.reduce((s, x) => s + x.off, 0))}</b>`] : undefined, 4),
        ),
      );
    if (has("cancelled"))
      parts.push(
        sec(
          "Cancelled orders",
          table(["Order", "Date", "Where", "Items", "Value"], data.cancelled.map((o) => [`#${o.number}`, dateText(new Date(o.createdAt).getTime()), esc(o.tableName ? `Table ${o.tableName}` : typeLabel(o)), esc(o.lines.map((l) => `${l.qty} ${l.name}`).join(", ")), money(billOf(o))]), undefined, 4),
        ),
      );
    if (has("bills"))
      parts.push(
        sec(
          "All bills",
          table(
            ["Bill", "Date", "Time", "Where", "Staff", "Paid by", "Total"],
            data.paidList.map((o) => {
              const t = new Date(o.createdAt);
              return [`#${o.number}`, dateText(t.getTime()), t.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }), esc(o.tableName ? `Table ${o.tableName}` : typeLabel(o)), esc(o.staff), esc(paymentsText(o.payments)), money(paidAmount(o))];
            }),
            ["<b>Total</b>", "", "", "", "", "", `<b>${money(data.sales)}</b>`],
            6,
          ),
        ),
      );
    const dmy = (d: string) => `${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(0, 4)}`;
    if (has("expenses") && ex.exp)
      parts.push(
        sec(
          "Expenses",
          table(
            ["Date", "Type", "What for", "Paid by", "Note", "Added by", "Amount"],
            ex.exp.rows.map((e) => [e.kind === "daily" ? dmy(e.date!) : esc(monthLabel(e.month)), e.kind === "daily" ? "Daily" : "Monthly", esc(e.category), MODE[e.mode] ?? esc(e.mode), esc(e.note ?? ""), esc(e.by), money(e.amount)]),
            ["<b>Total</b>", "", "", "", "", "", `<b>${money(ex.exp.total)}</b>`],
            6,
          ) +
            `<div style="height:10px"></div>` +
            table(["By category", "Amount"], ex.exp.byCategory.map((c) => [esc(c.category), money(c.amount)]), ["<b>Total</b>", `<b>${money(ex.exp.total)}</b>`]),
        ),
      );
    if (has("drawer") && ex.drawer.length)
      parts.push(
        sec(
          "Cash drawer by day",
          table(
            ["Date", "Opening cash", "+ Cash sales", "+ Khata cash", "− Cash expenses", "− Cash paid out", "Expected in drawer"],
            ex.drawer.map((d) => [dmy(d.day), money(d.opening), money(d.cashBills), money(d.khataCash), money(d.cashSpent), money(d.paidOut), `<b>${money(d.drawer)}</b>`]),
            undefined,
            1,
          ) + `<p class="note">Each day on its own: the morning change is what was put in the drawer that morning. Khata cash is money paid into khata in cash; it is not sales. Cash paid out is staff salary or advance paid in cash. UPI and card never go in the drawer.</p>`,
        ),
      );
    if (has("khata") && extra?.khata)
      parts.push(
        sec(
          "Khata",
          table(
            ["Guest", "Mobile", "Put on khata", "Paid in", "Due now"],
            ex.khata.map((k) => [esc(k.name) + (k.closed ? " (closed)" : ""), esc(k.phone), money(k.given), money(k.paid), `<b>${money(k.due)}</b>`]),
            ["<b>Total</b>", "", `<b>${money(sum(ex.khata, (k) => k.given))}</b>`, `<b>${money(sum(ex.khata, (k) => k.paid))}</b>`, `<b>${money(sum(ex.khata, (k) => Math.max(0, k.due)))}</b>`],
            2,
          ) + `<p class="note">Put on khata and Paid in are for this period. Due now is what each guest owes today, from all their bills and payments.</p>`,
        ),
      );
    if (has("salary") && extra?.payroll)
      parts.push(
        sec(
          "Staff salary",
          table(
            ["Month", "Person", "Days worked", "Salary", "OT + bonus", "Fine + advance", "To pay", "Paid", "Due"],
            ex.salary.map((r) => [esc(monthLabel(r.month)) + (r.inProgress ? " (so far)" : ""), esc(r.name), r.worked, money(r.base), money(r.ot + r.bonus), money(r.fine + r.advance), money(r.net), money(r.paid), `<b>${money(r.due)}</b>`]),
            ["<b>Total</b>", "", "", money(sum(ex.salary, (r) => r.base)), money(sum(ex.salary, (r) => r.ot + r.bonus)), money(sum(ex.salary, (r) => r.fine + r.advance)), money(sum(ex.salary, (r) => r.net)), money(sum(ex.salary, (r) => r.paid)), `<b>${money(sum(ex.salary, (r) => r.due))}</b>`],
            2,
          ) + `<p class="note">Salary is for whole months. To pay = salary + overtime + bonus − fine − advance. Due = to pay − already paid.</p>`,
        ),
      );
    const logo = `${window.location.origin}/brand/restropi-logo-dark.png`;
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(business)} · Report · ${esc(rangeText)}</title><style>
      @page{size:A4;margin:14mm 12mm 16mm}
      *{box-sizing:border-box}
      body{font-family:"Segoe UI",system-ui,-apple-system,Roboto,sans-serif;color:#17201c;margin:0;font-size:12.5px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .wrap{max-width:780px;margin:0 auto;padding:28px 24px}
      header{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:16px;border-bottom:3px solid #0f7a55}
      header h1{font-size:24px;margin:0;letter-spacing:-.01em}
      header .sub{color:#5d6863;margin-top:4px;font-size:13px}
      header .meta{text-align:right;color:#5d6863;font-size:11.5px;line-height:1.6}
      header img{height:22px;display:block;margin:0 0 6px auto}
      .period{display:inline-block;margin-top:10px;background:#e8f4ee;color:#0b5e41;font-weight:600;border-radius:999px;padding:4px 12px;font-size:12px}
      .filters{margin-top:6px;color:#8a5a00;font-size:12px}
      .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:20px 0 6px}
      .kpis div{background:#e2f1eb;border-radius:12px;padding:12px 14px}
      .kpis span{display:block;color:#2f6b57;font-size:11px;text-transform:uppercase;letter-spacing:.05em}
      .kpis b{display:block;font-size:20px;margin-top:4px;color:#095442;font-variant-numeric:tabular-nums}
      .note{color:#8a5a00;font-size:12px;margin:8px 0 0}
      section{margin-top:22px;break-inside:auto}
      h2{font-size:13px;margin:0 0 8px;color:#0b5e41;text-transform:uppercase;letter-spacing:.06em}
      table{width:100%;border-collapse:collapse}
      thead th{text-align:left;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:#5d6863;font-weight:600;padding:7px 8px;border-bottom:1.5px solid #cfd6d2;background:#f8faf9}
      tbody td{padding:6.5px 8px;border-bottom:1px solid #edf0ee;vertical-align:top}
      tbody tr:nth-child(even) td{background:#fbfcfb}
      tfoot td{padding:8px;border-top:1.5px solid #17201c;font-weight:600;background:#f4f6f5}
      .n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
      .none{color:#8b938f;text-align:center;padding:14px}
      .bar{display:inline-block;width:70px;height:6px;background:#edf0ee;border-radius:9px;overflow:hidden;vertical-align:middle}.bar i{display:block;height:100%;background:#0f7a55;border-radius:9px}
      tr{break-inside:avoid}
      footer{margin-top:28px;padding-top:10px;border-top:1px solid #e3e7e5;color:#8b938f;font-size:10.5px;display:flex;justify-content:space-between}
      @media print{.wrap{padding:0}}
    </style></head><body><div class="wrap">
      <header>
        <div>
          <h1>${esc(business || "Your restaurant")}</h1>
          <div class="sub">${esc(outletName)} · Report</div>
          <div class="period">${esc(rangeText)}</div>
          ${filterText ? `<div class="filters">Filtered: ${esc(filterText)}</div>` : ""}
        </div>
        <div class="meta"><img src="${logo}" alt="Restropi">Made ${esc(new Date().toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }))}</div>
      </header>
      ${parts.join("") || '<p class="none">Pick at least one section.</p>'}
      <footer><span>${esc(business)} · ${esc(outletName)}</span><span>Made with Restropi</span></footer>
      <script>window.onload=function(){setTimeout(function(){window.print()},350)}</script>
    </div></body></html>`);
    w.document.close();
  };

  // ---------- Excel: the same sections stacked in one file ----------
  const excel = () => {
    const has = (id: SectionId) => sel.includes(id);
    const rows: XCell[][] = [[`Sales report - ${business}${outletName ? ` (${outletName})` : ""}`], ["From", asDate(from), "To", asDate(end)], ...(filterText ? [["Filtered", filterText]] : []), []];
    const add = (title: string, head: string[], body: XCell[][]) => rows.push([title], head, ...body, []);
    if (has("summary")) add("Summary", ["", "Value"], [["Sales with GST (Rs)", data.sales], ["Paid bills", data.paidList.length], ["Average bill (Rs)", data.avg], ["GST collected (Rs)", data.gst]]);
    if (has("days")) add("Sales by day", ["Date", "Day", "Bills", "Taxable (Rs)", `CGST ${halfGstLabel()} (Rs)`, `SGST ${halfGstLabel()} (Rs)`, "Total (Rs)"], [...data.dayRows.map((d) => [asDate(d.d0), dayName(d.d0), d.bills, d.taxable, d.cgst, d.sgst, d.total]), ["Total", "", data.paidList.length, data.taxable, data.cgst, data.sgst, data.sales]]);
    if (has("methods")) add("Money received", ["Method", "Bills", "Amount (Rs)"], [...(["cash", "upi", "card", "khata"] as const).filter((m) => m !== "khata" || data.methods.khata > 0).map((m) => [methodLabel[m], data.paidList.filter((o) => (o.payments?.length ? o.payments.some((p) => p.method === m) : (o.payment ?? "cash") === m)).length, data.methods[m]] as XCell[]), ["Total", data.paidList.length, data.methods.cash + data.methods.upi + data.methods.card + data.methods.khata]]);
    if (has("gst")) add("GST summary", ["", "Amount (Rs)"], [["Taxable value", data.taxable], [`CGST ${halfGstLabel()}`, data.cgst], [`SGST ${halfGstLabel()}`, data.sgst], ["Total GST", data.gst], ["Total with GST", data.sales]]);
    if (has("items")) add("Item-wise sales", ["Dish", "Category", "Qty", "Sales before GST (Rs)"], data.items.map((d) => [d.name, d.cat, d.qty, d.sales]));
    if (has("categories")) add("Sales by category", ["Category", "Qty", "Sales before GST (Rs)"], data.categories.map((c) => [c.name, c.qty, c.sales]));
    if (has("staff")) add("Staff-wise sales", ["Person", "Bills", "Sales (Rs)"], data.staffRows.map((s) => [s.name, s.bills, s.sales]));
    if (has("types")) add("Where orders came from", ["Type", "Bills", "Sales (Rs)"], data.types.map((t) => [t.name, t.bills, t.sales]));
    if (has("discounts")) add("Discounts given", ["Bill", "Date", "Staff", "For", "Bill amount (Rs)", "Paid (Rs)", "Discount (Rs)"], data.discounts.map((x) => [x.o.number, asDate(new Date(x.o.createdAt).getTime()), x.o.staff, x.why, x.bill, x.paid, x.off]));
    if (has("cancelled")) add("Cancelled orders", ["Order", "Date", "Where", "Items", "Value (Rs)"], data.cancelled.map((o) => [o.number, asDate(new Date(o.createdAt).getTime()), o.tableName ?? typeLabel(o), o.lines.map((l) => `${l.qty} x ${l.name}`).join("; "), billOf(o)]));
    if (has("bills")) add("All bills", ["Bill", "Date", "Time", "Where", "Staff", "Paid by", "Total (Rs)"], data.paidList.map((o) => { const t = new Date(o.createdAt); return [o.number, asDate(t.getTime()), t.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }), o.tableName ?? typeLabel(o), o.staff, paymentsText(o.payments).replace(/₹/g, "Rs "), paidAmount(o)]; }));
    if (has("expenses") && ex.exp) {
      add("Expenses", ["Date / month", "Type", "What for", "Paid by", "Note", "Added by", "Amount (Rs)"], [...ex.exp.rows.map((e) => [e.kind === "daily" ? e.date! : e.month, e.kind === "daily" ? "Daily" : "Monthly", e.category, MODE[e.mode] ?? e.mode, e.note ?? "", e.by, e.amount] as XCell[]), ["Total", "", "", "", "", "", ex.exp.total]]);
      add("Expenses by category", ["Category", "Amount (Rs)"], [...ex.exp.byCategory.map((c) => [c.category, c.amount] as XCell[]), ["Total", ex.exp.total]]);
    }
    if (has("drawer") && ex.drawer.length) add("Cash drawer by day", ["Date", "Opening cash (Rs)", "Cash sales (Rs)", "Khata cash (Rs)", "Cash expenses (Rs)", "Cash paid out (Rs)", "Expected in drawer (Rs)"], ex.drawer.map((d) => [d.day, d.opening, d.cashBills, d.khataCash, d.cashSpent, d.paidOut, d.drawer]));
    if (has("khata") && extra?.khata) add("Khata", ["Guest", "Mobile", "Put on khata (Rs)", "Paid in (Rs)", "Due now (Rs)"], [...ex.khata.map((k) => [k.name, k.phone, k.given, k.paid, k.due] as XCell[]), ["Total", "", sum(ex.khata, (k) => k.given), sum(ex.khata, (k) => k.paid), sum(ex.khata, (k) => Math.max(0, k.due))]]);
    if (has("salary") && extra?.payroll) add("Staff salary", ["Month", "Person", "Days worked", "Salary (Rs)", "Overtime (Rs)", "Bonus (Rs)", "Fine (Rs)", "Advance (Rs)", "To pay (Rs)", "Paid (Rs)", "Due (Rs)"], [...ex.salary.map((r) => [r.month, r.name, r.worked, r.base, r.ot, r.bonus, r.fine, r.advance, r.net, r.paid, r.due] as XCell[]), ["Total", "", "", sum(ex.salary, (r) => r.base), sum(ex.salary, (r) => r.ot), sum(ex.salary, (r) => r.bonus), sum(ex.salary, (r) => r.fine), sum(ex.salary, (r) => r.advance), sum(ex.salary, (r) => r.net), sum(ex.salary, (r) => r.paid), sum(ex.salary, (r) => r.due)]]);
    const blob = xlsxBlob([{ name: "Report", rows }]);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `report-${dateText(from)}-to-${dateText(end)}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title ?? L("Build a report")}
      wide
      footer={
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" variant="tinted" disabled={!sel.length} onClick={excel}><FileSpreadsheet size={18} /> {L("Excel")}</Button>
          <Button size="lg" disabled={!sel.length} onClick={pdf}><FileText size={18} /> {L("PDF")}</Button>
        </div>
      }
    >
      <div className="space-y-5">
        <p className="text-[14px] text-muted">{rangeText}{outletName ? ` · ${outletName}` : ""}{only ? "" : ` · ${data.paidList.length} ${L("paid bill")}${data.paidList.length === 1 ? "" : "s"} · ${inr(Math.round(data.sales))}`}</p>
        {!only && (
        <div>
          <div className="mb-2 text-[13px] font-semibold text-muted">{L("What goes in the report")}</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {sections.map((s) => {
              const on = sel.includes(s.id);
              return (
                <button key={s.id} onClick={() => toggle(s.id)} className={clsx("flex items-start gap-3 rounded-[14px] px-3 py-2.5 text-left transition", on ? "bg-jade-soft ring-1 ring-jade/40" : "bg-surface hover:bg-sunken")}>
                  <span className={clsx("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px]", on ? "bg-jade text-white" : "ring-2 ring-line")}>{on && <Check size={13} strokeWidth={3} />}</span>
                  <span>
                    <span className="block text-[14.5px] font-medium">{L(s.label)}</span>
                    <span className="block text-[12.5px] text-muted">{L(s.hint)}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex gap-3 text-[13px] font-semibold">
            <button className="text-jade" onClick={() => { setSel(sections.map((s) => s.id)); try { localStorage.setItem(SAVE, JSON.stringify(sections.map((s) => s.id))); } catch {} }}>{L("Select all")}</button>
            <button className="text-muted" onClick={() => { setSel(DEFAULT); try { localStorage.setItem(SAVE, JSON.stringify(DEFAULT)); } catch {} }}>{L("Reset")}</button>
          </div>
        </div>
        )}
        {!only && (
        <div>
          <div className="mb-2 text-[13px] font-semibold text-muted">{L("Only include")}</div>
          <div className="grid gap-2 sm:grid-cols-3">
            <select aria-label={L("Payment method")} value={method} onChange={(e) => setMethod(e.target.value as typeof method)} className={clsx(inputCls, "!h-11 !text-[14px]")}>
              <option value="all">{L("Every payment method")}</option>
              <option value="upi">{L("UPI")}</option>
              <option value="cash">{L("Cash")}</option>
              <option value="card">{L("Card")}</option>
              {extra?.khata && <option value="khata">{L("Khata")}</option>}
            </select>
            <select aria-label={L("Order type")} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={clsx(inputCls, "!h-11 !text-[14px]")}>
              <option value="all">{L("Every order type")}</option>
              <option value="dine-in">{L("Dine-in")}</option>
              <option value="takeaway">{L("Counter / takeaway")}</option>
              <option value="delivery">{L("Delivery")}</option>
              <option value="qr">{L("QR (guest phone)")}</option>
            </select>
            <select aria-label={L("Staff")} value={staff} onChange={(e) => setStaff(e.target.value)} className={clsx(inputCls, "!h-11 !text-[14px]")}>
              <option value="all">{L("Every staff member")}</option>
              {people.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>
        )}
        <p className="text-[12.5px] text-faint">{L("PDF opens a print-ready page: choose “Save as PDF”. On a phone, share the saved file on WhatsApp.")}</p>
      </div>
    </Sheet>
  );
}

