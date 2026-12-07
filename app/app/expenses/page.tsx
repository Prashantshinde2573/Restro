"use client";

import clsx from "clsx";
import { ChevronLeft, ChevronRight, Plus, Trash2, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { L } from "@/lib/i18n";
import { inr } from "@/lib/format";
import { useAccount, useAllCategories, useAllMenu, useCan, useCurrentOutlet, useFeature, useMe, useMembers, useOutlets } from "@/lib/live";
import { usePayEntries } from "@/lib/payroll";
import { ReportTable } from "@/components/report-table";
import { gstRate } from "@/lib/format";
import { dailyReport } from "@/lib/report-calc";
import { ReportButtons } from "@/components/report-buttons";
import { useOrdersForRange } from "@/lib/report-orders";
import { categoriesFor, expenseActions, floatActions, useCashFloats, useExpenses } from "@/lib/expenses";
import { useKhataEntries } from "@/lib/khata";
import { addDays, dayAccount, dayKey, dayRange, monthKey, okAmount, okOpening, openingFor, staffCashOut } from "@/lib/expenses-math";
import { Button, Field, Group, Hint, Page, PageHeader, Segmented, Sheet, inputCls } from "@/components/ui";
import { MonthPicker, ProfitLoss, monthName } from "@/components/profit-loss";
import { useToast } from "@/components/toast";
import type { Expense, ExpenseKind, ExpenseMode } from "@/lib/types";

const MODES: { value: ExpenseMode; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
  { value: "card", label: "Card" },
  { value: "bank", label: "Bank" },
];
const niceDay = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  const today = dayKey();
  if (day === today) return L("Today");
  if (day === addDays(today, -1)) return L("Yesterday");
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
};

type Draft = { id?: string; kind: ExpenseKind; date: string; month: string; amount: string; category: string; other: string; mode: ExpenseMode; note: string };

