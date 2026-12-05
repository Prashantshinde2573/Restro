"use client";

// A month's profit & loss: sales without GST − daily expenses − monthly expenses. Used on Expenses and Reports.
import clsx from "clsx";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { L } from "@/lib/i18n";
import { inr } from "@/lib/format";
import { useOrdersForRange } from "@/lib/report-orders";
import { useExpensesForMonth } from "@/lib/expenses";
import { addMonths, monthKey, monthPL, monthRange } from "@/lib/expenses-math";
import { Group, Hint } from "@/components/ui";
import { ReportButtons } from "@/components/report-buttons";
import { gstRate } from "@/lib/format";
import { useAccount } from "@/lib/live";
import { monthlyReport } from "@/lib/report-calc";

export const monthName = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
};

export function MonthPicker({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const now = monthKey();
  return (
    <div className="inline-flex items-center gap-1 rounded-full bg-surface p-1 ring-1 ring-line">
      <button aria-label={L("Previous month")} onClick={() => onChange(addMonths(month, -1))} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-sunken"><ChevronLeft size={17} /></button>
      <span className="min-w-[130px] text-center text-[14px] font-semibold">{monthName(month)}</span>
      <button aria-label={L("Next month")} disabled={month >= now} onClick={() => onChange(addMonths(month, 1))} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-sunken disabled:opacity-30"><ChevronRight size={17} /></button>
    </div>
  );
}

export function ProfitLoss({ month, outletId, showLink }: { month: string; outletId: string; showLink?: boolean }) {
  const [from, to] = monthRange(month);
  const range = useOrdersForRange(from, to);
  const ex = useExpensesForMonth(month);
  const p = monthPL(range.orders, ex.list, outletId, month);
  const account = useAccount();
  const running = month === monthKey();
  const loss = p.profit < 0;
  const row = (label: string, value: string, hint?: string, cls?: string) => (
    <div className={clsx("flex items-center justify-between gap-3 py-2.5", cls)}>
      <span className="flex items-center gap-1 text-[14.5px] text-muted">{label}{hint && <Hint align="left">{hint}</Hint>}</span>
      <span className="text-[15px] font-semibold tnum">{value}</span>
    </div>
  );
  return (
    <Group
      title={<span className="flex items-center gap-1">{L("Profit & loss")} · {monthName(month)}<Hint align="left">{L("Sales without GST, minus every daily and monthly expense of this month. Bills count in the month they were made, the same as in Reports.")}</Hint></span>}
      action={showLink ? <Link href="/app/expenses?tab=monthly" className="text-[13px] font-semibold text-jade">{L("Expenses")}</Link> : undefined}
    >
      {(range.loading || ex.loading) && <p className="mb-2 text-[13px] text-muted">{L("Loading the whole month…")}</p>}
      {(range.failed || ex.failed) && <p className="mb-2 text-[13px] font-medium text-[#B54708]">{L("Couldn't load the whole month. Check the internet and open this again.")}</p>}
      <div className="divide-y divide-line/70">
        {row(L("Sales (with GST)"), inr(p.sales), L("Money received on paid bills this month, after discounts."))}
        {row(L("GST"), `− ${inr(p.gst)}`, L("GST in your bills goes to the government. It is not your money, so it is taken out."))}
        {row(L("Sales without GST"), inr(p.netSales), undefined, "font-semibold")}
        {row(L("Daily expenses"), `− ${inr(p.daily)}`, L("Everything added under Daily for days of this month."))}
        {row(L("Monthly expenses"), `− ${inr(p.monthly)}`, L("Salary, rent and other bills added under Monthly for this month."))}
      </div>
      <div className={clsx("mt-3 flex items-end justify-between rounded-[16px] px-4 py-3", loss ? "bg-rose-soft" : "bg-jade-soft")}>
        <div>
          <div className={clsx("text-[13px] font-semibold", loss ? "text-rose" : "text-jade")}>{loss ? L("Loss") : L("Profit")}</div>
          <div className={clsx("text-[28px] font-bold tnum leading-tight", loss ? "text-rose" : "text-jade-deep")}>{inr(Math.abs(p.profit))}</div>
        </div>
        {p.margin !== null && <div className="text-right text-[13px] text-muted">{L("Margin")}<div className="text-[17px] font-semibold text-ink tnum">{p.margin}%</div></div>}
      </div>
      {running && <p className="mt-2 text-[12.5px] text-muted">{L("This month is still running: add this month's salary, rent and bills under Monthly for the full picture.")}</p>}
      <div className="mt-4">
        <ReportButtons
          name={`Restropi-profit-loss-${month}.pdf`}
          text={`${account.name || "Restropi"} · ${L("Profit & loss")} ${monthName(month)} · ${p.profit < 0 ? L("Loss") : L("Profit")} ${inr(Math.abs(p.profit))}`}
          make={async () => {
            const { monthlyPdf } = await import("@/lib/report-pdf");
            return monthlyPdf(account.name || "Restropi", [monthlyReport({ orders: range.orders, expenses: ex.list, outletId, outletName: "", gst: gstRate(), month })]);
          }}
        />
      </div>
      {p.byCategory.length > 0 && (
        <div className="mt-4 space-y-2">
          <div className="text-[13px] font-medium text-muted">{L("Where the money went")}</div>
          {p.byCategory.map((c) => (
            <div key={c.category}>
              <div className="flex justify-between text-[13.5px]"><span>{L(c.category)}</span><span className="font-semibold tnum">{inr(c.amount)}</span></div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sunken"><div className="h-full rounded-full bg-saffron" style={{ width: `${p.expenses ? Math.max(2, (c.amount / p.expenses) * 100) : 0}%` }} /></div>
            </div>
          ))}
        </div>
      )}
    </Group>
  );
}
