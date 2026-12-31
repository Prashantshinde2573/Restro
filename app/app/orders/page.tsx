"use client";

import { seatingCharge } from "@/lib/seating";
import { L, dateLocale } from "@/lib/i18n";
import clsx from "clsx";
import { ClaimCheck } from "@/components/claim-check";
import { Check, History, PenLine, Phone, Plus, Printer, RotateCcw, XCircle } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button, Chips, Page, PageHeader, Pill, Sheet, DietMark } from "@/components/ui";
import { StatusPill, channelLabel } from "@/components/channel";
import { BillGroupCard, OrderCard } from "@/components/order-card";
import { startOfDay } from "@/lib/stats";
import { billTotals } from "@/lib/bill-totals";
import dynamic from "next/dynamic";
// the payment sheet (UPI QR, receipts) loads when it is first opened, so this page opens faster
const Checkout = dynamic(() => import("@/components/checkout").then((m) => m.Checkout), { ssr: false });
import { printReceipt } from "@/components/receipt";
import { PaymentSplit, paidSum } from "@/components/payment-split";
import { useToast } from "@/components/toast";
import { orderWhere, tableActions, useTables } from "@/lib/tables";
import { billDiscounts, billOf, billOrdersOf, counterPref, readyToServe, methodLabel, payingOnline, orderActions, paymentsText, pendingClaims, useCan, useCanConfirm, useCurrentOutlet, useMe, useMenu, useOutletOrders, useSettings } from "@/lib/live";
import { closeBill, confirmPayment, markUnpaid, partyOpenOrders, rejectPayment } from "@/lib/billing";
import { PasswordCheck } from "@/components/password-check";
import { CancelPanel, CancelRequestBanner } from "@/components/cancel-panel";
import { isOwner } from "@/lib/access";
import { clock, inr, orderTotal, timeAgo } from "@/lib/format";
import type { Order, OrderStatus, Payment } from "@/lib/types";

type Filter = "open" | "confirm" | "online" | "ready" | "paid" | "all";

