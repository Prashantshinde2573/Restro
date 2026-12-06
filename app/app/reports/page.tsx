"use client";

import { L } from "@/lib/i18n";
import { CalendarRange, Download, FileSpreadsheet, FileText, MessageCircle, SlidersHorizontal } from "lucide-react";
import { ReportBuilder } from "@/components/report-builder";
import { MonthPicker, ProfitLoss } from "@/components/profit-loss";
import { monthKey } from "@/lib/expenses-math";
import { useMemo, useState } from "react";
import { Button, Group, Page, PageHeader, Segmented, inputCls } from "@/components/ui";
import { Donut, TrendChart } from "@/components/charts";
import { useToast } from "@/components/toast";
import { paymentsText, useCan, useAccount, useCategories, useCurrentOutlet, useMenu } from "@/lib/live";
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
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-group bg-line/70 lg:grid-cols-4">
          {[
            [L("Sales"), inr(t.sales), L("Money received on paid bills, with GST, after discounts")],
            [L("Paid bills"), String(t.paidOrders), L("Orders paid in this period")],
            [L("Average bill"), t.avgBill ? inr(t.avgBill) : "—", L("Sales ÷ paid bills")],
            [L("Discounts given"), inr(disc.total), disc.bills ? `On ${disc.bills} bill${disc.bills === 1 ? "" : "s"} · coupons ${inr(disc.coupon)}` : "Coupons, stamp cards and staff discounts"],
          ].map(([l, v, h]) => (
            <div key={l} className="bg-surface p-4">
              <div className="text-[13px] text-muted">{l}</div>
              <div className="mt-1 text-[24px] font-semibold tracking-tight tnum">{v}</div>
              <div className="mt-0.5 text-[12px] leading-snug text-faint">{h}</div>
            </div>
          ))}
        </div>

        {orders.length === 0 && (
          <div className="rounded-group bg-surface px-5 py-10 text-center">
            <p className="text-[16px] font-semibold">{L("No orders in this period")}</p>
            <p className="mt-1 text-[14px] text-muted">{L("Reports fill in by themselves as you take orders.")}</p>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Group title={days === 1 ? L("Sales · last 7 days") : days > CHART_MAX ? L("Sales by day · last {0} days of the range", CHART_MAX) : L("Sales by day")}>
            <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-[26px] font-semibold tracking-tight tnum">{inr(t.sales)}</span>
              {prevChange !== null && (
                <span className={prevChange >= 0 ? "rounded-full bg-jade-soft px-2 py-0.5 text-[12.5px] font-semibold text-jade-deep" : "rounded-full bg-rose-soft px-2 py-0.5 text-[12.5px] font-semibold text-rose"}>
                  {prevChange >= 0 ? "▲" : "▼"} {Math.abs(prevChange)}{L("% vs previous")} {days === 1 ? "day" : L("{0} days", days)}
                </span>
              )}
            </div>
            <TrendChart
              data={byDay(all, chartDays, end).map((d, i, arr) => ({ ...d, hint: new Date(startOfDay(end) - (arr.length - 1 - i) * DAY_MS).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) }))}
              height={230}
              format={(n) => inr(n)}
              avgLabel={L("Daily avg")}
            />
          </Group>
          <Group title={L("How guests paid")}>
            <Donut
              centerLabel={L("Collected")}
              format={(n) => inr(n)}
              parts={[
                { label: "UPI", value: methods.upi, color: "rgb(var(--jade))" },
                { label: "Cash", value: methods.cash, color: "rgb(var(--saffron))" },
                { label: "Card", value: methods.card, color: "rgb(var(--sky))" },
                ...(methods.khata ? [{ label: "Khata", value: methods.khata, color: "rgb(var(--rose))" }] : []),
              ]}
            />
          </Group>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Group title={L("Top dishes · menu price")} flush className="lg:col-span-1">
            {top.length ? (
              top.map((d, i) => (
                <div key={d.id} className="flex items-center gap-3 border-b border-line/80 px-4 py-2.5 last:border-0 lg:px-5">
                  <span className="w-5 text-center text-[13px] font-semibold text-faint tnum">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-[14.5px]">{d.name}</span>
                  <span className="text-[13px] text-muted tnum">{d.qty} {L("sold")}</span>
                  <span className="w-20 text-right text-[14px] font-medium tnum">{inr(d.sales)}</span>
                </div>
              ))
            ) : (
              <p className="px-4 py-6 text-center text-[14px] text-muted">{L("No dishes sold yet.")}</p>
            )}
          </Group>

          <Group title={L("By category · menu price")} flush>
            {categories.length ? (
              categories.map((c) => (
                <div key={c.label} className="flex justify-between border-b border-line/80 px-4 py-2.5 text-[14.5px] last:border-0 lg:px-5">
                  <span className="text-muted">{L(c.label)}</span>
                  <span className="font-medium tnum">{inr(c.value)}</span>
                </div>
              ))
            ) : (
              <p className="px-4 py-6 text-center text-[14px] text-muted">{L("Nothing yet.")}</p>
            )}
          </Group>

          <Group title="GST">
            <div className="space-y-1.5 text-[14px]">
              {[
                [L("Taxable sales"), inr(net)],
                [`CGST ${halfGstLabel()}`, inr(Math.round(t.gst / 2))],
                [`SGST ${halfGstLabel()}`, inr(t.gst - Math.round(t.gst / 2))],
                [L("Total with GST"), inr(t.sales)],
              ].map(([l, v]) => (
                <div key={l} className="flex justify-between"><span className="text-muted">{l}</span><span className="font-medium tnum">{v}</span></div>
              ))}
            </div>
          </Group>
        </div>

        <Group title={L("Discounts & coupons")} flush>
          {disc.total ? (
            <>
              {[
                [L("Coupons"), disc.coupon],
                [L("Stamp card rewards"), disc.reward],
                [L("Other discounts (by staff)"), disc.staff],
              ].map(([l, v]) => (
                <div key={l as string} className="flex justify-between border-b border-line/80 px-4 py-2.5 text-[14.5px] lg:px-5">
                  <span className="text-muted">{l}</span>
                  <span className="font-medium tnum">{inr(v as number)}</span>
                </div>
              ))}
              {disc.coupons.map((c) => (
                <div key={c.code} className="flex items-center gap-3 border-b border-line/80 px-4 py-2.5 text-[14px] last:border-0 lg:px-5">
                  <span className="rounded-md bg-sunken px-2 py-0.5 font-mono text-[13px] font-semibold">{c.code}</span>
                  <span className="flex-1 text-muted">{L("used")} {c.uses} {L("time")}{c.uses === 1 ? "" : "s"}</span>
                  <span className="font-medium tnum">{inr(c.amount)}</span>
                </div>
              ))}
            </>
          ) : (
            <p className="px-4 py-6 text-center text-[14px] text-muted">{L("No discounts in this period. Coupons, stamp card rewards and staff discounts show here once bills are paid with them.")}</p>
          )}
        </Group>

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
      />
    </>
  );
}
