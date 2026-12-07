"use client";

// Khata: regular guests who pay later. See who owes what, take money in, and send each guest
// their day's khata on WhatsApp.
import clsx from "clsx";
import { FileText, MessageCircle, Plus, Search, Trash2 } from "lucide-react";
import { ReportBuilder } from "@/components/report-builder";
import { useMemo, useState } from "react";
import { L, dateLocale } from "@/lib/i18n";
import { inr } from "@/lib/format";
import { useAccount, useCan, useCurrentOutlet, useMe } from "@/lib/live";
import { cleanPhone, khataActions, useKhataAccounts, useKhataEntries } from "@/lib/khata";
import { balances, billsOn, khataDay, khataMessage, waNumber } from "@/lib/khata-math";
import { isOwner } from "@/lib/access";
import { Button, Field, Hint, Page, PageHeader, Segmented, Sheet, inputCls } from "@/components/ui";
import { useToast } from "@/components/toast";
import type { KhataAccount } from "@/lib/types";

type Mode = "cash" | "upi" | "card";
const MODES: { value: Mode; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
  { value: "card", label: "Card" },
];

export default function KhataPage() {
  const toast = useToast();
  const outlet = useCurrentOutlet();
  const me = useMe();
  const account = useAccount();
  const canCharge = useCan("charge");
  const khataAccountsAll = useKhataAccounts();
  const khataEntriesAll = useKhataEntries();
  const accounts = khataAccountsAll.filter((a) => a.outletId === outlet.id);
  const entries = khataEntriesAll.filter((e) => e.outletId === outlet.id);
  const bal = useMemo(() => balances(entries), [entries]);
  const today = khataDay();
  const by = me?.name ?? "Owner";

  const [q, setQ] = useState("");
  const [showClosed, setShowClosed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ id?: string; name: string; phone: string; note: string } | null>(null);
  const [pay, setPay] = useState<{ amount: string; mode: Mode; note: string } | null>(null);
  const [todayOpen, setTodayOpen] = useState(false);
  const [sent, setSent] = useState<string[]>([]);
  const [undo, setUndo] = useState<string | null>(null);
  const [repPick, setRepPick] = useState(false);
  const [rep, setRep] = useState<null | { from: number; end: number; text: string }>(null);
  const pickRange = (k: "month" | "last" | "all") => {
    const n = new Date();
    const m0 = new Date(n.getFullYear(), n.getMonth(), 1).getTime();
    const l0 = new Date(n.getFullYear(), n.getMonth() - 1, 1).getTime();
    const first = Math.min(Date.now(), ...entries.map((e) => new Date(e.at).getTime()));
    const r =
      k === "month" ? { from: m0, end: Date.now(), text: new Date(m0).toLocaleDateString("en-IN", { month: "long", year: "numeric" }) }
      : k === "last" ? { from: l0, end: m0 - 1, text: new Date(l0).toLocaleDateString("en-IN", { month: "long", year: "numeric" }) }
      : { from: first, end: Date.now(), text: "All time" };
    setRepPick(false);
    setRep(r);
  };

  const dueOf = (id: string) => bal.get(id)?.due ?? 0;
  const term = q.trim().toLowerCase();
  const list = accounts
    .filter((a) => (showClosed ? a.closed : !a.closed))
    .filter((a) => !term || a.name.toLowerCase().includes(term) || (term.replace(/\D/g, "") && a.phone.includes(term.replace(/\D/g, ""))))
    .sort((a, b) => dueOf(b.id) - dueOf(a.id) || a.name.localeCompare(b.name));
  const totalDue = accounts.reduce((s, a) => s + Math.max(0, dueOf(a.id)), 0);
  const givenToday = entries.filter((e) => e.kind === "bill" && e.date === today).reduce((s, e) => s + e.amount, 0);
  const inToday = entries.filter((e) => e.kind === "payment" && e.date === today).reduce((s, e) => s + e.amount, 0);
  const todays = accounts.filter((a) => billsOn(entries, a.id, today).count > 0);

  const sel = accounts.find((a) => a.id === openId) ?? null;
  const selBal = sel ? bal.get(sel.id) : undefined;
  const lines = sel
    ? entries.filter((e) => e.accountId === sel.id).sort((a, b) => b.at.localeCompare(a.at))
    : [];

  const restaurant = account.name || outlet.name || "Restropi";
  const messageFor = (a: KhataAccount) =>
    khataMessage(L as (s: string, ...a: (string | number)[]) => string, { name: a.name, restaurant, today: billsOn(entries, a.id, today), due: dueOf(a.id), rs: inr });
  const sendWa = (a: KhataAccount) => {
    const n = waNumber(a.phone);
    if (!n) return toast(L("Add a 10-digit WhatsApp number for {0} first.", a.name));
    window.open(`https://wa.me/${n}?text=${encodeURIComponent(messageFor(a))}`, "_blank", "noopener");
    setSent((x) => [...new Set([...x, a.id])]);
  };

  const amt = pay ? Number(pay.amount) : NaN;
  const payOk = Number.isFinite(amt) && amt > 0 && amt <= 10_00_000;
  const phoneOk = !!edit && cleanPhone(edit.phone).length === 10;
  const dupe = edit && phoneOk ? accounts.find((a) => a.phone === cleanPhone(edit.phone) && a.id !== edit.id) : undefined;
  const editOk = !!edit && edit.name.trim().length >= 2 && phoneOk && !dupe;
  const dayText = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" }) + " · " + new Date(iso).toLocaleTimeString(dateLocale(), { hour: "numeric", minute: "2-digit" });

  return (
    <>
      <PageHeader
        title={L("Khata")}
        subtitle={outlet.name}
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant="tinted" onClick={() => setRepPick(true)}><FileText size={16} /> {L("Report")}</Button>
            {canCharge && <Button size="sm" onClick={() => setEdit({ name: "", phone: "", note: "" })}><Plus size={16} /> {L("New khata")}</Button>}
          </div>
        }
      >
        <div className="flex items-center gap-2">
          <Segmented value={showClosed ? "closed" : "open"} onChange={(v) => setShowClosed(v === "closed")} options={[{ value: "open", label: "Active" }, { value: "closed", label: "Closed" }]} />
          <Hint align="left">{L("Regular guests who pay later. At billing pick Khata and the guest; the bill goes on their khata. When they pay, tap the guest and Receive payment.")}</Hint>
        </div>
      </PageHeader>
      <Page className="space-y-5">
        <div className="grid grid-cols-3 gap-px overflow-hidden rounded-group bg-line/70">
          {[
            { l: L("Total due"), v: totalDue, strong: true },
            { l: L("On khata today"), v: givenToday },
            { l: L("Paid in today"), v: inToday },
          ].map((x) => (
            <div key={x.l} className="bg-surface px-4 py-3">
              <div className="text-[12.5px] text-muted">{x.l}</div>
              <div className={clsx("mt-0.5 text-[20px] font-semibold tnum", x.strong && x.v > 0 && "text-rose")}>{inr(x.v)}</div>
            </div>
          ))}
        </div>

        {todays.length > 0 && (
          <button onClick={() => setTodayOpen(true)} className="flex w-full items-center gap-3 rounded-group bg-[#25D366]/10 px-4 py-3 text-left ring-1 ring-[#25D366]/30">
            <MessageCircle size={20} className="text-[#1a9e4b]" />
            <span className="flex-1">
              <span className="block text-[15px] font-semibold">{L("Send today's khata on WhatsApp")}</span>
              <span className="block text-[12.5px] text-muted">{L("{0} guest(s) had a bill on khata today", todays.length)}{sent.length ? ` · ${L("{0} sent", todays.filter((a) => sent.includes(a.id)).length)}` : ""}</span>
            </span>
          </button>
        )}

        <div className="overflow-hidden rounded-group bg-surface">
          <div className="flex items-center gap-2 border-b border-line/80 px-4 py-2.5">
            <Search size={16} className="text-muted" />
            <input className="h-9 flex-1 bg-transparent text-[15px] outline-none" placeholder={L("Search name or number")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={L("Search khata")} />
          </div>
          {list.map((a) => {
            const b = bal.get(a.id);
            const due = b?.due ?? 0;
            return (
              <button key={a.id} onClick={() => setOpenId(a.id)} className="flex w-full items-center gap-3 border-b border-line/70 px-4 py-3 text-left last:border-0 hover:bg-sunken/40">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-jade-soft text-[14px] font-semibold text-jade-deep">{a.name.slice(0, 1).toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{a.name}</span>
                  <span className="block text-[12.5px] text-muted">{a.phone || L("No number")}{b?.lastAt ? ` · ${L("last")} ${new Date(b.lastAt).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" })}` : ""}</span>
                </span>
                <span className="text-right">
                  <span className={clsx("block text-[16px] font-semibold tnum", due > 0 ? "text-rose" : due < 0 ? "text-jade-deep" : "text-muted")}>{due < 0 ? `+${inr(-due)}` : inr(due)}</span>
                  <span className="block text-[11.5px] text-muted">{due > 0 ? L("due") : due < 0 ? L("advance") : L("clear")}</span>
                </span>
              </button>
            );
          })}
          {!list.length && (
            <p className="px-4 py-6 text-center text-[14px] text-muted">
              {showClosed ? L("No closed khata.") : accounts.length ? L("No khata matches.") : L("No khata yet. Add a regular guest, or pick Khata when you charge a bill.")}
            </p>
          )}
        </div>
      </Page>

      {/* one guest's khata */}
      <Sheet open={!!sel} onClose={() => { setOpenId(null); setUndo(null); }} title={sel?.name ?? ""} wide>
        {sel && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3 rounded-group bg-surface p-4">
              <div>
                <div className="text-[12.5px] text-muted">{(selBal?.due ?? 0) < 0 ? L("Paid in advance") : L("Due now")}</div>
                <div className={clsx("text-[28px] font-semibold tnum", (selBal?.due ?? 0) > 0 ? "text-rose" : "text-jade-deep")}>{inr(Math.abs(selBal?.due ?? 0))}</div>
                <div className="text-[12.5px] text-muted">{L("Bills {0} · Paid {1}", inr(selBal?.billed ?? 0), inr(selBal?.paid ?? 0))}</div>
              </div>
              <div className="text-right text-[13px] text-muted">{sel.phone || L("No number")}{sel.note ? <div>{sel.note}</div> : null}</div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {canCharge && !sel.closed && <Button onClick={() => setPay({ amount: (selBal?.due ?? 0) > 0 ? String(selBal!.due) : "", mode: "cash", note: "" })}>{L("Receive payment")}</Button>}
              <Button className="!bg-[#25D366] hover:!bg-[#1fb757]" onClick={() => sendWa(sel)}><MessageCircle size={16} /> {L("WhatsApp")}</Button>
              {canCharge && <Button variant="tinted" onClick={() => setEdit({ id: sel.id, name: sel.name, phone: sel.phone, note: sel.note ?? "" })}>{L("Edit")}</Button>}
            </div>

            <div>
              <div className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">{L("History")}</div>
              <div className="overflow-hidden rounded-group bg-surface">
                {lines.map((e) => (
                  <div key={e.id} className="flex items-center gap-3 border-b border-line/70 px-4 py-3 last:border-0">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14.5px]">{e.kind === "bill" ? (e.orderNo ? L("Bill #{0}", e.orderNo) : L("Bill")) : L("Paid · {0}", (e.mode ?? "cash").toUpperCase())}</span>
                      <span className="block text-[12px] text-muted">{dayText(e.at)} · {e.by}{e.note ? ` · ${e.note}` : ""}</span>
                    </span>
                    <span className={clsx("text-[15px] font-semibold tnum", e.kind === "bill" ? "text-ink" : "text-jade-deep")}>{e.kind === "bill" ? `+${inr(e.amount)}` : `−${inr(e.amount)}`}</span>
                    {e.kind === "payment" && canCharge && (isOwner(me) || e.by === by) && (
                      undo === e.id ? (
                        <button className="text-[13px] font-semibold text-rose" onClick={() => { khataActions.removePayment(e.id, by); setUndo(null); toast(L("Payment removed")); }}>{L("Remove?")}</button>
                      ) : (
                        <button aria-label={L("Remove payment")} className="p-1 text-faint hover:text-rose" onClick={() => setUndo(e.id)}><Trash2 size={15} /></button>
                      )
                    )}
                  </div>
                ))}
                {!lines.length && <p className="px-4 py-4 text-[14px] text-muted">{L("Nothing yet. Bills put on this khata show here.")}</p>}
              </div>
              <p className="mt-2 px-1 text-[12px] text-muted">{L("A bill changed to cash or UPI, or marked unpaid, leaves the khata by itself.")}</p>
            </div>
            {canCharge && (
              <button
                className={clsx("text-[13.5px] font-semibold", sel.closed ? "text-jade" : "text-muted")}
                onClick={() => {
                  if (!sel.closed && (selBal?.due ?? 0) > 0) return toast(L("Clear the due amount before closing this khata."));
                  khataActions.update(sel.id, { closed: !sel.closed });
                  toast(sel.closed ? L("Khata opened again") : L("Khata closed"));
                }}
              >
                {sel.closed ? L("Open this khata again") : L("Close this khata")}
              </button>
            )}
          </div>
        )}
      </Sheet>

      {/* money in */}
      <Sheet open={!!pay && !!sel} onClose={() => setPay(null)} title={sel ? L("Payment from {0}", sel.name) : ""}>
        {pay && sel && (
          <div className="space-y-4">
            <Field label={L("Amount")}>
              <input className={inputCls} inputMode="decimal" autoFocus value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value.replace(/[^\d.]/g, "") })} />
            </Field>
            <Field label={L("Paid by")}>
              <Segmented className="w-full" value={pay.mode} onChange={(v) => setPay({ ...pay, mode: v })} options={MODES} />
            </Field>
            <Field label={L("Note (optional)")}>
              <input className={inputCls} value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} placeholder={L("Weekly payment")} />
            </Field>
            {payOk && (
              <p className="text-[13.5px] text-muted">{L("Due after this")}: <b className="text-ink">{inr(Math.round(((selBal?.due ?? 0) - amt) * 100) / 100)}</b>{pay.mode === "cash" ? ` · ${L("goes in today's drawer")}` : ""}</p>
            )}
            <Button
              className="w-full"
              disabled={!payOk}
              onClick={() => {
                khataActions.receive(sel, Math.round(amt * 100) / 100, pay.mode, by, pay.note);
                setPay(null);
                toast(L("{0} received from {1}", inr(amt), sel.name));
              }}
            >
              {L("Save payment")}
            </Button>
          </div>
        )}
      </Sheet>

      {/* add / edit a guest */}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? L("Edit khata") : L("New khata")}>
        {edit && (
          <div className="space-y-4">
            <Field label={L("Guest's name")}>
              <input className={inputCls} autoFocus value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </Field>
            <Field label={L("WhatsApp number (10 digits)")}>
              <input className={inputCls} inputMode="tel" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
            </Field>
            {edit.phone && !phoneOk && <p className="-mt-2 text-[13px] text-rose">{L("Enter a 10-digit mobile number.")}</p>}
            {dupe && <p className="-mt-2 text-[13px] text-rose">{L("{0} already has a khata with this number.", dupe.name)}</p>}
            <Field label={L("Note (optional)")}>
              <input className={inputCls} value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} placeholder={L("Office near the bus stand")} />
            </Field>
            <Button
              className="w-full"
              disabled={!editOk}
              onClick={() => {
                if (edit.id) khataActions.update(edit.id, { name: edit.name.trim(), phone: edit.phone, note: edit.note.trim() || undefined });
                else {
                  const a = khataActions.add({ name: edit.name, phone: edit.phone, note: edit.note, outletId: outlet.id, by });
                  setOpenId(a.id);
                }
                setEdit(null);
                toast(L("Saved"));
              }}
            >
              {L("Save")}
            </Button>
          </div>
        )}
      </Sheet>

      {/* khata report: pick the period, then PDF or Excel */}
      <Sheet open={repPick} onClose={() => setRepPick(false)} title={L("Khata report")}>
        <div className="space-y-2">
          <p className="pb-1 text-[13.5px] text-muted">{L("Each guest: put on khata and paid in that period, and what they owe now.")}</p>
          {([["month", L("This month")], ["last", L("Last month")], ["all", L("All time")]] as const).map(([k, l]) => (
            <Button key={k} variant="tinted" className="w-full" onClick={() => pickRange(k)}>{l}</Button>
          ))}
        </div>
      </Sheet>
      {rep && (
        <ReportBuilder
          open
          onClose={() => setRep(null)}
          orders={[]}
          from={rep.from}
          end={rep.end}
          rangeText={rep.text}
          business={account.name}
          outletName={outlet.name}
          menu={[]}
          cats={[]}
          only={["khata"]}
          title={L("Khata report")}
          extra={{ outletId: outlet.id, khata: { accounts: khataAccountsAll, entries: khataEntriesAll } }}
        />
      )}

      {/* today's WhatsApp messages */}
      <Sheet open={todayOpen} onClose={() => setTodayOpen(false)} title={L("Today's khata on WhatsApp")}>
        <div className="space-y-3">
          <p className="text-[13.5px] text-muted">{L("Tap Send for each guest. WhatsApp opens with the message ready; press send there.")}</p>
          <div className="overflow-hidden rounded-group bg-surface">
            {todays.map((a) => {
              const t = billsOn(entries, a.id, today);
              const done = sent.includes(a.id);
              return (
                <div key={a.id} className="flex items-center gap-3 border-b border-line/70 px-4 py-3 last:border-0">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium">{a.name}</span>
                    <span className="block text-[12.5px] text-muted">{L("Today {0} · due {1}", inr(t.amount), inr(dueOf(a.id)))}</span>
                  </span>
                  <Button size="sm" variant={done ? "tinted" : "primary"} className={done ? "" : "!bg-[#25D366] hover:!bg-[#1fb757]"} onClick={() => sendWa(a)}>
                    {done ? L("Sent ✓") : L("Send")}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      </Sheet>
    </>
  );
}
