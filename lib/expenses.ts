"use client";

// Expenses: daily (small spends, counted on their day) and monthly (salary, rent…, counted for their month).
// Kept in Supabase table `expenses` (owner and people with the "expenses" permission, their outlets only).
import { useEffect, useMemo, useState } from "react";
import { fetchExpensesForMonth } from "./cloud";
import { logActivity } from "./live";
import { cloudConfigured, createStore } from "./store";
import { inr } from "./format";
import type { CashFloat, Expense, ExpenseKind } from "./types";

const store = createStore<Expense[]>([], "expenses", { kind: "collection", coll: "expenses" });
export const useExpenses = () => store.use();
export const getExpenses = () => store.get();

// Opening cash (change in the drawer at the start of the day): table `cash_floats`, same people as expenses.
const floatStore = createStore<CashFloat[]>([], "cashFloats", { kind: "collection", coll: "cash_floats" });
export const useCashFloats = () => floatStore.use();
export const floatActions = {
  /** Set (or change) a day's opening cash; 0 removes it. */
  set(outletId: string, date: string, amount: number, by: string) {
    const id = `${outletId}|${date}`;
    const old = floatStore.get().find((f) => f.id === id);
    if (amount <= 0) {
      if (!old) return;
      floatStore.set(floatStore.get().filter((f) => f.id !== id));
      logActivity("expense", `Removed opening cash ${inr(old.amount)} (${date})`, outletId);
      return;
    }
    const f: CashFloat = { id, date, amount, outletId, by, at: new Date().toISOString() };
    floatStore.set(old ? floatStore.get().map((x) => (x.id === id ? f : x)) : [f, ...floatStore.get()]);
    logActivity("expense", old ? `Changed opening cash ${inr(old.amount)} → ${inr(amount)} (${date})` : `Opening cash ${inr(amount)} (${date})`, outletId);
  },
};

export const DAILY_CATEGORIES = ["Vegetables & grocery", "Milk & dairy", "Gas", "Packing", "Cleaning", "Transport", "Staff tea & food", "Repairs", "Other"];
export const MONTHLY_CATEGORIES = ["Salary", "Rent", "Electricity", "Water", "Internet & phone", "Loan / EMI", "Maintenance", "Marketing", "Software", "Other"];
export const categoriesFor = (k: ExpenseKind) => (k === "daily" ? DAILY_CATEGORIES : MONTHLY_CATEGORIES);

const newId = () => `x${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const what = (e: Pick<Expense, "kind" | "category" | "amount" | "date" | "month">) => `${e.kind === "daily" ? "daily" : "monthly"} expense ${e.category} ${inr(e.amount)} (${e.kind === "daily" ? e.date : e.month})`;

export const expenseActions = {
  add(e: Omit<Expense, "id" | "createdAt">) {
    const x: Expense = { ...e, id: newId(), createdAt: new Date().toISOString() };
    store.set([x, ...store.get()]);
    logActivity("expense", `Added ${what(x)}`, x.outletId);
    return x;
  },
  update(id: string, patch: Partial<Omit<Expense, "id" | "createdAt" | "outletId">>) {
    const old = store.get().find((e) => e.id === id);
    if (!old) return;
    const next = { ...old, ...patch };
    store.set(store.get().map((e) => (e.id === id ? next : e)));
    logActivity("expense", `Changed ${what(old)} → ${inr(next.amount)} ${next.category}`, old.outletId);
  },
  remove(id: string) {
    const old = store.get().find((e) => e.id === id);
    if (!old) return;
    store.set(store.get().filter((e) => e.id !== id));
    logActivity("expense", `Deleted ${what(old)}`, old.outletId);
  },
};

/**
 * Every expense of a month. The app keeps the latest 1,000; when there are more, the month is read
 * from the server so the profit never misses an old entry. `loading` until it is complete.
 */
export function useExpensesForMonth(month: string): { list: Expense[]; loading: boolean; failed: boolean } {
  const live = useExpenses();
  const complete = !cloudConfigured || live.length < 1000;
  const [server, setServer] = useState<{ month: string; list: Expense[] | null } | null>(null);
  useEffect(() => {
    if (complete) return;
    let stop = false;
    void fetchExpensesForMonth(month).then((l) => {
      if (!stop) setServer({ month, list: l as Expense[] | null });
    });
    return () => {
      stop = true;
    };
  }, [complete, month]);
  return useMemo(() => {
    if (complete) return { list: live, loading: false, failed: false };
    if (!server || server.month !== month) return { list: live, loading: true, failed: false };
    if (!server.list) return { list: live, loading: false, failed: true };
    // this device's copy is the freshest for the ones it has (and knows what was just deleted)
    const byId = new Map<string, Expense>();
    for (const e of server.list) byId.set(e.id, e);
    for (const e of live) byId.set(e.id, e);
    return { list: [...byId.values()], loading: false, failed: false };
  }, [complete, live, server, month]);
}
