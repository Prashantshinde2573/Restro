"use client";

import clsx from "clsx";
import { ChevronLeft, ChevronRight, Plus, Trash2, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { L } from "@/lib/i18n";
import { inr } from "@/lib/format";
import { useAccount, useAllCategories, useAllMenu, useCurrentOutlet, useMe } from "@/lib/live";
import { gstRate } from "@/lib/format";
import { dailyReport } from "@/lib/report-calc";
import { ReportButtons } from "@/components/report-buttons";
import { useOrdersForRange } from "@/lib/report-orders";
import { categoriesFor, expenseActions, floatActions, useCashFloats, useExpenses } from "@/lib/expenses";
import { useKhataEntries } from "@/lib/khata";
import { addDays, dayAccount, dayKey, dayRange, monthKey, okAmount, okOpening, openingFor } from "@/lib/expenses-math";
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
  const acc = dayAccount(dayOrders.orders, all, outlet.id, day, opening, khataCash);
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

  const stat = (label: string, value: number, hint: string, strong?: boolean) => (
    <div className="bg-surface px-4 py-3">
      <div className="flex items-center gap-1 text-[12.5px] text-muted">{label}<Hint align="left">{hint}</Hint></div>
      <div className={clsx("mt-0.5 text-[20px] font-semibold tnum", strong && (value < 0 ? "text-rose" : "text-jade-deep"))}>{value < 0 ? `− ${inr(-value)}` : inr(value)}</div>
    </div>
  );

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
                    return dailyPdf(account.name || "Restropi", [dailyReport({ orders: dayOrders.orders, expenses: all, menu, categories, outletId: outlet.id, outletName: outlet.name, gst: gstRate(), day, opening, khata: khataLines })]);
                  }}
                />
              </div>
              <button onClick={() => setOpenDraft(opening ? String(opening) : "")} className="mb-3 flex w-full items-center gap-3 rounded-group bg-surface px-4 py-3 text-left ring-1 ring-line/60 hover:bg-sunken/40">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-jade/10 text-jade"><Wallet size={18} /></span>
                <span className="flex-1">
                  <span className="flex items-center gap-1 text-[12.5px] text-muted">{L("Opening cash")}<Hint align="left">{L("The change you put in the cash drawer when the day starts. It is not sales or an expense, so profit & loss does not change. It only helps to know how much cash should be in the drawer.")}</Hint></span>
                  <span className="block text-[17px] font-semibold tnum">{opening ? inr(opening) : <span className="text-[14px] font-medium text-jade">{L("Add the morning's change")}</span>}</span>
                </span>
                <span className="text-right">
                  <span className="block text-[12.5px] text-muted">{L("Should be in drawer")}</span>
                  <span className={clsx("block text-[20px] font-semibold tnum", acc.drawer < 0 ? "text-rose" : "text-jade-deep")}>{acc.drawer < 0 ? `− ${inr(-acc.drawer)}` : inr(acc.drawer)}</span>
                  {acc.khataCash > 0 && <span className="block text-[11.5px] text-muted">{L("incl. {0} khata cash", inr(acc.khataCash))}</span>}
                </span>
              </button>
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-group bg-line/70 sm:grid-cols-3">
                {stat(L("Sales collected"), acc.sales, L("Money received on this day's paid bills, with GST."))}
                {stat(L("Daily expenses"), acc.spent, L("Everything added under Daily for this day."))}
                {stat(L("Left after expenses"), acc.left, L("Sales collected minus daily expenses."), true)}
                {stat(L("Cash collected"), acc.cashIn, L("The cash part of this day's bills."))}
                {stat(L("Paid in cash"), acc.spentCash, L("Daily expenses paid in cash."))}
                {stat(L("Cash from today in drawer"), acc.cashLeft, L("Cash collected minus expenses paid in cash, without the opening cash."), true)}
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
