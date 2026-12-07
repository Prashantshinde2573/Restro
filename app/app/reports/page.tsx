"use client";

import { L } from "@/lib/i18n";
import { CalendarRange, Download, FileSpreadsheet, FileText, MessageCircle, SlidersHorizontal } from "lucide-react";
import { ReportBuilder } from "@/components/report-builder";
import { MonthPicker, ProfitLoss } from "@/components/profit-loss";
import { monthKey } from "@/lib/expenses-math";
import { useMemo, useState } from "react";
import { Button, Group, Page, PageHeader, Segmented, inputCls } from "@/components/ui";
import { Donut, TrendChart } from "@/components/charts";
import { khataByGuest } from "@/lib/report-extras";
import { ReportTable, ReportTiles, type RRow } from "@/components/report-table";
import { useCashFloats, useExpenses } from "@/lib/expenses";
import { useKhataAccounts, useKhataAccounts as useKhataAccountsForGuests, useKhataEntries } from "@/lib/khata";
import { useAttendance, usePayEntries, useStaffPay } from "@/lib/payroll";
import { balances } from "@/lib/khata-math";
import { drawerOf, openingFor, staffCashOut } from "@/lib/expenses-math";
import { useToast } from "@/components/toast";
import { paymentsText, useCan, useAccount, useCategories, useCurrentOutlet, useFeature, useMembers, useMenu, useOutlets } from "@/lib/live";
import { useOrdersForRange } from "@/lib/report-orders";
import { DAY_MS, between, byCategory, byDay, byMethod, discountReport, inOutlet, live, paid, startOfDay, taxSplit, topDishes, totals } from "@/lib/stats";
import { gstRate, halfGstLabel, inr } from "@/lib/format";
import type { Order } from "@/lib/types";
import { asDate, cellText, xlsxBlob, type XCell } from "@/lib/xlsx";

type Period = "today" | "7d" | "30d" | "custom";
const DAYS: Record<Exclude<Period, "custom">, number> = { today: 1, "7d": 7, "30d": 30 };
const isoDay = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const dayOf = (iso: string) => new Date(`${iso}T00:00:00`).getTime();
const niceDay = (t: number) => new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
/** Most days drawn in the chart; longer ranges show their last 62 days. */
const CHART_MAX = 62;

