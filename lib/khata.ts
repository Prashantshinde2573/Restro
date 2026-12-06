"use client";

// Khata: regular guests who pay later. Accounts and their lines (bills + payments) are kept in
// Supabase (khata_accounts, khata_entries); the sums are in khata-math.ts.
import { logActivity } from "./live";
import { createStore } from "./store";
import { inr } from "./format";
import { khataBillFor, khataDay } from "./khata-math";
import type { KhataAccount, KhataEntry, Order } from "./types";

const accountStore = createStore<KhataAccount[]>([], "khataAccounts", { kind: "collection", coll: "khata_accounts" });
const entryStore = createStore<KhataEntry[]>([], "khataEntries", { kind: "collection", coll: "khata_entries" });
export const useKhataAccounts = () => accountStore.use();
export const useKhataEntries = () => entryStore.use();
export const getKhataAccounts = () => accountStore.get();

const newId = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const cleanPhone = (s: string) => s.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "").slice(0, 10);

export const khataActions = {
  add(a: { name: string; phone: string; note?: string; outletId: string; by: string }): KhataAccount {
    const x: KhataAccount = { id: newId("k"), name: a.name.trim(), phone: cleanPhone(a.phone), note: a.note?.trim() || undefined, outletId: a.outletId, by: a.by, createdAt: new Date().toISOString() };
    accountStore.set([x, ...accountStore.get()]);
    logActivity("khata", `New khata: ${x.name}${x.phone ? ` (${x.phone})` : ""}`, x.outletId);
    return x;
  },
  update(id: string, patch: Partial<Pick<KhataAccount, "name" | "phone" | "note" | "closed">>) {
    const old = accountStore.get().find((a) => a.id === id);
    if (!old) return;
    const next = { ...old, ...patch, ...(patch.phone !== undefined ? { phone: cleanPhone(patch.phone) } : {}) };
    accountStore.set(accountStore.get().map((a) => (a.id === id ? next : a)));
    logActivity("khata", patch.closed !== undefined ? `${patch.closed ? "Closed" : "Opened again"} khata: ${old.name}` : `Changed khata: ${old.name}`, old.outletId);
  },
  /** Money paid into a khata. */
  receive(a: KhataAccount, amount: number, mode: "cash" | "upi" | "card", by: string, note?: string) {
    const at = new Date().toISOString();
    const e: KhataEntry = { id: newId("p"), accountId: a.id, kind: "payment", amount, date: khataDay(at), at, mode, note: note?.trim() || undefined, by, outletId: a.outletId };
    entryStore.set([e, ...entryStore.get()]);
    logActivity("khata", `${a.name} paid ${inr(amount)} on khata (${mode.toUpperCase()})`, a.outletId);
    return e;
  },
  /** Take back a payment added by mistake. */
  removePayment(id: string, by: string) {
    const e = entryStore.get().find((x) => x.id === id && x.kind === "payment");
    if (!e) return;
    entryStore.set(entryStore.get().filter((x) => x.id !== id));
    const a = accountStore.get().find((x) => x.id === e.accountId);
    logActivity("khata", `Removed a khata payment of ${inr(e.amount)}${a ? ` from ${a.name}` : ""} (by ${by})`, e.outletId);
  },
};

/**
 * Keep the khata lines of these orders in step with how they were paid. Called whenever an order's
 * payments change (paid, payment changed, marked unpaid). One line per order: `b-<orderId>`.
 */
export function syncKhataBills(orders: readonly Order[], by: string) {
  if (!orders.length) return;
  const all = entryStore.get();
  const byId = new Map(all.map((e) => [e.id, e]));
  let changed = false;
  const next = all.slice();
  for (const o of orders) {
    const id = `b-${o.id}`;
    const want = khataBillFor(o);
    const have = byId.get(id);
    if (!want) {
      if (have) {
        const i = next.findIndex((e) => e.id === id);
        if (i >= 0) next.splice(i, 1);
        changed = true;
      }
      continue;
    }
    // the line lives in the guest's outlet (an order made offline may not carry one)
    const acct = accountStore.get().find((x) => x.id === want.accountId);
    const line: KhataEntry = { ...want, outletId: acct?.outletId ?? want.outletId, by: have?.by ?? by };
    if (!have || have.amount !== line.amount || have.accountId !== line.accountId || have.date !== line.date || have.outletId !== line.outletId) {
      const i = next.findIndex((e) => e.id === id);
      if (i >= 0) next[i] = line;
      else next.unshift(line);
      changed = true;
    }
  }
  if (changed) entryStore.set(next);
}