export default function OrdersPage() {
  const toast = useToast();
  const list = useOutletOrders();
  const [filter, setFilter] = useState<Filter>("open");
  const [selId, setSelId] = useState<string | null>(null);
  const [pay, setPay] = useState<Order[] | null>(null); // one bill: a table party's open orders, or one order
  const [edit, setEdit] = useState<{ order: Order; rows: Payment[] } | null>(null);
  const menu = useMenu();
  const me = useMe();
  const settings = useSettings();
  const outlet = useCurrentOutlet();
  const [cancelOf, setCancelOf] = useState<{ id: string; idx?: number } | null>(null);
  const myName = me ? (me.role === "owner" ? `${me.name} (Owner)` : me.name) : "Staff";
  const tables = useTables();
  const sel = list.find((o) => o.id === selId) ?? null;
  const canConfirm = useCanConfirm();
  const canEditPay = useCan("editPayment");
  const canCharge = useCan("charge");
  const canCancel = useCan("refund");
  /** open, nothing paid yet, no cancel already waiting for an OK */
  const cancellable = (o: Order) =>
    o.status !== "paid" && o.status !== "cancelled" && !o.payClaim && !o.gateway && !(o.prepaid?.length) && !o.cancelRequest;
  const owner = isOwner(me);
  const [unpayAsk, setUnpayAsk] = useState<Order | null>(null);
  const claims = pendingClaims(list);
  /** Charging an order at a table charges the party's whole bill. */
  /** Paid, but the food isn't out yet: it stays under Open until it's served / picked up. */
  const inKitchen = (o: Order) => o.status === "paid" && !!o.kitchenStatus;
  const billFor = (o: Order) => (o.tableId ? partyOpenOrders(o.tableId, o.partyId ?? "A").filter((x) => !x.payClaim) : [o]);

  // the bill can be taken any time after the order is accepted (not only once served):
  // paid early, it still goes through the kitchen as before
  const chargeable = (o: Order) =>
    canCharge && ["accepted", "preparing", "ready", "served"].includes(o.status) && !o.payClaim && !payingOnline(o) &&
    // early: not while another order on the same bill still waits to be accepted (it must reach the kitchen first)
    (o.status === "served" || !billFor(o).some((x) => x.status === "new"));

  const isOnline = (o: Order) => ["whatsapp", "swiggy", "zomato", "qr"].includes(o.channel);
  const match = (o: Order, f: Filter) =>
    f === "open" ? !["paid", "cancelled"].includes(o.status) || inKitchen(o) : f === "confirm" ? !!o.payClaim && !["paid", "cancelled"].includes(o.status) : f === "online" ? isOnline(o) && !["paid", "cancelled"].includes(o.status) : f === "ready" ? o.status === "ready" || (o.status === "paid" && o.kitchenStatus === "ready") || readyToServe(o).length > 0 : f === "all" ? true : o.status === "paid" && new Date(o.createdAt).getTime() >= startOfDay();
  const shown = useMemo(
    () => list.filter((o) => match(o, filter)).sort((a, b) => Number(b.status === "new") - Number(a.status === "new") || b.number - a.number),
    [list, filter],
  );
  const count = (f: Filter) => list.filter((o) => match(o, f)).length;
  // one card per table bill: a group that ordered, then ordered again, shows as one (not one card per order)
  const paidAtOf = (o: Order) => [...(o.paymentLog ?? [])].reverse().find((e) => /^Paid/.test(e.text))?.at;
  const billKey = (o: Order) => {
    if (!o.tableId && !o.tableName) return o.id;
    const party = o.partyId ?? "A";
    if (!["paid", "cancelled"].includes(o.status)) return `open|${o.tableId ?? o.tableName}|${party}`;
    const at = o.status === "paid" ? paidAtOf(o) : undefined;
    return at ? `paid|${o.tableName}|${party}|${at}` : o.id;
  };
  const cards = useMemo(() => {
    const groups = new Map<string, Order[]>();
    for (const o of shown) {
      const k = billKey(o);
      groups.set(k, [...(groups.get(k) ?? []), o]);
    }
    return [...groups.values()];
  }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps

  // self-service: the guest collects the order at the counter ("Picked up"), table QR orders too
  const selfService = !!outlet.selfService;
  const pickup = (o: Order) => selfService && o.type !== "delivery";
  const setStatus = (o: Order, status: OrderStatus, msg: string) => {
    orderActions.setStatus(o.id, status);
    if (status === "accepted" && o.tableId && o.partyId) tableActions.update(o.tableId, o.partyId, { pendingApproval: false });
    setSelId(null);
    toast(msg);
  };

  // "today" really is today (it used to add up every paid bill ever)
  const today0 = startOfDay();
  const paidTodayList = list.filter((o) => o.status === "paid" && new Date(o.createdAt).getTime() >= today0);
  const paidToday = paidTodayList.reduce((s, o) => s + paidSum(o.payments ?? []), 0);
  const byMethod = (["upi", "cash", "card", "khata"] as const)
    .map((m) => ({
      m,
      amt: paidTodayList.reduce((s, o) => s + (o.payments ?? []).filter((p) => p.method === m).reduce((a, p) => a + p.amount, 0), 0),
    }))
    .filter((x) => x.m !== "khata" || x.amt > 0);
  type Step = { label: string; onClick: () => void; tone?: "primary" | "dark" } | null;
  /** The one next step for a card. */
  const nextStep = (o: Order): Step => {
    // paid already, food still in the kitchen: move it along there (the bill stays paid)
    if (inKitchen(o)) {
      const k = o.kitchenStatus;
      if (k === "accepted") return { label: "Mark cooking", onClick: () => setStatus(o, "preparing", "Kitchen started"), tone: "dark" };
      if (k === "preparing") return { label: "Mark ready", onClick: () => setStatus(o, "ready", "Marked ready"), tone: "dark" };
      return pickup(o) || !o.tableId
        ? { label: "Picked up", onClick: () => setStatus(o, "served", `Token ${o.number} picked up`), tone: "dark" }
        : { label: "Mark served", onClick: () => setStatus(o, "served", "Marked served"), tone: "dark" };
    }
    if (o.payClaim && o.status !== "paid" && o.status !== "cancelled")
      return canConfirm ? { label: "Money received", onClick: () => { confirmPayment(o.payClaim!.id); toast(L("Payment confirmed · #{0} closed", o.number)); } } : null;
    if (payingOnline(o)) return null; // the guest is paying online: it accepts itself once paid
    if (o.status === "new") return { label: "Accept & send to kitchen", onClick: () => setStatus(o, "accepted", "Accepted · KOT sent to kitchen") };
    if (o.status === "accepted") return { label: "Mark cooking", onClick: () => setStatus(o, "preparing", "Kitchen started"), tone: "dark" };
    if (o.status === "preparing") return { label: "Mark ready", onClick: () => setStatus(o, "ready", "Marked ready"), tone: "dark" };
    if (o.status === "ready") return pickup(o) ? { label: "Picked up", onClick: () => setStatus(o, "served", `Token ${o.number} picked up`), tone: "dark" } : { label: "Mark served", onClick: () => setStatus(o, "served", "Marked served"), tone: "dark" };
    if (o.status === "served" && canCharge) return { label: `Charge ${inr(billFor(o).reduce((s, x) => s + billOf(x), 0))}`, onClick: () => setPay(billFor(o)) };
    return null;
  };

  /** After accept: one tap skips cooking and ready, straight to served. */
  const skipStep = (o: Order): Step => {
    if (o.payClaim || payingOnline(o) || (o.status !== "accepted" && o.status !== "preparing")) return null;
    return { label: "Straight to served", onClick: () => setStatus(o, "served", pickup(o) ? `Token ${o.number} picked up` : "Marked served") };
  };

  /** Charge before it is served (served ones already show Charge as their step). */
  const earlyCharge = (o: Order): Step => {
    if (!chargeable(o) || o.status === "served") return null;
    const bill = billFor(o);
    if (!bill.length) return null;
    return { label: `Charge ${inr(bill.reduce((s, x) => s + billOf(x), 0))}`, onClick: () => setPay(bill) };
  };

  return (
    <>
      <PageHeader title={L("Orders")} subtitle={L("{0} open · {1} collected today", count("open"), inr(paidToday))} >
        <Chips
          value={filter}
          onChange={setFilter}
          options={[
            { value: "open", label: "Open", count: count("open") },
            ...(claims.length ? [{ value: "confirm" as Filter, label: "To confirm", count: claims.length }] : []),
            { value: "online", label: "Online & QR", count: count("online") },
            { value: "ready", label: "Ready to serve", count: count("ready") },
            { value: "paid", label: "Paid today", count: count("paid") },
            { value: "all", label: "All orders" },
          ]}
        />
      </PageHeader>
      <Page className="space-y-4">
        {filter === "paid" && (
          <div className={clsx("grid gap-px overflow-hidden rounded-group bg-line/70", byMethod.length > 3 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3")}>
            {byMethod.map(({ m, amt }) => (
              <div key={m} className="bg-surface p-3.5">
                <div className="text-[13px] text-muted">{methodLabel[m]}</div>
                <div className="text-[19px] font-semibold tnum">{inr(amt)}</div>
              </div>
            ))}
          </div>
        )}
        {filter === "all" ? (
          <OrderHistory list={list} where={(o) => orderWhere(o, tables)} onOpen={(o) => setSelId(o.id)} />
        ) : shown.length === 0 ? (
          <div className="rounded-[22px] bg-surface px-5 py-14 text-center">
            <p className="text-[16px] font-semibold">{L("Nothing here right now")}</p>
            <p className="mt-1 text-[14px] text-muted">{filter === "paid" ? L("Paid bills from today show here.") : L("New orders from New order, captains and the QR show up here live.")}</p>
          </div>
        ) : (
          <div className="grid items-start gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {cards.map((g) =>
              g.length === 1 ? (
                <OrderCard
                  key={g[0].id}
                  o={g[0]}
                  where={orderWhere(g[0], tables)}
                  total={g[0].status === "paid" ? paidSum(g[0].payments ?? []) : billOf(g[0])}
                  onOpen={() => setSelId(g[0].id)}
                  action={nextStep(g[0])}
                  charge={earlyCharge(g[0])}
                  skip={skipStep(g[0])}
                />
              ) : (
                <BillGroupCard
                  key={g.map((o) => o.id).join("-")}
                  orders={g}
                  where={orderWhere(g[0], tables)}
                  total={g.reduce((s, o) => s + (o.status === "paid" ? paidSum(o.payments ?? []) : billOf(o)), 0)}
                  onOpen={(o) => setSelId(o.id)}
                  actionOf={nextStep}
                  skipOf={skipStep}
                  charge={g.map(earlyCharge).find(Boolean) ?? null}
                />
              ),
            )}
          </div>
        )}
      </Page>

      <Sheet
        open={!!sel}
        onClose={() => setSelId(null)}
        title={sel ? `#${sel.number} · ${orderWhere(sel, tables)}` : ""}
        footer={
          sel && (
            <div className="flex gap-2">
              {sel.status === "new" && (
                <>
                  <Button variant="danger" size="lg" onClick={() => setStatus(sel, "cancelled", `Order #${sel.number} rejected · the guest sees it on their phone`)}>{L("Reject")}</Button>
                  <Button size="lg" className="flex-1" onClick={() => setStatus(sel, "accepted", "Accepted · KOT sent to kitchen")}>{L("Accept and send to kitchen")}</Button>
                </>
              )}
              {sel.status === "accepted" && <Button size="lg" variant={chargeable(sel) ? "tinted" : undefined} className="flex-1" onClick={() => setStatus(sel, "preparing", "Kitchen started")}>{L("Mark cooking")}</Button>}
              {sel.status === "preparing" && <Button size="lg" variant={chargeable(sel) ? "tinted" : undefined} className="flex-1" onClick={() => setStatus(sel, "ready", "Marked ready")}>{L("Mark ready")}</Button>}
              {sel.status === "ready" && <Button size="lg" variant={chargeable(sel) ? "tinted" : undefined} className="flex-1" onClick={() => setStatus(sel, "served", pickup(sel) ? `Token ${sel.number} picked up` : "Marked served")}>{pickup(sel) ? L("Picked up") : L("Mark served")}</Button>}
              {sel.payClaim && sel.status !== "paid" && sel.status !== "cancelled" ? (
                canConfirm ? (
                  <>
                    <Button variant="plain" size="lg" onClick={() => { rejectPayment(sel.payClaim!.id); setSelId(null); toast(L("Marked not received · the bill is open again")); }}>{L("Not received")}</Button>
                    <Button size="lg" className="flex-1" onClick={() => { confirmPayment(sel.payClaim!.id); setSelId(null); toast(L("Payment confirmed · #{0} closed", sel.number)); }}><Check size={17} /> {L("Money received")}</Button>
                  </>
                ) : null
              ) : chargeable(sel) ? (
                <Button size="lg" className="flex-1" onClick={() => { setPay(billFor(sel)); setSelId(null); }}>{L("Charge")} {inr(billFor(sel).reduce((s, o) => s + billOf(o), 0))}</Button>
              ) : null}
              {inKitchen(sel) && (() => {
                const st = nextStep(sel);
                return st ? <Button size="lg" className="flex-1" onClick={st.onClick}>{L(st.label)}</Button> : null;
              })()}
              {sel.status === "paid" && canEditPay && (
                <Button size="lg" variant="tinted" className="flex-1" onClick={() => setEdit({ order: sel, rows: (sel.payments ?? []).map((p) => ({ ...p })) })}>
                  <PenLine size={17} /> {L("Change how it was paid")}</Button>
              )}
              {sel.status === "paid" && owner && (
                <Button size="lg" variant="plain" onClick={() => setUnpayAsk(sel)}><RotateCcw size={17} /> {L("Mark unpaid")}</Button>
              )}
            </div>
          )
        }
      >
        {sel && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
              <StatusPill status={sel.status} />
              <span>{channelLabel(sel.channel)}</span>·<span>{sel.type}</span>·<span>{new Date(sel.createdAt).getTime() >= today0 ? clock(sel.createdAt) : `${dayName(sel.createdAt)}, ${clock(sel.createdAt)}`}</span>
            </div>
            {sel.status === "new" && sel.channel === "qr" && (
              <p className="rounded-ctl bg-saffron-soft px-3 py-2 text-[13.5px]">
                {L("First order from a new group at this table. Check they're seated, then accept.")}</p>
            )}
            {(sel.customer || sel.guestPhone) && (
              <div className="flex items-center gap-3 rounded-group bg-surface px-4 py-3">
                <Phone size={16} className="text-muted" />
                <span className="flex-1 text-[14.5px]">{sel.customer}{sel.guestPhone && <span className="text-muted"> · +91 {sel.guestPhone}</span>}</span>
                {sel.guestPhone && <Pill tone="jade">{L("Number given")}</Pill>}
              </div>
            )}
            {sel.payClaim && sel.status !== "paid" && sel.status !== "cancelled" && (
              <div className="rounded-ctl bg-saffron-soft px-3 py-2.5 text-[13.5px]">
                <b>{sel.payClaim.by}</b> {L("marked this bill paid ·")} {paymentsText(sel.payClaim.payments)} · {timeAgo(sel.payClaim.at)}.{" "}
                {canConfirm ? L("Check the money came in (UPI app, cash drawer), then confirm.") : L("Waiting for the owner to confirm.")}
                <ClaimCheck claimId={sel.payClaim.id} />
              </div>
            )}
            {sel.cancelRequest && sel.status !== "paid" && sel.status !== "cancelled" && (
              <CancelRequestBanner order={sel} canAnswer={canCancel} by={myName} onDone={(m) => toast(m)} />
            )}
            {sel.status === "cancelled" && (sel.cancelledName || sel.cancelReason) && (
              <p className="rounded-ctl bg-rose-soft px-3 py-2 text-[13.5px] text-rose">
                {L("Cancelled")}{sel.cancelledName ? ` · ${sel.cancelledName}` : ""}{sel.cancelReason ? ` · ${L(sel.cancelReason)}` : ""}
              </p>
            )}
            {sel.payPreference && sel.status !== "paid" && !sel.payClaim && (
              <div className="rounded-ctl bg-sky-soft px-3 py-2 text-[13.5px] text-sky">
                {sel.payPreference === "online"
                  ? payingOnline(sel)
                    ? L("The guest is paying online right now. The order is accepted by itself once the money is in.")
                    : L("The guest started an online payment but didn't finish it. Collect the money before you accept, or cancel the order.")
                  : <>{L("Guest asked for the bill and wants to pay by")} <b>{methodLabel[sel.payPreference]}</b>.</>}
              </div>
            )}
            {sel.status !== "paid" && sel.status !== "cancelled" && !sel.payClaim && !(sel.type !== "dine-in" && sel.payPreference) && (sel.type !== "dine-in" || sel.tableName) && (
              <Link
                href={sel.type === "dine-in"
                  ? `/app/pos?table=${encodeURIComponent(sel.tableName!)}${sel.partyId ? `&party=${sel.partyId}` : ""}&back=${encodeURIComponent("/app/orders")}`
                  : `/app/pos?addTo=${sel.id}&back=${encodeURIComponent("/app/orders")}`}
                className="flex h-11 items-center justify-center gap-1.5 rounded-ctl bg-jade-soft text-[14.5px] font-semibold text-jade-deep"
              >
                <Plus size={17} /> {L("Add more to this order")}
              </Link>
            )}
            <div className="overflow-hidden rounded-group bg-surface">
              {sel.lines.map((l, i) => {
                const m = menu.find((x) => x.id === l.itemId);
                const cancelling = cancelOf?.id === sel.id && cancelOf.idx === i;
                return (
                  <div key={i} className="border-b border-line/70 last:border-0">
                  <div className="flex items-center gap-3 px-4 py-3">
                    {m && <DietMark diet={m.diet} />}
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px]"><b className="tnum">{l.qty}×</b> {l.name}</div>
                      {l.note && <div className="text-[12.5px] text-saffron">{L(l.note)}</div>}
                    </div>
                    {l.servedAt ? (
                      <span className="text-[12px] font-medium text-muted">{L("Served")}</span>
                    ) : l.readyAt && l.done && (sel.status === "accepted" || sel.status === "preparing" || (sel.status === "paid" && (sel.kitchenStatus === "accepted" || sel.kitchenStatus === "preparing"))) ? (
                      <button onClick={() => { orderActions.serveLines(sel.id, i); toast(L("{0} served", l.name)); }} className="inline-flex h-7 items-center gap-1 rounded-[8px] bg-jade px-2.5 text-[12px] font-semibold text-white hover:bg-jade-deep">
                        {L("Ready · Serve")}
                      </button>
                    ) : l.done ? (
                      <span className="text-[12px] font-medium text-jade">{L("Done")}</span>
                    ) : null}
                    <span className="w-16 text-right text-[14px] tnum">{inr(l.qty * l.price)}</span>
                    {cancellable(sel) && !l.servedAt && (
                      <button onClick={() => setCancelOf(cancelling ? null : { id: sel.id, idx: i })} aria-label={L("Cancel {0}", l.name)} title={L("Cancel this dish")} className={clsx("-mr-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition", cancelling ? "bg-rose-soft text-rose" : "text-faint hover:bg-rose-soft hover:text-rose")}>
                        <XCircle size={17} />
                      </button>
                    )}
                  </div>
                  {cancelling && (
                    <div className="px-3 pb-3">
                      <CancelPanel order={sel} idx={i} by={myName} onClose={() => setCancelOf(null)} onDone={(m) => { setCancelOf(null); toast(m); }} />
                    </div>
                  )}
                  </div>
                );
              })}
              {(sel.cancelledLines ?? []).map((l, i) => (
                <div key={`x${i}`} className="flex items-center gap-3 border-t border-line/70 px-4 py-2.5 text-muted">
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] line-through decoration-rose/60"><b className="tnum">{l.qty}×</b> {l.name}</div>
                    <div className="text-[12px]">{L("Cancelled")} · {l.by}{l.approvedBy ? ` · ${L("OK by {0}", l.approvedBy)}` : ""}{l.reason ? ` · ${L(l.reason)}` : ""}</div>
                  </div>
                  <span className="w-16 text-right text-[13px] line-through tnum">{inr(l.qty * l.price)}</span>
                </div>
              ))}
              {(() => {
                const bill = billOrdersOf(sel, list);
                const offs = billDiscounts(bill);
                const paid = sel.status === "paid" ? bill.reduce((s, o) => s + paidSum(o.payments ?? []), 0) : 0;
                return (
                  <>
                    {bill.length > 1 && <div className="border-t border-line/70 px-4 py-2 text-[12.5px] text-muted">{L("One bill with")} {bill.filter((o) => o.id !== sel.id).map((o) => `#${o.number}`).join(", ")}</div>}
                    {offs.map((d, i) => (
                      <div key={i} className="flex justify-between border-t border-line/70 px-4 py-2 text-[14px] text-jade">
                        <span>{L(d.label)}</span>
                        <span className="tnum">−{inr(d.amount)}</span>
                      </div>
                    ))}
                    {sel.status !== "paid" && sel.wantsCoupon && (
                      <div className="border-t border-line/70 px-4 py-2 text-[13.5px] text-jade">{L("Guest applied coupon")} <b>{sel.wantsCoupon}</b> {L("on their phone · it comes off when you charge")}</div>
                    )}
                    {sel.status !== "paid" && sel.wantsReward && (
                      <div className="border-t border-line/70 px-4 py-2 text-[13.5px] text-jade">{L("Guest wants to use their stamp card reward · it comes off when you charge")}</div>
                    )}
                    <div className="flex justify-between bg-sunken/50 px-4 py-3 text-[15px] font-semibold">
                      <span>{sel.status === "paid" ? (bill.length > 1 ? L("Bill paid (all orders)") : L("Bill paid")) : L("Bill incl. GST")}</span>
                      <span className="tnum">{inr(sel.status === "paid" ? paid : billOf(sel))}</span>
                    </div>
                  </>
                );
              })()}
            </div>

            {(sel.status === "paid" || (sel.paymentLog?.length ?? 0) > 0) && (
              <div className="rounded-group bg-surface p-4">
                {sel.status === "paid" && <div className="text-[13px] text-muted">{L("Paid by")}</div>}
                {sel.status === "paid" && (
                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                    <span className="text-[17px] font-semibold">{paymentsText(sel.payments)}</span>
                    {/* paid on the restaurant's own gateway (not a direct UPI to the owner) */}
                    {sel.gateway && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-jade-soft px-2.5 py-0.5 text-[12.5px] font-semibold text-jade-deep" title={L("{0} payment {1}", sel.gateway.provider, sel.gateway.paymentId)}>
                        {L("Online ·")} {sel.gateway.provider === "razorpay" ? L("Razorpay") : L("Cashfree")}
                      </span>
                    )}
                  </div>
                )}
                {sel.paymentLog && sel.paymentLog.length > 0 && (
                  <div className="mt-3 space-y-1.5 border-t border-line pt-3">
                    <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-muted"><History size={13} /> {L("Payment history")}</div>
                    {sel.paymentLog.map((e, i) => (
                      <div key={i} className="text-[13px]">
                        <span className="text-muted">{clock(e.at)} · {e.by}:</span> {e.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="plain"
                onClick={() => {
                  // the whole bill (a table's rounds paid together), with its discounts
                  const bill = billOrdersOf(sel, list);
                  const lines = bill.flatMap((o) => o.lines);
                  const offs = billDiscounts(bill);
                  const sub = orderTotal(lines);
                  const extra = bill.flatMap((o) => o.charges ?? []);
                  const ok = printReceipt({
                    settings, outletName: outlet.name, label: orderWhere(sel, tables), billNo: sel.number,
                    lines: lines.map((l) => ({ name: l.name, qty: l.qty, price: l.price })),
                    totals: billTotals(sub, Math.min(sub, offs.reduce((s, d) => s + d.amount, 0)), extra.reduce((s, c) => s + c.amount, 0)),
                    discounts: offs,
                    charges: extra,
                    payments: bill.flatMap((o) => o.payments ?? []),
                  });
                  if (!ok) toast(L("Allow pop-ups for this site to print"));
                }}
              >
                <Printer size={16} /> {L("Print bill")}</Button>
              {cancellable(sel) && (
                <Button variant="plain" onClick={() => setCancelOf(cancelOf?.id === sel.id && cancelOf.idx === undefined ? null : { id: sel.id })}><XCircle size={16} /> {L("Cancel order")}</Button>
              )}
            </div>
            {cancelOf?.id === sel.id && cancelOf.idx === undefined && (
              <CancelPanel order={sel} by={myName} onClose={() => setCancelOf(null)} onDone={(m) => { setCancelOf(null); toast(m); }} />
            )}
          </div>
        )}
      </Sheet>

      {/* change how a paid bill was settled */}
      <Sheet
        open={!!edit}
        onClose={() => setEdit(null)}
        title={L("Change payment")}
        footer={
          edit && (
            <Button
              size="lg"
              className="w-full"
              disabled={paidSum(edit.rows) !== paidSum(edit.order.payments ?? []) || edit.rows.some((r) => r.amount <= 0)}
              onClick={() => {
                orderActions.editPayment(edit.order.id, edit.rows, myName);
                setEdit(null);
                toast(L("Payment updated · change saved in history"));
              }}
            >
              {L("Save ·")} {paymentsText(edit.rows.filter((r) => r.amount > 0))}
            </Button>
          )
        }
      >
        {edit && (
          <div className="space-y-4">
            <p className="text-[14px] text-muted">
              {L("Bill #")}{edit.order.number} · {inr(paidSum(edit.order.payments ?? []))}{L(". Changes are logged with your name.")}</p>
            <PaymentSplit total={paidSum(edit.order.payments ?? [])} rows={edit.rows} onChange={(rows) => setEdit({ ...edit, rows })} />
            {edit.order.paymentLog?.length ? <p className="text-[12.5px] text-faint">{L("Last change")} {timeAgo(edit.order.paymentLog[edit.order.paymentLog.length - 1].at)}</p> : null}
          </div>
        )}
      </Sheet>

      <Checkout
        open={!!pay}
        onClose={() => setPay(null)}
        subtotal={pay ? pay.reduce((s, o) => s + orderTotal(o.lines), 0) : 0}
        label={pay?.[0] ? orderWhere(pay[0], tables) : ""}
        preferred={pay ? counterPref(pay) : undefined}
        prepaid={pay?.flatMap((o) => o.prepaid ?? [])}
        lines={pay?.flatMap((o) => o.lines.map((l) => ({ name: l.name, qty: l.qty, price: l.price })))}
        billNo={pay?.[0]?.number}
        couponCode={pay?.find((o) => o.wantsCoupon)?.wantsCoupon}
        onCoupon={(code) => { if (pay?.length) orderActions.askCoupon(pay.map((o) => o.id), code); }}
        seating={() => (pay?.[0]?.tableId ? seatingCharge(tables.find((x) => x.id === pay[0].tableId)?.hourly, pay) : null)}
        guest={(() => {
          const o = pay?.find((x) => x.guestPhone);
          return o ? { name: o.customer, phone: o.guestPhone } : undefined;
        })()}
        onPaid={(payments, extra) => {
          if (!pay?.length) return;
          const o = pay[0];
          return closeBill({ ids: pay.map((x) => x.id), payments, by: myName, tableId: o.tableId, partyId: o.tableId ? o.partyId ?? "A" : undefined, discount: extra?.discount, coupon: extra?.coupon, discounts: extra?.discounts, charges: extra?.charges });
        }}
      />

      <PasswordCheck
        open={!!unpayAsk}
        onClose={() => setUnpayAsk(null)}
        title={unpayAsk ? L("Mark #{0} unpaid?", unpayAsk.number) : ""}
        body={unpayAsk ? L("{0} comes off today's sales and the bill opens again{1}. This is saved in the activity log.", paymentsText(unpayAsk.payments), unpayAsk.tableId ? " on its table" : "") : ""}
        confirmLabel={L("Mark unpaid")}
        onConfirmed={() => {
          if (!unpayAsk) return;
          // a table bill can span several orders paid together: open all of them
          const group = unpayAsk.tableId
            ? list.filter((o) => o.status === "paid" && o.tableId === unpayAsk.tableId && (o.partyId ?? "A") === (unpayAsk.partyId ?? "A") && o.paymentLog?.at(-1)?.at === unpayAsk.paymentLog?.at(-1)?.at).map((o) => o.id)
            : [unpayAsk.id];
          markUnpaid(group.length ? group : [unpayAsk.id]);
          setUnpayAsk(null);
          setSelId(null);
          toast(L("#{0} is unpaid again", unpayAsk.number));
        }}
      />
    </>
  );
}

/* ---------------- All orders: every order, by day ---------------- */
type Range = "today" | "yesterday" | "7d" | "30d" | "all";
type StatusF = "any" | "paid" | "open" | "cancelled";
const DAY = 86_400_000;
const dayName = (iso: string | number) => new Date(iso).toLocaleDateString(dateLocale(), { weekday: "short", day: "numeric", month: "short", year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : "numeric" });

function OrderHistory({ list, where, onOpen }: { list: Order[]; where: (o: Order) => string; onOpen: (o: Order) => void }) {
  const [range, setRange] = useState<Range>("7d");
  const [status, setStatus] = useState<StatusF>("any");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(80);
  const t0 = startOfDay();
  const from = range === "today" ? t0 : range === "yesterday" ? t0 - DAY : range === "7d" ? t0 - 6 * DAY : range === "30d" ? t0 - 29 * DAY : 0;
  const to = range === "yesterday" ? t0 : Infinity;
  const amountOf = (o: Order) => (o.status === "paid" ? paidSum(o.payments ?? []) : billOf(o));

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase().replace(/^#/, "");
    return list
      .filter((o) => {
        const t = new Date(o.createdAt).getTime();
        if (t < from || t >= to) return false;
        if (status === "paid" && o.status !== "paid") return false;
        if (status === "cancelled" && o.status !== "cancelled") return false;
        if (status === "open" && (o.status === "paid" || o.status === "cancelled")) return false;
        if (!term) return true;
        const hay = [String(o.number), where(o), o.customer ?? "", o.guestPhone ?? "", o.staff ?? "", ...o.lines.map((l) => l.name)].join(" ").toLowerCase();
        return hay.includes(term);
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [list, from, to, status, q, where]);

  const paidRows = rows.filter((o) => o.status === "paid");
  const total = paidRows.reduce((s, o) => s + amountOf(o), 0);
  const visible = rows.slice(0, limit);
  const groups: { day: number; items: Order[] }[] = [];
  for (const o of visible) {
    const d = startOfDay(new Date(o.createdAt));
    const g = groups[groups.length - 1];
    if (g && g.day === d) g.items.push(o);
    else groups.push({ day: d, items: [o] });
  }
  const dayTotals = (day: number) => {
    const all = rows.filter((o) => startOfDay(new Date(o.createdAt)) === day);
    return { n: all.length, paid: all.filter((o) => o.status === "paid").reduce((s, o) => s + amountOf(o), 0) };
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_180px_180px]">
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setLimit(80); }}
          placeholder={L("Search order no., table, guest, phone, dish…")}
          aria-label={L("Search orders")}
          className="col-span-2 h-11 w-full rounded-ctl bg-surface px-4 text-[15px] outline-none ring-1 ring-line placeholder:text-faint focus:ring-1 focus:ring-jade/40 sm:col-span-1"
        />
        <select
          value={range}
          onChange={(e) => { setRange(e.target.value as Range); setLimit(80); }}
          aria-label={L("Time range")}
          className="h-11 w-full rounded-ctl bg-surface pl-4 text-[15px] font-medium outline-none ring-1 ring-line focus:ring-1 focus:ring-jade/40"
        >
          <option value="today">{L("Today")}</option>
          <option value="yesterday">{L("Yesterday")}</option>
          <option value="7d">{L("Last 7 days")}</option>
          <option value="30d">{L("Last 30 days")}</option>
          <option value="all">{L("All time")}</option>
        </select>
        <select
          value={status}
          onChange={(e) => { setStatus(e.target.value as StatusF); setLimit(80); }}
          aria-label={L("Order status")}
          className="h-11 w-full rounded-ctl bg-surface pl-4 text-[15px] font-medium outline-none ring-1 ring-line focus:ring-1 focus:ring-jade/40"
        >
          <option value="any">{L("Any status")}</option>
          <option value="paid">{L("Paid")}</option>
          <option value="open">{L("Not paid yet")}</option>
          <option value="cancelled">{L("Cancelled")}</option>
        </select>
      </div>
      <div className="-mt-1 px-1 text-[13.5px] text-muted">
        <b className="text-ink tnum">{rows.length}</b> {L("orders ·")} <b className="text-ink tnum">{inr(total)}</b> {L("paid")}</div>

      {rows.length === 0 ? (
        <div className="rounded-[22px] bg-surface px-5 py-14 text-center">
          <p className="text-[16px] font-semibold">{L("No orders found")}</p>
          <p className="mt-1 text-[14px] text-muted">{L("Try a longer time range, another status, or a different search.")}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => {
            const dt = dayTotals(g.day);
            return (
              <section key={g.day} className="overflow-hidden rounded-group bg-surface">
                <div className="flex items-baseline justify-between gap-3 border-b border-line/70 bg-sunken/40 px-4 py-2.5">
                  <span className="text-[14px] font-semibold">{g.day === t0 ? L("Today") : g.day === t0 - DAY ? L("Yesterday") : dayName(g.day)}</span>
                  <span className="text-[12.5px] text-muted tnum">{dt.n} {L("orders ·")} {inr(dt.paid)} {L("paid")}</span>
                </div>
                {g.items.map((o) => (
                  <button key={o.id} onClick={() => onOpen(o)} className="flex w-full items-center gap-3 border-b border-line/60 px-4 py-3 text-left last:border-0 hover:bg-sunken/40">
                    <span className="w-14 shrink-0 text-[14px] font-semibold tnum">#{o.number || "—"}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14.5px] font-medium">{where(o)}{o.customer && !where(o).includes(o.customer) ? <span className="text-muted"> · {o.customer}</span> : null}</span>
                      <span className="block truncate text-[12.5px] text-muted">
                        {clock(o.createdAt)} · {o.lines.reduce((s, l) => s + l.qty, 0)} {L("items ·")} {o.status === "paid" && o.payments?.length ? `${o.gateway ? L("Online · ") : ""}${paymentsText(o.payments)}` : channelLabel(o.channel)}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className={clsx("text-[15px] font-semibold tnum", o.status === "cancelled" && "text-faint line-through")}>{inr(amountOf(o))}</span>
                      <StatusPill status={o.status} />
                    </span>
                  </button>
                ))}
              </section>
            );
          })}
          {rows.length > limit && (
            <Button variant="plain" className="w-full" onClick={() => setLimit((n) => n + 80)}>{L("Show more ·")} {rows.length - limit} {L("left")}</Button>
          )}
        </div>
      )}
    </div>
  );
}