const csvCell = (v: XCell) => {
  const s = cellText(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csvBlob = (rows: XCell[][]) => new Blob(["\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
/** Phone share sheet (WhatsApp and the rest) with the file; false when the browser can't share files. */
async function shareFile(name: string, blob: Blob, text: string): Promise<boolean> {
  const file = new File([blob], name, { type: blob.type });
  if (!navigator.canShare?.({ files: [file] })) return false;
  try {
    await navigator.share({ files: [file], text });
  } catch {
    /* closed the share sheet */
  }
  return true;
}

export default function ReportsPage() {
  const [period, setPeriod] = useState<Period>("7d");
  const canPL = useCan("expenses");
  const [plMonth, setPlMonth] = useState(monthKey());
  const today = isoDay(Date.now());
  const [fromIso, setFromIso] = useState(isoDay(Date.now() - 6 * DAY_MS));
  const [toIso, setToIso] = useState(today);
  const toast = useToast();
  const account = useAccount();
  const outlet = useCurrentOutlet();
  const menu = useMenu();
  const cats = useCategories();
  const catName = (id: string) => cats.find((c) => c.id === id)?.name ?? "";

  // the range: [from, to) in ms; `end` is the last day shown
  const now = Date.now();
  let from: number, to: number;
  if (period === "custom") {
    const a = dayOf(fromIso || today);
    const b = dayOf(toIso || today);
    from = Math.min(a, b);
    to = Math.min(Math.max(a, b) + DAY_MS, startOfDay(now) + DAY_MS);
  } else {
    from = startOfDay(now) - (DAYS[period] - 1) * DAY_MS;
    to = now + 1;
  }
  // every bill in the range and the same length before it (to compare), not only the ones loaded in the app
  const range = useOrdersForRange(from - (to - from), to);
  const all = inOutlet(range.orders, outlet.id);
  const end = Math.min(to - 1, now);
  const days = Math.max(1, Math.round((startOfDay(end) - from) / DAY_MS) + 1);
  const orders = useMemo(() => between(all, from, to), [all, from, to]);
  const t = totals(orders);
  const methods = byMethod(orders);
  // the same length of time just before, to compare
  const span = to - from;
  const prevSales = totals(between(all, from - span, from)).sales;
  const prevChange = prevSales > 0 ? Math.round(((t.sales - prevSales) / prevSales) * 100) : null;
  // dishes and categories from paid bills, so they add up with Sales
  const top = topDishes(paid(orders), 10);
  const categories = byCategory(paid(orders), menu, catName);
  const net = Math.max(0, t.sales - t.gst);
  const disc = discountReport(orders);
  const stamp = new Date().toISOString().slice(0, 10);
  const label = period === "today" ? "today" : period === "custom" ? L("{0}-to-{1}", isoDay(from), isoDay(end)) : L("last-{0}-days", days);
  const rangeText = days === 1 ? niceDay(from) : `${niceDay(from)} – ${niceDay(end)}`;
  const chartDays = Math.min(Math.max(days, 7), CHART_MAX);

  // ---- the tables ----
  const paidBills = paid(orders);
  const billsBy = (m: string) => paidBills.filter((o) => (o.payments?.length ? o.payments.some((p) => p.method === m) : (o.payment ?? "cash") === m)).length;
  const dayFrom = isoDay(from);
  const dayTo = isoDay(end);
  const inDays = (d?: string) => !!d && d >= dayFrom && d <= dayTo;
  const allExpenses = useExpenses();
  const spends = canPL ? allExpenses.filter((e) => e.kind === "daily" && e.outletId === outlet.id && inDays(e.date)) : [];
  const spent = spends.reduce((a, e) => a + e.amount, 0);
  const spentCash = spends.filter((e) => e.mode === "cash").reduce((a, e) => a + e.amount, 0);
  const spendRows: RRow[] =
    days === 1
      ? spends.map((e) => ({ cells: [e.category + (e.note ? ` · ${e.note}` : ""), L(e.mode === "cash" ? "Cash" : e.mode === "upi" ? "UPI" : e.mode === "card" ? "Card" : "Bank"), inr(e.amount)] }))
      : [...spends.reduce((m, e) => m.set(e.category, (m.get(e.category) ?? 0) + e.amount), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([c, v]) => ({ cells: [c, "", inr(v)] }));
  const khataFeature = useFeature("khata");
  const canCharge = useCan("charge");
  const khataOn = khataFeature === "ok" && canCharge;
  const khataAll = useKhataEntries().filter((e) => e.outletId === outlet.id);
  const khataIn = khataAll.filter((e) => e.kind === "payment" && inDays(e.date));
  const khataInSum = khataIn.reduce((a, e) => a + e.amount, 0);
  const khataInCash = khataIn.filter((e) => e.mode === "cash").reduce((a, e) => a + e.amount, 0);
  const khataDue = [...balances(khataAll).values()].reduce((a, b) => a + Math.max(0, b.due), 0);
  const khataGuests = khataByGuest(useKhataAccountsForGuests(), khataAll, outlet.id, dayFrom, dayTo).filter((k) => k.given || k.paid || k.due);
  const floats = useCashFloats();
  const opening = days === 1 ? openingFor(floats, outlet.id, dayFrom) : 0;
  // Build a report: the extra sections, by plan and permission
  const khataAccounts = useKhataAccounts();
  const payrollFeature = useFeature("payroll");
  const canPayroll = useCan("payroll");
  const payrollOn = payrollFeature === "ok" && canPayroll;
  const members = useMembers();
  const outletCount = useOutlets().length;
  const pays = useStaffPay();
  const attendance = useAttendance();
  const payEntries = usePayEntries();
  const paidOut = days === 1 && payrollOn ? staffCashOut(payEntries, members, outlet.id, outletCount, dayFrom) : 0;
  const drawer = drawerOf({ opening, cashSales: methods.cash, otherIn: khataInCash, cashExpenses: spentCash, paidOut });
  const allFloats = floats;

  // Excel files: every one starts with who / which dates, and carries Date + Day and CGST + SGST
  const dayName = (t: number) => new Date(t).toLocaleDateString("en-IN", { weekday: "long" });
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const head = (title: string): XCell[][] => [[`${title} - ${account.name || "Restropi"}${outlet.name ? ` (${outlet.name})` : ""}`], ["From", asDate(from), "To", asDate(end)], []];
  const paidList = live(orders).filter((o) => o.status === "paid");
  const dayRows = Array.from({ length: days }, (_, i) => {
    const d0 = startOfDay(from) + i * DAY_MS;
    const list = paidList.filter((o) => {
      const t = new Date(o.createdAt).getTime();
      return t >= d0 && t < d0 + DAY_MS;
    });
    const sp = list.map(taxSplit);
    return { d0, bills: list.length, taxable: r2(sp.reduce((s, x) => s + x.taxable, 0)), cgst: r2(sp.reduce((s, x) => s + x.cgst, 0)), sgst: r2(sp.reduce((s, x) => s + x.sgst, 0)), total: r2(sp.reduce((s, x) => s + x.total, 0)) };
  });
  const sum = (k: "bills" | "taxable" | "cgst" | "sgst" | "total") => r2(dayRows.reduce((s, x) => s + x[k], 0));

  const reports: { name: string; file: () => [string, XCell[][]] }[] = [
    {
      name: "Bills",
      file: () => [
        `bills-${label}-${stamp}`,
        [
          ...head("Bills"),
          ["Bill no.", "Date", "Day", "Time", "Type", "Table", "Status", "Items", "Taxable value (Rs)", `CGST ${halfGstLabel()} (Rs)`, `SGST ${halfGstLabel()} (Rs)`, "Total (Rs)", "Discount (Rs)", "Discount for", "Paid by", "Staff"],
          ...live(orders).map((o: Order) => {
            const t0 = new Date(o.createdAt).getTime();
            const x = taxSplit(o);
            return [o.number, asDate(t0), dayName(t0), new Date(t0).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }), o.type, o.tableName ?? "", o.status,
              o.lines.map((l) => `${l.qty} x ${l.name}`).join("; "), x.taxable, x.cgst, x.sgst, x.total,
              (o.discounts ?? []).reduce((a, d) => a + d.amount, 0) || "", (o.discounts ?? []).map((d) => d.label).join("; "), paymentsText(o.payments).replace(/₹/g, "Rs "), o.staff];
          }),
        ],
      ],
    },
    {
      name: "Item-wise sales",
      file: () => [
        `items-${label}-${stamp}`,
        [
          ...head("Item-wise sales"),
          ["Dish", "Category", "Qty sold", "Taxable value (Rs)", `CGST ${halfGstLabel()} (Rs)`, `SGST ${halfGstLabel()} (Rs)`, "Total with GST (Rs)"],
          ...topDishes(paid(orders), 1000).map((d) => {
            const g = r2(d.sales * gstRate());
            const cat = catName(menu.find((m) => m.id === d.id)?.categoryId ?? "");
            return [d.name, cat, d.qty, d.sales, r2(g / 2), r2(g - r2(g / 2)), r2(d.sales + g)];
          }),
        ],
      ],
    },
    {
      name: "Day-wise sales",
      file: () => [
        `days-${label}-${stamp}`,
        [
          ...head("Day-wise sales"),
          ["Date", "Day", "Paid bills", "Taxable value (Rs)", `CGST ${halfGstLabel()} (Rs)`, `SGST ${halfGstLabel()} (Rs)`, "Total with GST (Rs)"],
          ...dayRows.map((d) => [asDate(d.d0), dayName(d.d0), d.bills, d.taxable, d.cgst, d.sgst, d.total]),
          ["Total", "", sum("bills"), sum("taxable"), sum("cgst"), sum("sgst"), sum("total")],
        ],
      ],
    },
    {
      name: "Discounts & coupons",
      file: () => [
        `discounts-${label}-${stamp}`,
        [
          ...head("Discounts & coupons"),
          ["", "Amount (Rs)"],
          ["Bills with a discount", disc.bills],
          ["Coupons", disc.coupon],
          ["Stamp card rewards", disc.reward],
          ["Other discounts (by staff)", disc.staff],
          ["Total discounts", disc.total],
          [],
          ["Coupon code", "Times used", "Discount given (Rs)"],
          ...disc.coupons.map((c) => [c.code, c.uses, c.amount]),
          [],
          ["Bill no.", "Date", "Time", "Table", "Discount", "Amount (Rs)", "Guest mobile", "Staff"],
          ...disc.rows.map(({ order: o, d }) => {
            const t0 = new Date(o.createdAt).getTime();
            return [o.number, asDate(t0), new Date(t0).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }), o.tableName ?? "", d.label, d.amount, o.guestPhone ?? "", o.staff];
          }),
        ],
      ],
    },
    {
      name: "GST summary",
      file: () => [
        `gst-${label}-${stamp}`,
        [
          ...head("GST summary"),
          ["", "Amount (Rs)"],
          ["Paid bills", sum("bills")],
          ["Taxable value", sum("taxable")],
          [`CGST ${halfGstLabel()}`, sum("cgst")],
          [`SGST ${halfGstLabel()}`, sum("sgst")],
          ["Total GST", r2(sum("cgst") + sum("sgst"))],
          ["Total with GST", sum("total")],
          [],
          ["Date", "Day", "Taxable value (Rs)", `CGST ${halfGstLabel()} (Rs)`, `SGST ${halfGstLabel()} (Rs)`, "Total with GST (Rs)"],
          ...dayRows.filter((d) => d.bills).map((d) => [asDate(d.d0), dayName(d.d0), d.taxable, d.cgst, d.sgst, d.total]),
        ],
      ],
    },
  ];

  const who = `${account.name || "Restropi"}${outlet.name ? ` · ${outlet.name}` : ""}`;
  // short text for WhatsApp
  const summary = [
    `📊 *Sales report · ${account.name || "Restropi"}*`,
    `${outlet.name ? `${outlet.name} · ` : ""}${rangeText}`,
    "━━━━━━━━━━━━━━━",
    `💰 Sales: *${inr(t.sales)}*${prevChange !== null ? ` (${prevChange >= 0 ? "▲" : "▼"} ${Math.abs(prevChange)}% vs previous)` : ""}`,
    `🧾 Paid bills: ${t.paidOrders}`,
    `📈 Average bill: ${t.avgBill ? inr(t.avgBill) : "—"}`,
    `🏛️ GST collected: ${inr(t.gst)}`,
    ...(disc.total ? [`🏷️ Discounts given: ${inr(disc.total)}${disc.coupon ? ` (coupons ${inr(disc.coupon)})` : ""}`] : []),
    "",
    "*How guests paid*",
    `UPI ${inr(methods.upi)} · Cash ${inr(methods.cash)} · Card ${inr(methods.card)}${methods.khata ? ` · Khata ${inr(methods.khata)}` : ""}`,
    ...(top.length ? ["", "*Top dishes*", ...top.slice(0, 5).map((d, i) => `${i + 1}. ${d.name} — ${d.qty} sold · ${inr(d.sales)}`)] : []),
    "",
    "_Report from Restropi_",
  ].join("\n");

  const shareSummary = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ text: summary });
        return;
      } catch {
        return; // closed the sheet
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(summary)}`, "_blank", "noopener");
  };

  // Excel (.xlsx: real dates, bold headings) by default; CSV for other software
  const [format, setFormat] = useState<"xlsx" | "csv">("xlsx");
  const fileOf = (r: (typeof reports)[number]): [string, Blob] => {
    const [base, rows] = r.file();
    return format === "csv" ? [`${base}.csv`, csvBlob(rows)] : [`${base}.xlsx`, xlsxBlob([{ name: r.name, rows }])];
  };
  const download = (r: (typeof reports)[number]) => {
    const [name, blob] = fileOf(r);
    downloadBlob(name, blob);
    toast(L("{0} downloaded", r.name));
  };
  const shareCsv = async (r: (typeof reports)[number]) => {
    const [name, blob] = fileOf(r);
    const ok = await shareFile(name, blob, `${r.name} · ${who} · ${rangeText}`);
    if (!ok) {
      downloadBlob(name, blob);
      toast(L("Downloaded. Attach it in WhatsApp to send."));
    }
  };

  const [builder, setBuilder] = useState(false);
  const printPdf = () => setBuilder(true);

  return (
    <>
      <PageHeader
        title={L("Reports")}
        subtitle={`${outlet.name} · ${rangeText}`}
        actions={
          <div className="hidden gap-2 sm:flex">
            <Button size="sm" variant="tinted" onClick={printPdf}><SlidersHorizontal size={16} /> {L("Build report")}</Button>
            <Button size="sm" className="!bg-[#25D366] hover:!bg-[#1fb757]" onClick={shareSummary}><MessageCircle size={16} /> {L("Share")}</Button>
          </div>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={period}
            onChange={setPeriod}
            options={[
              { value: "today", label: "Today" },
              { value: "7d", label: "7 days" },
              { value: "30d", label: "30 days" },
              { value: "custom", label: <span className="inline-flex items-center gap-1"><CalendarRange size={14} /> {L("Custom")}</span> },
            ]}
          />
          {period === "custom" && (
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <input type="date" aria-label={L("From")} className={inputCls + " !h-10 min-w-0 flex-1 !text-[14px] sm:w-[150px] sm:flex-none"} max={today} value={fromIso} onChange={(e) => setFromIso(e.target.value)} />
              <span className="text-[13px] text-muted">{L("to")}</span>
              <input type="date" aria-label={L("To")} className={inputCls + " !h-10 min-w-0 flex-1 !text-[14px] sm:w-[150px] sm:flex-none"} max={today} value={toIso} onChange={(e) => setToIso(e.target.value)} />
            </div>
          )}
        </div>
        {range.loading && <p className="mt-2 text-[13px] text-muted">{L("Loading every bill in this range…")}</p>}
        {range.failed && <p className="mt-2 text-[13px] font-medium text-[#B54708]">{L("Couldn't load older bills. These numbers count only the latest 1,000 orders. Check the internet and open Reports again.")}</p>}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:hidden">
          <Button size="sm" variant="tinted" onClick={printPdf}><SlidersHorizontal size={16} /> {L("Build report")}</Button>
          <Button size="sm" className="!bg-[#25D366] hover:!bg-[#1fb757]" onClick={shareSummary}><MessageCircle size={16} /> {L("WhatsApp")}</Button>
        </div>
      </PageHeader>
      <Page className="space-y-6">
        <ReportTiles
          items={[
            { label: L("Sales"), value: inr(t.sales), sub: L("{0} paid bills", t.paidOrders) },
            { label: L("Cash"), value: inr(methods.cash), sub: L("in the drawer") },
            { label: L("Online"), value: inr(methods.upi + methods.card), sub: L("UPI + card") },
            khataOn || methods.khata
              ? { label: L("Khata"), value: inr(methods.khata), sub: L("to be paid later") }
              : { label: L("Average bill"), value: t.avgBill ? inr(t.avgBill) : "—", sub: L("Sales ÷ paid bills") },
          ]}
        />

        {/* at a glance: where the money came from and what sold, with the values */}
        {t.paidOrders > 0 && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Group title={L("Money received")}>
              <Donut
                centerLabel={L("Total")}
                format={(n) => inr(n)}
                parts={[
                  { label: L("Cash"), value: methods.cash, color: "rgb(var(--jade))" },
                  { label: L("UPI"), value: methods.upi, color: "rgb(var(--saffron))" },
                  { label: L("Card"), value: methods.card, color: "rgb(var(--sky))" },
                  { label: L("Khata"), value: methods.khata, color: "rgb(var(--rose))" },
                ].filter((x) => x.value > 0)}
              />
            </Group>
            <Group title={L("Sales by category")}>
              <Donut
                centerLabel={L("Total")}
                format={(n) => inr(n)}
                parts={(() => {
                  const colors = ["rgb(var(--jade))", "rgb(var(--saffron))", "rgb(var(--sky))", "rgb(var(--rose))", "rgb(var(--jade-deep))"];
                  const top5 = categories.slice(0, 5).map((c, i) => ({ label: c.label, value: c.value, color: colors[i] }));
                  const rest = categories.slice(5).reduce((a, c) => a + c.value, 0);
                  return rest > 0 ? [...top5, { label: L("Others"), value: rest, color: "rgb(var(--faint))" }] : top5;
                })()}
              />
            </Group>
          </div>
        )}

        {orders.length === 0 && (
          <div className="rounded-group bg-surface px-5 py-10 text-center">
            <p className="text-[16px] font-semibold">{L("No orders in this period")}</p>
            <p className="mt-1 text-[14px] text-muted">{L("Reports fill in by themselves as you take orders.")}</p>
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            <ReportTable
              title={L("Sales")}
              hint={L("Paid bills only. Bills waiting for confirmation are not in sales yet.")}
              rows={[
                { cells: [L("Paid bills"), String(t.paidOrders)] },
                { cells: [L("Average bill"), t.avgBill ? inr(t.avgBill) : "—"] },
                { cells: [L("Sales without GST"), inr(net)] },
                { cells: [`CGST ${halfGstLabel()}`, inr(Math.round(t.gst / 2))] },
                { cells: [`SGST ${halfGstLabel()}`, inr(t.gst - Math.round(t.gst / 2))] },
                { cells: [L("Total sales (with GST)"), inr(t.sales)], strong: true },
                { cells: [L("Discounts given (already taken off the sales)"), inr(disc.total)], tone: "muted" },
                ...(prevChange !== null ? [{ cells: [days === 1 ? L("vs the day before") : L("vs the {0} days before", days), `${prevChange >= 0 ? "▲" : "▼"} ${Math.abs(prevChange)}%`], tone: prevChange >= 0 ? ("good" as const) : ("bad" as const) }] : []),
              ]}
            />
            <ReportTable
              title={L("Money received")}
              head={[L("Method"), L("Bills"), L("Amount")]}
              rows={[
                { cells: [L("Cash"), String(billsBy("cash")), inr(methods.cash)] },
                { cells: ["UPI", String(billsBy("upi")), inr(methods.upi)] },
                { cells: [L("Card"), String(billsBy("card")), inr(methods.card)] },
                ...(khataOn || methods.khata ? [{ cells: [L("Khata"), String(billsBy("khata")), inr(methods.khata)] }] : []),
                { cells: [L("Total"), String(t.paidOrders), inr(methods.cash + methods.upi + methods.card + methods.khata)], strong: true },
              ]}
            />
            {khataOn && (
              <ReportTable
                title={L("Khata")}
                hint={L("Bills on khata are sales, but the money comes later. Money paid into khata is not counted as sales again.")}
                rows={[
                  { cells: [days === 1 ? L("Put on khata today") : L("Put on khata"), inr(methods.khata)] },
                  { cells: [days === 1 ? L("Paid into khata today") : L("Paid into khata"), inr(khataInSum)] },
                  { cells: [L("Total due (all guests, now)"), inr(khataDue)], strong: true, tone: khataDue > 0 ? "bad" : undefined },
                ]}
              />
            )}
            {khataOn && khataGuests.length > 0 && (
              <ReportTable
                title={L("Khata by guest")}
                hint={L("Put on khata and paid in: this period. Due now: from all their bills and payments.")}
                head={[L("Guest"), L("Put on"), L("Paid in"), L("Due now")]}
                rows={[
                  ...khataGuests.map((k) => ({ cells: [k.name, inr(k.given), inr(k.paid), inr(k.due)], tone: k.due > 0 ? ("bad" as const) : undefined })),
                  { cells: [L("Total"), inr(khataGuests.reduce((a, k) => a + k.given, 0)), inr(khataGuests.reduce((a, k) => a + k.paid, 0)), inr(khataGuests.reduce((a, k) => a + Math.max(0, k.due), 0))], strong: true },
                ]}
              />
            )}
          </div>
          <div className="space-y-4">
            {canPL && (
              <ReportTable
                title={days === 1 ? L("Expenses of the day") : L("Daily expenses by category")}
                head={[L("What for"), days === 1 ? L("Paid by") : "", L("Amount")]}
                rows={spendRows.length ? [...spendRows, { cells: [L("Total"), "", inr(spent)], strong: true }] : []}
                empty={L("No expenses added for this period.")}
              />
            )}
            {canPL && days === 1 && (
              <ReportTable
                title={L("Cash drawer")}
                hint={L("Opening cash and money paid into khata in cash are in the drawer but are not sales.")}
                rows={[
                  { cells: [L("Opening cash (morning)"), opening ? inr(opening) : L("Not added")] },
                  { cells: [L("+ Cash received from sales"), inr(methods.cash)] },
                  ...(khataInCash ? [{ cells: [L("+ Khata paid in cash"), inr(khataInCash)] }] : []),
                  { cells: [L("− Expenses paid in cash"), inr(spentCash)] },
                  ...(paidOut ? [{ cells: [L("− Cash paid out (staff salary / advance)"), inr(paidOut)] }] : []),
                  { cells: [L("Expected cash in drawer"), inr(drawer)], strong: true, tone: drawer < 0 ? ("bad" as const) : ("good" as const) },
                ]}
              />
            )}
            <ReportTable
              title={L("Top dishes")}
              hint={L("At menu price, from paid bills.")}
              head={[L("Dish"), L("Plates"), L("Sales")]}
              rows={top.map((d) => ({ cells: [d.name, String(d.qty), inr(d.sales)] }))}
              empty={L("No dishes sold yet.")}
            />
            <ReportTable
              title={L("Sales by category")}
              hint={L("At menu price, from paid bills.")}
              head={[L("Category"), L("Sales")]}
              rows={categories.map((c) => ({ cells: [L(c.label), inr(c.value)] }))}
              empty={L("Nothing yet.")}
            />
          </div>
        </div>

        <Group title={days === 1 ? L("Sales · last 7 days") : days > CHART_MAX ? L("Sales by day · last {0} days of the range", CHART_MAX) : L("Sales by day")}>
          <TrendChart
            data={byDay(all, chartDays, end).map((d, i, arr) => ({ ...d, hint: new Date(startOfDay(end) - (arr.length - 1 - i) * DAY_MS).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) }))}
            height={230}
            format={(n) => inr(n)}
            avgLabel={L("Daily avg")}
          />
        </Group>

        <ReportTable
          title={L("Discounts & coupons")}
          head={[L("Discount"), L("Used"), L("Amount")]}
          rows={
            disc.total
              ? [
                  { cells: [L("Coupons"), "", inr(disc.coupon)] },
                  ...disc.coupons.map((c) => ({ cells: [<span key="c" className="rounded-md bg-sunken px-2 py-0.5 font-mono text-[13px] font-semibold text-ink">{c.code}</span>, L("{0}×", c.uses), inr(c.amount)] })),
                  { cells: [L("Stamp card rewards"), "", inr(disc.reward)] },
                  { cells: [L("Other discounts (by staff)"), "", inr(disc.staff)] },
                  { cells: [L("Total"), String(disc.bills), inr(disc.total)], strong: true },
                ]
              : []
          }
          empty={L("No discounts in this period. Coupons, stamp card rewards and staff discounts show here once bills are paid with them.")}
        />

        <Group
          title={L("Download")}
          action={<Segmented value={format} onChange={setFormat} options={[{ value: "xlsx", label: "Excel" }, { value: "csv", label: "CSV" }]} />}
          flush
        >
          {reports.map((r) => (
            <div key={r.name} className="flex items-center gap-1 border-b border-line/80 pl-4 pr-2 last:border-0 lg:pl-5 lg:pr-3">
              <FileSpreadsheet size={17} className="shrink-0 text-jade" />
              <span className="ml-2 min-w-0 flex-1 truncate py-3 text-[15px]">{r.name}</span>
              <button onClick={() => download(r)} aria-label={L("Download {0}", r.name)} title={L("Download")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink hover:bg-sunken">
                <Download size={18} />
              </button>
              <button onClick={() => shareCsv(r)} aria-label={L("Send {0} on WhatsApp", r.name)} title={L("WhatsApp")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#1fa855] hover:bg-sunken">
                <MessageCircle size={18} />
              </button>
            </div>
          ))}
          <button onClick={printPdf} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-sunken/40 lg:px-5">
            <FileText size={17} className="text-jade" />
            <span className="flex-1 text-[15px]">{L("PDF report · pick what goes in")}</span>
            <span className="flex h-11 w-11 items-center justify-center rounded-full text-ink"><Download size={18} /></span>
          </button>
        </Group>
        {canPL && (
          <div className="space-y-3">
            <MonthPicker month={plMonth} onChange={setPlMonth} />
            <ProfitLoss month={plMonth} outletId={outlet.id} showLink />
          </div>
        )}
      </Page>
      <ReportBuilder
        open={builder}
        onClose={() => setBuilder(false)}
        orders={orders}
        from={from}
        end={end}
        rangeText={rangeText}
        business={account.name}
        outletName={outlet.name}
        menu={menu}
        cats={cats}
        extra={{
          outletId: outlet.id,
          outletCount: outletCount,
          ...(canPL ? { expenses: allExpenses, floats: allFloats } : {}),
          ...(khataOn ? { khata: { accounts: khataAccounts, entries: khataAll } } : {}),
          ...(payrollOn ? { payroll: { people: members.filter((m) => m.role !== "owner").map((m) => ({ id: m.id, name: m.name, outletIds: m.outletIds })), pays, attendance, entries: payEntries } } : {}),
        }}
      />
    </>
  );
}