export default function ExpensesPage() {
  const toast = useToast();
  const outlet = useCurrentOutlet();
  const me = useMe();
  const account = useAccount();
  const menu = useAllMenu();
  const categories = useAllCategories();
  const all = useExpenses().filter((e) => e.outletId === outlet.id);
  const [tab, setTab] = useState<ExpenseKind>("daily");
  const [day, setDay] = useState(dayKey());
  const [month, setMonth] = useState(monthKey());
  const [draft, setDraft] = useState<Draft | null>(null);
  const floats = useCashFloats();
  const khataLines = useKhataEntries();
  const [openDraft, setOpenDraft] = useState<string | null>(null);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "monthly") setTab("monthly");
  }, []);
  // left open past midnight: "Today" moves to the new day, so nothing is added to yesterday by mistake
  useEffect(() => {
    let last = dayKey();
    const t = window.setInterval(() => {
      const now = dayKey();
      if (now === last) return;
      setDay((d) => (d === last ? now : d));
      setMonth((m) => (m === last.slice(0, 7) ? now.slice(0, 7) : m));
      setDraft((x) => (x && !x.id && x.date === last ? { ...x, date: now, month: now.slice(0, 7) } : x));
      last = now;
    }, 30_000);
    return () => window.clearInterval(t);
  }, []);

  // the day's account: that day's bills (every bill of the day, not only the ones loaded) and daily expenses
  const [from, to] = dayRange(day);
  const dayOrders = useOrdersForRange(from, to);
  const opening = openingFor(floats, outlet.id, day);
  const khataCash = khataLines.filter((e) => e.kind === "payment" && e.mode === "cash" && e.outletId === outlet.id && e.date === day).reduce((s, e) => s + e.amount, 0);
  // staff salary / advances paid in cash leave the drawer too (only people who can see payroll see them)
  const payrollFeature = useFeature("payroll");
  const canPayroll = useCan("payroll");
  const payEntries = usePayEntries();
  const team = useMembers();
  const outletCount = useOutlets().length;
  const payrollOn = payrollFeature === "ok" && canPayroll;
  const paidOut = payrollOn ? staffCashOut(payEntries, team, outlet.id, outletCount, day) : 0;
  const acc = dayAccount(dayOrders.orders, all, outlet.id, day, opening, khataCash, paidOut);
  const openAmt = openDraft === null ? NaN : openDraft.trim() === "" ? 0 : Number(openDraft);
  const saveOpening = () => {
    if (!okOpening(openAmt)) return;
    floatActions.set(outlet.id, day, Math.round(openAmt * 100) / 100, me?.name ?? "Owner");
    setOpenDraft(null);
    toast(openAmt > 0 ? L("Opening cash saved") : L("Opening cash removed"));
  };
  const dayList = all.filter((e) => e.kind === "daily" && e.date === day);
  const monthList = all.filter((e) => e.kind === "monthly" && e.month === month);

  const open = (kind: ExpenseKind, e?: Expense) => {
    const cats = categoriesFor(kind);
    setDraft(
      e
        ? { id: e.id, kind, date: e.date ?? day, month: e.month, amount: String(e.amount), category: cats.includes(e.category) ? e.category : "Other", other: cats.includes(e.category) ? "" : e.category, mode: e.mode, note: e.note ?? "" }
        : { kind, date: day, month, amount: "", category: cats[0], other: "", mode: "cash", note: "" },
    );
  };
  const amount = draft ? Number(draft.amount) : 0;
  const category = draft ? (draft.category === "Other" && draft.other.trim() ? draft.other.trim() : draft.category) : "";
  const today = dayKey();
  const valid = !!draft && okAmount(amount) && (draft.kind === "monthly" ? /^\d{4}-\d{2}$/.test(draft.month) : /^\d{4}-\d{2}-\d{2}$/.test(draft.date) && draft.date <= today);
  const save = () => {
    if (!draft || !valid) return;
    const amt = Math.round(amount * 100) / 100;
    const when = draft.kind === "daily" ? { date: draft.date, month: draft.date.slice(0, 7) } : { date: undefined, month: draft.month };
    if (draft.id) expenseActions.update(draft.id, { ...when, amount: amt, category, mode: draft.mode, note: draft.note.trim() || undefined });
    else expenseActions.add({ kind: draft.kind, ...when, amount: amt, category, mode: draft.mode, note: draft.note.trim() || undefined, outletId: outlet.id, by: me?.name ?? "Staff" });
    toast(draft.id ? L("Expense saved") : L("Expense added"));
    setDraft(null);
  };
  const remove = () => {
    if (!draft?.id) return;
    expenseActions.remove(draft.id);
    toast(L("Expense deleted"));
    setDraft(null);
  };

  const list = (items: Expense[], kind: ExpenseKind) =>
    items.length === 0 ? (
      <p className="px-4 py-4 text-[14px] text-muted lg:px-5">{kind === "daily" ? L("Nothing spent on this day yet.") : L("No monthly expenses for this month yet.")}</p>
    ) : (
      items.map((e) => (
        <button key={e.id} onClick={() => open(kind, e)} className="flex w-full items-center gap-3 border-b border-line/80 px-4 py-3 text-left last:border-0 hover:bg-sunken/40 lg:px-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-saffron-soft text-saffron"><Wallet size={18} /></span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-medium">{L(e.category)}</div>
            <div className="truncate text-[13px] text-muted">{[L(MODES.find((m) => m.value === e.mode)?.label ?? e.mode), e.note, e.by].filter(Boolean).join(" · ")}</div>
          </div>
          <span className="text-[15px] font-semibold tnum">{inr(e.amount)}</span>
        </button>
      ))
    );

  const minus = (n: number) => (n > 0 ? `− ${inr(n)}` : inr(0));
  const signed = (n: number) => (n < 0 ? `− ${inr(-n)}` : inr(n));

  return (
    <>
      <PageHeader
        title={L("Cash & expenses")}
        subtitle={outlet.name}
        actions={<Button size="sm" onClick={() => open(tab)}><Plus size={16} /> {L("Add expense")}</Button>}
      >
        <div className="flex items-center gap-2">
          <Segmented value={tab} onChange={setTab} options={[{ value: "daily", label: "Daily" }, { value: "monthly", label: "Monthly" }]} />
          <Hint align="left">
            {tab === "daily"
              ? L("Daily: small spends of the day (vegetables, milk, gas, packing…). They show in that day's account, and also count in that month's profit.")
              : L("Monthly: bills paid once a month (salary, rent, electricity…). They count only in that month's profit & loss, not in a day's account.")}
          </Hint>
        </div>
      </PageHeader>
      <Page className="space-y-6">
        {tab === "daily" ? (
          <>
            <div className="inline-flex items-center gap-1 rounded-full bg-surface p-1 ring-1 ring-line">
              <button aria-label={L("Previous day")} onClick={() => setDay(addDays(day, -1))} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-sunken"><ChevronLeft size={17} /></button>
              <span className="min-w-[120px] text-center text-[14px] font-semibold">{niceDay(day)}</span>
              <button aria-label={L("Next day")} disabled={day >= today} onClick={() => setDay(addDays(day, 1))} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-sunken disabled:opacity-30"><ChevronRight size={17} /></button>
            </div>
            {dayOrders.loading && <p className="text-[13px] text-muted">{L("Loading this day's bills…")}</p>}
            <section>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
                <h2 className="flex items-center gap-1 text-[15px] font-semibold">{L("Day's account")}<Hint align="left">{L("What came in on this day's bills and what went out as daily expenses. Monthly expenses are not here: they are in the month's profit & loss.")}</Hint></h2>
                <ReportButtons
                  name={`Restropi-daily-${day}.pdf`}
                  text={`${account.name || "Restropi"} · ${L("Daily report")} ${day} · ${L("Sales")} ${inr(acc.sales)} · ${L("Expenses")} ${inr(acc.spent)}`}
                  make={async () => {
                    const { dailyPdf } = await import("@/lib/report-pdf");
                    return dailyPdf(account.name || "Restropi", [dailyReport({ orders: dayOrders.orders, expenses: all, menu, categories, outletId: outlet.id, outletName: outlet.name, gst: gstRate(), day, opening, khata: khataLines, paidOut })]);
                  }}
                />
              </div>
              {/* 1. Daily cash summary: the two numbers the owner checks at the counter */}
              <div className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-group bg-line/70 ring-1 ring-line/60">
                <button onClick={() => setOpenDraft(opening ? String(opening) : "")} className="bg-surface px-4 py-4 text-left hover:bg-sunken/40 lg:px-5">
                  <span className="flex items-center gap-1 text-[13px] text-muted">{L("Opening cash")}<Hint align="left">{L("The change you put in the cash drawer when the day starts. It is not sales or an expense, so profit & loss does not change. It only helps to know how much cash should be in the drawer.")}</Hint></span>
                  <span className="mt-1 block text-[22px] font-semibold tnum lg:text-[26px]">{opening ? inr(opening) : <span className="text-[15px] font-semibold text-jade">{L("Add the morning's change")}</span>}</span>
                  <span className="mt-0.5 block text-[12px] text-muted">{opening ? L("Tap to change") : L("Change put in the drawer in the morning")}</span>
                </button>
                <div className="bg-jade-soft/60 px-4 py-4 lg:px-5">
                  <span className="flex items-center gap-1 text-[13px] font-medium text-jade-deep">{L("Expected cash in drawer")}<Hint align="left">{L("Opening cash + cash received from sales + khata paid in cash − expenses paid in cash − cash paid out. UPI and card go to the bank, not the drawer.")}</Hint></span>
                  <span className={clsx("mt-1 block text-[26px] font-bold tnum lg:text-[30px]", acc.drawer < 0 ? "text-rose" : "text-jade-deep")}>{signed(acc.drawer)}</span>
                  <span className="mt-0.5 block text-[12px] text-jade-deep/80">{L("Count the drawer and match it")}</span>
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                {/* 2. Sales & collections: all money, cash and online */}
                <ReportTable
                  title={L("Sales & collections")}
                  hint={L("Money received on this day's paid bills, with GST, and the day's daily expenses. Monthly expenses are in the month's profit & loss.")}
                  rows={[
                    { cells: [L("Total sales"), inr(acc.sales)], strong: true },
                    { cells: [L("Cash sales"), inr(acc.cashIn)] },
                    { cells: [L("Online / UPI (incl. card)"), inr(acc.online)] },
                    ...(acc.onKhata ? [{ cells: [L("On khata (to be paid later)"), inr(acc.onKhata)] }] : []),
                    { cells: [L("Total expenses"), minus(acc.spent)] },
                    { cells: [L("Net sales after expenses"), signed(acc.left)], strong: true, tone: acc.left < 0 ? ("bad" as const) : ("good" as const) },
                  ]}
                />
                {/* 3. Cash movement: only physical cash */}
                <ReportTable
                  title={L("Cash movement")}
                  hint={L("Only physical cash. UPI and card payments are not in the drawer.")}
                  rows={[
                    { cells: [L("Opening cash"), opening ? inr(opening) : L("Not added")] },
                    { cells: [L("+ Cash received from sales"), inr(acc.cashIn)] },
                    ...(acc.khataCash ? [{ cells: [L("+ Khata paid in cash"), inr(acc.khataCash)] }] : []),
                    { cells: [L("− Cash expenses"), minus(acc.spentCash)] },
                    ...(payrollOn ? [{ cells: [L("− Cash paid out (staff salary / advance)"), minus(acc.paidOut)] }] : []),
                    { cells: [L("Expected cash in drawer"), signed(acc.drawer)], strong: true, tone: acc.drawer < 0 ? ("bad" as const) : ("good" as const) },
                  ]}
                />
              </div>
            </section>
            <Group title={L("Daily expenses · {0}", niceDay(day))} flush action={<button onClick={() => open("daily")} className="text-[13px] font-semibold text-jade">+ {L("Add")}</button>}>
              {list(dayList, "daily")}
            </Group>
          </>
        ) : (
          <>
            <MonthPicker month={month} onChange={setMonth} />
            <Group title={L("Monthly expenses · {0}", monthName(month))} flush action={<button onClick={() => open("monthly")} className="text-[13px] font-semibold text-jade">+ {L("Add")}</button>}>
              {list(monthList, "monthly")}
            </Group>
            <ProfitLoss month={month} outletId={outlet.id} />
          </>
        )}
      </Page>

      <Sheet open={openDraft !== null} onClose={() => setOpenDraft(null)} title={L("Opening cash · {0}", niceDay(day))}>
        {openDraft !== null && (
          <div className="space-y-4">
            <p className="text-[13.5px] text-muted">{L("How much change did you put in the drawer this morning?")}</p>
            <Field label={L("Amount")}>
              <input className={inputCls} inputMode="decimal" autoFocus placeholder="2000" value={openDraft} onChange={(e) => setOpenDraft(e.target.value.replace(/[^\d.]/g, ""))} onKeyDown={(e) => e.key === "Enter" && saveOpening()} />
            </Field>
            {!okOpening(openAmt) && <p className="text-[13px] font-medium text-rose">{L("Enter an amount up to ₹10,00,000.")}</p>}
            <Button className="w-full" disabled={!okOpening(openAmt)} onClick={saveOpening}>{L("Save")}</Button>
            {opening > 0 && <button onClick={() => { setOpenDraft("0"); floatActions.set(outlet.id, day, 0, me?.name ?? "Owner"); setOpenDraft(null); toast(L("Opening cash removed")); }} className="w-full text-center text-[14px] font-semibold text-rose">{L("Remove")}</button>}
          </div>
        )}
      </Sheet>
      <Sheet
        open={!!draft}
        onClose={() => setDraft(null)}
        title={draft?.id ? L("Edit expense") : draft?.kind === "monthly" ? L("Add monthly expense") : L("Add daily expense")}
        footer={
          <div className="flex gap-2">
            {draft?.id && <Button variant="plain" onClick={remove}><Trash2 size={16} /> {L("Delete")}</Button>}
            <Button className="flex-1" disabled={!valid} onClick={save}>{L("Save")}</Button>
          </div>
        }
      >
        {draft && (
          <div className="space-y-4">
            <Field label={L("Amount (₹)")}>
              <input autoFocus className={inputCls + " !text-[22px] font-semibold"} inputMode="decimal" value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value.replace(/[^\d.]/g, "").slice(0, 10) })} placeholder="0" />
            </Field>
            <div>
              <div className="mb-1.5 text-[13px] font-medium text-muted">{L("What for")}</div>
              <div className="flex flex-wrap gap-2">
                {categoriesFor(draft.kind).map((c) => (
                  <button key={c} type="button" onClick={() => setDraft({ ...draft, category: c })} className={clsx("rounded-full px-3 py-1.5 text-[13.5px] font-medium ring-1", draft.category === c ? "bg-jade text-white ring-jade" : "bg-surface ring-line hover:bg-sunken")}>{L(c)}</button>
                ))}
              </div>
              {draft.category === "Other" && <input className={inputCls + " mt-2"} value={draft.other} onChange={(e) => setDraft({ ...draft, other: e.target.value.slice(0, 40) })} placeholder={L("Name it (e.g. Pest control)")} />}
            </div>
            {draft.kind === "daily" ? (
              <Field label={L("Day")}><input type="date" className={inputCls} max={today} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></Field>
            ) : (
              <Field label={L("Month")}><input type="month" className={inputCls} max={monthKey()} value={draft.month} onChange={(e) => setDraft({ ...draft, month: e.target.value })} /></Field>
            )}
            <div>
              <div className="mb-1.5 text-[13px] font-medium text-muted">{L("Paid by")}</div>
              <Segmented value={draft.mode} onChange={(v) => setDraft({ ...draft, mode: v })} options={MODES} />
            </div>
            <Field label={L("Note (optional)")}><input className={inputCls} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value.slice(0, 80) })} placeholder={L("e.g. Shop name, bill no.")} /></Field>
          </div>
        )}
      </Sheet>
    </>
  );
}
