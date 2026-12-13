"use client";

import { L } from "@/lib/i18n";
// Ping the team when something needs them:
//   • any new order taken on another phone, tablet or from a guest's QR (every outlet you work in)
//   • a guest asking for the bill
//   • a bill marked paid that needs the owner's OK (for people who can confirm)
//   • a payment you marked that the owner did NOT confirm
//   • an order the kitchen marked ready (for waiters / order takers)
//   • a new order for the kitchen (kitchen staff, on any screen)
//   • a guest review of 3 stars or less (owner / guests access)
// Sound + a toast, a phone/desktop notification when the browser allows it, and
// a line in the bell list. Things already there when the app opens never ping.
// The sound can be muted on each device (components/sound.ts).
import { BellRing, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useFresh } from "@/lib/store";
import { inOutlet } from "@/lib/access";
import { createdHere, inKitchen, payingOnline, readyToServe, paymentsText, pendingClaims, useCan, useCanConfirm, useAllFeedback, useCurrentOutlet, useMe, useOrders, useOutlets } from "@/lib/live";
import { orderWhere, useAllTables } from "@/lib/tables";
import { pushNotice, type Notice } from "./notifications";
import { useToast } from "./toast";
import type { Order } from "@/lib/types";

export { chime } from "./sound";
import { chime, isQuiet, type SoundEvent } from "./sound";

function notify(title: string, body: string) {
  try {
    if (!isQuiet() && "Notification" in window && Notification.permission === "granted" && document.visibilityState !== "visible") new Notification(title, { body, icon: "/brand/icon-192.png", tag: title + body });
  } catch {
    /* some phones only allow notifications from an installed app */
  }
}

export function OrderAlerts() {
  const all = useOrders();
  const me = useMe();
  const outlets = useOutlets();
  const tables = useAllTables();
  const feedback = useAllFeedback(); // every outlet's, so switching outlets never pings old reviews
  const outletNow = useCurrentOutlet();
  const path = usePathname() ?? "";
  // the server's own lists (orders and reviews), not this device's saved copy
  const ready = useFresh("orders", "feedback");
  const canSee = useCan("orders");
  const canKitchen = useCan("kitchen");
  const canGuests = useCan("guests");
  const canConfirm = useCanConfirm();
  const canCancel = useCan("refund");
  const toast = useToast();
  const seenNew = useRef<Set<string> | null>(null);
  const seenBill = useRef<Set<string> | null>(null);
  const seenClaim = useRef<Map<string, { by: string; ids: string[] }> | null>(null);
  const seenReady = useRef<Set<string> | null>(null);
  const seenReview = useRef<Set<string> | null>(null);
  const seenAddOns = useRef<Map<string, number> | null>(null);
  const seenGuestCancel = useRef<Set<string> | null>(null);
  const seenDish = useRef<Set<string> | null>(null); // dishes ticked ready ahead of the rest
  const seenCancel = useRef<{ asks: Set<string>; gone: Map<string, number>; orders: Set<string> } | null>(null); // cancel requests, dishes and orders taken off
  const [ask, setAsk] = useState(false);
  const watching = canSee || canKitchen;

  useEffect(() => {
    if (!ready || !watching) return;
    // remember every outlet this person works in, but alert only for the outlet on screen
    // (another outlet's new orders show as a dot on the outlet button at the top)
    // an order paid before its food was ready still counts for the kitchen and the "ready" alert
    const orders = all.filter((o) => !o.outletId || inOutlet(me, o.outletId)).map(inKitchen);
    const here = (id?: string) => !id || !outletNow.id || id === outletNow.id;
    const outletTag = (id?: string) => (outlets.length > 1 && id && !here(id) ? ` · ${outlets.find((x) => x.id === id)?.name ?? ""}` : "");
    const open = orders.filter((o) => o.status !== "paid" && o.status !== "cancelled");
    const bills = open.filter((o) => o.payPreference && o.payPreference !== "online" && !o.payClaim);
    const claims = pendingClaims(orders);
    const readyNow = open.filter((o) => o.status === "ready");
    const addOns = (o: { lines: { addOn?: boolean }[] }) => o.lines.filter((l) => l.addOn).length;
    const guestCancelled = orders.filter((o) => o.status === "cancelled" && o.cancelledBy === "guest");
    const dishKey = (o: Order, l: { idx: number; readyAt?: string }) => `${o.id}:${l.idx}:${l.readyAt}`;
    const dishesReady = open.flatMap((o) => readyToServe(o).map((l) => ({ o, l, k: dishKey(o, l) })));
    if (!seenDish.current) seenDish.current = new Set(dishesReady.map((d) => d.k));
    if (!seenCancel.current) {
      seenCancel.current = { asks: new Set(open.flatMap((o) => (o.cancelRequest ? [o.cancelRequest.id] : []))), gone: new Map(orders.map((o) => [o.id, o.cancelledLines?.length ?? 0])), orders: new Set(orders.filter((o) => o.status === "cancelled").map((o) => o.id)) };
    }
    if (!seenNew.current || !seenBill.current || !seenClaim.current || !seenReady.current || !seenReview.current || !seenAddOns.current || !seenGuestCancel.current) {
      seenGuestCancel.current = new Set(guestCancelled.map((o) => o.id));
      seenAddOns.current = new Map(open.map((o) => [o.id, addOns(o)]));
      // first load: remember what's already there, ping only for what comes after
      seenNew.current = new Set(orders.map((o) => o.id));
      seenBill.current = new Set(bills.map((o) => o.id));
      seenClaim.current = new Map(claims.map((c) => [c.claim.id, { by: c.claim.by, ids: c.orders.map((o) => o.id) }]));
      seenReady.current = new Set(readyNow.map((o) => o.id));
      seenReview.current = new Set(feedback.map((f) => f.id));
      return;
    }
    // one sound per check: the most important kind of alert wins
    const RANK: SoundEvent[] = ["payment", "bill", "order", "kitchen", "ready", "review"];
    let ping: SoundEvent | null = null;
    const ring = (ev: SoundEvent) => {
      if (!ping || RANK.indexOf(ev) < RANK.indexOf(ping)) ping = ev;
    };
    const SOUND_OF: Record<Exclude<Notice["kind"], "plan" | "poster">, SoundEvent> = { order: "order", call: "waiter", kitchen: "kitchen", bill: "bill", claim: "payment", ready: "ready", review: "review", clean: "clean" };
    const say = (kind: Exclude<Notice["kind"], "plan" | "poster">, title: string, body: string, href: string, short = body) => {
      pushNotice({ kind, title, body, href, outletId: outletNow.id || undefined });
      notify(title, body);
      if (!isQuiet()) toast(short);
      ring(SOUND_OF[kind]);
    };

    // new orders from other devices / guests
    const newOnes = open.filter((o) => !seenNew.current!.has(o.id));
    orders.forEach((o) => seenNew.current!.add(o.id));
    // safety net: anything older than 15 minutes is history, not news (a phone back after a night off)
    const stale = (iso?: string) => !!iso && Date.now() - Date.parse(iso) > 15 * 60_000;
    const fromElsewhere = newOnes.filter((o) => !createdHere.has(o.id) && here(o.outletId) && !stale(o.createdAt));
    if (canSee) {
      for (const o of fromElsewhere) {
        const items = o.lines.reduce((s, l) => s + l.qty, 0);
        const needsOk = o.status === "new";
        const title = payingOnline(o) ? L("New order · guest is paying online") : needsOk ? (o.payPreference ? L("New order · take the payment") : L("New QR order · accept it")) : o.channel === "qr" ? L("New QR order") : L("New order by {0}", o.staff);
        const body = `${orderWhere(o, tables)} · ${items} item${items === 1 ? "" : "s"}${outletTag(o.outletId)}`;
        pushNotice({ kind: "order", title, body, href: "/app/orders", outletId: o.outletId });
        notify(title, body);
        ring("order");
      }
      if (fromElsewhere.length && !isQuiet()) toast(fromElsewhere.length > 1 ? `${fromElsewhere.length} new orders` : `New order · ${orderWhere(fromElsewhere[0], tables)}`);
    } else if (canKitchen && !path.startsWith("/app/kitchen")) {
      // kitchen staff away from the kitchen screen
      const toCook = fromElsewhere.filter((o) => o.status === "accepted" || o.status === "preparing");
      for (const o of toCook) say("kitchen", "New order for the kitchen", `${orderWhere(o, tables)} · ${o.lines.map((l) => `${l.qty} ${l.name}`).join(", ")}`, "/app/kitchen", `New order · ${orderWhere(o, tables)}`);
    }

    // a guest's next round went into their open order (add-on)
    for (const o of open) {
      const n = addOns(o);
      const was = seenAddOns.current!.get(o.id);
      seenAddOns.current!.set(o.id, n);
      if (was === undefined || n <= was || !here(o.outletId)) continue;
      const fresh = o.lines.filter((l) => l.addOn && !l.done).slice(-(n - was));
      const what = fresh.map((l) => `${l.qty} ${l.name}`).join(", ");
      if (canSee) say("order", `Add-on · ${orderWhere(o, tables)}`, `${what} · order #${o.number || "—"}${outletTag(o.outletId)}`, "/app/orders", `Add-on · ${orderWhere(o, tables)}`);
      else if (canKitchen && !path.startsWith("/app/kitchen")) say("kitchen", "Add-on for the kitchen", `${orderWhere(o, tables)} · ${what}`, "/app/kitchen", `Add-on · ${orderWhere(o, tables)}`);
    }
    // a guest cancelled their order from the phone (before the kitchen started it)
    for (const o of guestCancelled) {
      if (seenGuestCancel.current!.has(o.id)) continue;
      seenGuestCancel.current!.add(o.id);
      if (!here(o.outletId)) continue;
      const body = `${orderWhere(o, tables)} · ${o.lines.map((l) => `${l.qty} ${l.name}`).join(", ")}${outletTag(o.outletId)}`;
      if (canSee) say("order", `Guest cancelled order #${o.number || "—"}`, body, "/app/orders", `Cancelled by guest · ${orderWhere(o, tables)}`);
      else if (canKitchen) say("kitchen", "Order cancelled by the guest", body, "/app/kitchen", `Cancelled · ${orderWhere(o, tables)}`);
    }
    // someone asked to cancel: the people who can approve it hear about it
    for (const o of open) {
      const r = o.cancelRequest;
      if (!r || seenCancel.current!.asks.has(r.id)) continue;
      seenCancel.current!.asks.add(r.id);
      if (!canCancel || !here(o.outletId) || (me && r.by.startsWith(me.name))) continue;
      const what = r.line ? `${r.line.qty}× ${r.line.name}` : `order #${o.number || "—"}`;
      say("order", `Cancel request · ${orderWhere(o, tables)}`, `${r.by} wants to cancel ${what}${r.reason ? ` · ${r.reason}` : ""}${outletTag(o.outletId)}`, "/app/orders", `Cancel request · ${orderWhere(o, tables)}`);
    }
    // a dish was taken off an order the kitchen is cooking: tell the kitchen
    for (const o of orders) {
      const n = o.cancelledLines?.length ?? 0;
      const was = seenCancel.current!.gone.get(o.id) ?? 0;
      seenCancel.current!.gone.set(o.id, n);
      if (n <= was || !here(o.outletId) || !canKitchen || canSee) continue;
      const k = inKitchen(o).status;
      if (k !== "accepted" && k !== "preparing" && k !== "ready") continue;
      const what = o.cancelledLines!.slice(was).map((l) => `${l.qty} ${l.name}`).join(", ");
      say("kitchen", "Dish cancelled", `${orderWhere(o, tables)} · ${what}`, "/app/kitchen", `Cancelled · ${what} · ${orderWhere(o, tables)}`);
    }
    // the team cancelled a whole order: the kitchen stops cooking it
    for (const o of orders) {
      if (o.status !== "cancelled" || seenCancel.current!.orders.has(o.id)) continue;
      seenCancel.current!.orders.add(o.id);
      if (!o.cancelledName || !here(o.outletId) || !canKitchen || canSee) continue;
      say("kitchen", `Order cancelled · ${orderWhere(o, tables)}`, `#${o.number || "—"} · ${o.lines.map((l) => `${l.qty} ${l.name}`).join(", ")}`, "/app/kitchen", `Cancelled · ${orderWhere(o, tables)}`);
    }
    // back in the kitchen after an add-on: "ready" alerts again when it's ready again
    for (const id of [...seenReady.current!]) if (!readyNow.some((o) => o.id === id)) seenReady.current!.delete(id);

    if (canSee) {
      // a guest (or staff) asked for the bill
      for (const o of bills.filter((o) => !seenBill.current!.has(o.id))) {
        seenBill.current!.add(o.id);
        if (!here(o.outletId)) continue;
        if (o.status === "new" && fromElsewhere.includes(o)) continue; // already pinged as a new order
        const body = `${o.tableName ? `Table ${o.tableName}` : "A guest"} asked for the bill · ${o.payPreference!.toUpperCase()}${outletTag(o.outletId)}`;
        say("bill", "Bill requested", body, o.tableName ? "/app/tables" : "/app/orders");
      }
      // food is ready to serve (not when you're the one on the kitchen screen)
      for (const o of readyNow.filter((o) => !seenReady.current!.has(o.id))) {
        seenReady.current!.add(o.id);
        if (path.startsWith("/app/kitchen") || !here(o.outletId)) continue;
        say("ready", "Ready to serve", `${orderWhere(o, tables)} · order #${o.number || "—"}${outletTag(o.outletId)}`, "/app/orders");
      }
      // one dish ready while the rest still cooks: serve it now
      const fresh = dishesReady.filter((d) => !seenDish.current!.has(d.k));
      fresh.forEach((d) => seenDish.current!.add(d.k));
      const byOrder = new Map<string, typeof fresh>();
      for (const d of fresh) byOrder.set(d.o.id, [...(byOrder.get(d.o.id) ?? []), d]);
      for (const ds of byOrder.values()) {
        const o = ds[0].o;
        if (path.startsWith("/app/kitchen") || !here(o.outletId)) continue;
        const what = ds.map((d) => `${d.l.qty} ${d.l.name}`).join(", ");
        say("ready", `Ready to serve · ${orderWhere(o, tables)}`, `${what} · order #${o.number || "—"}${outletTag(o.outletId)}`, "/app/orders", `${what} ready · ${orderWhere(o, tables)}`);
      }
    }

    // payments: new ones to confirm, and ones the owner turned down
    const claimNow = new Map(claims.map((c) => [c.claim.id, c]));
    for (const c of claims) {
      if (seenClaim.current!.has(c.claim.id)) continue;
      seenClaim.current!.set(c.claim.id, { by: c.claim.by, ids: c.orders.map((o) => o.id) });
      if (!canConfirm || !here(c.orders[0].outletId)) continue;
      const guest = c.claim.source === "guest";
      const title = guest ? L("Guest paid · please confirm") : L("Payment to confirm");
      const body = `${orderWhere(c.orders[0], tables)} · ${paymentsText(c.claim.payments)} · ${guest ? `paid from the phone by ${c.claim.by}` : `marked by ${c.claim.by}`}${outletTag(c.orders[0].outletId)}`;
      say("claim", title, body, "/app/orders", `Payment to confirm · ${orderWhere(c.orders[0], tables)}`);
    }
    for (const [id, was] of [...seenClaim.current!]) {
      if (claimNow.has(id)) continue;
      seenClaim.current!.delete(id);
      const os = orders.filter((o) => was.ids.includes(o.id));
      const turnedDown = os.length > 0 && os.every((o) => o.status !== "paid" && !o.payClaim);
      if (turnedDown && me && was.by === me.name && !canConfirm) {
        say("claim", "Payment not confirmed", `${orderWhere(os[0], tables)} · the owner marked it "not received". Please check with the guest.`, "/app/orders", `Payment not confirmed · ${orderWhere(os[0], tables)}`);
      }
    }

    // a low rating from a guest
    // reviews of the outlet on screen
    for (const f of feedback.filter((f) => !seenReview.current!.has(f.id))) {
      seenReview.current!.add(f.id);
      if (stale(f.at)) continue;
      if (!here(f.outletId) || (f.outletId && !inOutlet(me, f.outletId))) continue;
      if (f.stars <= 3 && (canGuests || me?.role === "owner")) say("review", `${f.stars}★ review · needs a look`, `${f.customer || "A guest"}${f.text ? `: “${f.text.slice(0, 80)}”` : ""}`, "/app/guests", `${f.stars}★ review from ${f.customer || "a guest"}`);
    }

    if (ping) chime(ping);
  }, [all, me, outlets, outletNow.id, tables, feedback, path, ready, watching, canSee, canKitchen, canGuests, canConfirm, canCancel, toast]);

  // offer phone/desktop notifications once
  useEffect(() => {
    if (!watching || !("Notification" in window) || Notification.permission !== "default") return;
    try {
      if (localStorage.getItem("restropi.notifyAsked")) return;
    } catch {}
    setAsk(true);
  }, [watching]);

  if (!ask) return null;
  const close = () => {
    setAsk(false);
    try {
      localStorage.setItem("restropi.notifyAsked", "1");
    } catch {}
  };
  return (
    <div className="fixed inset-x-3 bottom-[calc(88px+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md items-center gap-3 rounded-[18px] bg-ink px-4 py-3 text-canvas shadow-float lg:bottom-6 lg:left-auto lg:right-6 lg:mx-0">
      <BellRing size={18} className="shrink-0 text-saffron" />
      <span className="flex-1 text-[13.5px]">{L("Get a ping for new orders, bill requests and payments?")}</span>
      <button
        onClick={() => {
          chime();
          Notification.requestPermission().finally(close);
        }}
        className="rounded-full bg-canvas px-3 py-1.5 text-[13px] font-semibold text-ink"
      >
        {L("Turn on")}</button>
      <button onClick={close} aria-label={L("Not now")} className="p-1 text-canvas/60"><X size={16} /></button>
    </div>
  );
}
