"use client";

import { L } from "@/lib/i18n";
// Waiter calls from the guest's phone ("Call a waiter"):
//   • every waiter in that outlet (and the owner) gets a ping
//   • one taps "I'll go", or the owner / a sub admin sends someone
//   • everyone sees who is going; the waiter taps "Done" at the table
import clsx from "clsx";
import { BellRing, Check, UserRound, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useFresh } from "@/lib/store";
import { inOutlet, type Member } from "@/lib/access";
import { answersCall, answersCalls, assignsCalls, callActions, handlesBill, isBillCall, liveCalls, useCalls, useCurrentOutlet, useMe, useMembers, useOutlets, type WaiterCall } from "@/lib/live";
import { timeAgo } from "@/lib/format";
import { Avatar, Button, Sheet } from "./ui";
import { useToast } from "./toast";
import { pushNotice } from "./notifications";
import { chime, isQuiet, useQuiet } from "./sound";

export const callWhere = (c: Pick<WaiterCall, "tableName" | "partyId">) =>
  c.tableName && c.tableName !== "Counter" ? `Table ${c.tableName}${c.partyId && c.partyId !== "A" ? ` · ${c.partyId}` : ""}` : "Counter";

function notify(title: string, body: string) {
  try {
    if (!isQuiet() && "Notification" in window && Notification.permission === "granted" && document.visibilityState !== "visible") new Notification(title, { body, icon: "/brand/icon-192.png", tag: title + body });
  } catch {}
}

/** Pings for waiter calls (mounted once in the app frame). */
export function CallAlerts() {
  const calls = useCalls();
  const me = useMe();
  const outlets = useOutlets();
  const outletNow = useCurrentOutlet();
  const ready = useFresh("calls");
  const toast = useToast();
  const seen = useRef<Map<string, string> | null>(null); // id → "status:to"

  useEffect(() => {
    if (!ready || !me) return;
    const mine = calls.filter((c) => !c.outletId || inOutlet(me, c.outletId));
    const key = (c: WaiterCall) => `${c.status}:${c.to ?? ""}`;
    if (!seen.current) {
      seen.current = new Map(mine.map((c) => [c.id, key(c)]));
      return;
    }
    const tag = (id?: string) => (outlets.length > 1 && id ? ` · ${outlets.find((o) => o.id === id)?.name ?? ""}` : "");
    let ring = false;
    for (const c of liveCalls(mine)) {
      const was = seen.current.get(c.id);
      const now = key(c);
      if (was === now) continue;
      seen.current.set(c.id, now);
      if (Date.now() - Date.parse(c.takenAt ?? c.at) > 15 * 60_000) continue; // old news, not a new call
      // only the outlet on screen (another outlet shows a dot on the outlet button)
      if (c.outletId && outletNow.id && c.outletId !== outletNow.id) continue;
      const where = callWhere(c);
      if (c.status === "open" && !was) {
        // a new call: every waiter here, and whoever hands out calls (a bill: also whoever takes payments)
        if (answersCall(me, c) || assignsCalls(me)) {
          const bill = isBillCall(c);
          const title = bill ? L("{0} is asking for the bill", where) : L("{0} is calling a waiter", where);
          const body = bill
            ? `${c.customer ? `${c.customer} · ` : ""}take the bill (QR) to the table, or they pay at the counter${tag(c.outletId)}`
            : `${c.reason ? `${c.reason} · ` : ""}${c.customer ? `${c.customer} · ` : ""}tap “I'll go” so the others know${tag(c.outletId)}`;
          pushNotice({ kind: "call", title, body, href: "/app" });
          notify(title, body);
          if (!isQuiet()) toast(bill ? `🧾 ${where} is asking for the bill` : `🔔 ${where} is calling a waiter`);
          ring = true;
        }
      } else if (c.status === "taken" && c.to) {
        if (c.to === me.id) {
          if (c.assignedBy) {
            const title = L("Go to {0}", where);
            const body = `${c.assignedBy} sent you · the guest called a waiter${tag(c.outletId)}`;
            pushNotice({ kind: "call", title, body, href: "/app" });
            notify(title, body);
            if (!isQuiet()) toast(L("{0} sent you to {1}", c.assignedBy, where));
            ring = true;
          }
        } else if (answersCall(me, c) || assignsCalls(me)) {
          // everyone else: who is on it (quietly)
          if (!isQuiet()) toast(L("{0} is going to {1}", c.toName, where));
        }
      }
    }
    for (const c of mine) if (!seen.current.has(c.id)) seen.current.set(c.id, key(c));
    if (ring) chime("waiter");
  }, [calls, me, outlets, ready, toast, outletNow.id]);
  return null;
}

/** Who can be sent to this call. */
function useWaiters(c: WaiterCall | null) {
  return useMembers().filter((m) => (c ? answersCall(m, c) : false));
}

function AssignSheet({ call, onClose }: { call: WaiterCall | null; onClose: () => void }) {
  const waiters = useWaiters(call);
  const me = useMe();
  const toast = useToast();
  return (
    <Sheet open={!!call} onClose={onClose} title={call ? L("Who goes to {0}?", callWhere(call)) : ""}>
      {call && (
        <div className="overflow-hidden rounded-group bg-surface">
          {waiters.length === 0 && <p className="p-4 text-[14px] text-muted">{L("No one with Tables access in this outlet yet. Give a waiter the “Tables” box in Team.")}</p>}
          {waiters.map((m: Member) => (
            <button
              key={m.id}
              onClick={() => {
                callActions.assign(call.id, m);
                toast(m.id === me?.id ? `You're going to ${callWhere(call)}` : `${m.name} will go to ${callWhere(call)}`);
                onClose();
              }}
              className="flex w-full items-center gap-3 border-b border-line/80 px-4 py-3 text-left last:border-0 hover:bg-sunken/40"
            >
              <Avatar name={m.name} hue={m.hue} photo={m.photo} size={32} />
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-semibold">{m.name}{m.id === me?.id ? L(" (you)") : ""}</span>
                <span className="block text-[12.5px] text-muted">{m.role === "owner" ? L("Owner") : m.title || L("Staff")}</span>
              </span>
              {call.to === m.id && <Check size={17} className="text-jade" />}
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

/** One call: where, how long, who is going, and the buttons. */
function CallCard({ c, onAssign }: { c: WaiterCall; onAssign: (c: WaiterCall) => void }) {
  const me = useMe();
  const toast = useToast();
  const canGo = answersCall(me, c);
  const canAssign = assignsCalls(me);
  const mine = c.status === "taken" && c.to === me?.id;
  const where = callWhere(c);
  const bill = isBillCall(c);
  return (
    <div className={clsx("rounded-[16px] bg-surface p-3", c.status === "open" && "ring-2 ring-saffron/40")}>
      <div className="flex items-start gap-2">
        <BellRing size={17} className={clsx("mt-0.5 shrink-0", c.status === "open" ? "animate-pulse text-saffron" : "text-jade")} />
        <div className="min-w-0 flex-1 text-[14px]">
          <b>{where}</b> {bill ? (c.status === "open" ? L("is asking for the bill") : L("asked for the bill")) : c.status === "open" ? L("is calling a waiter") : L("called a waiter")}
          {c.reason && !bill && <span className="ml-1.5 rounded-full bg-saffron-soft px-2 py-0.5 text-[12px] font-semibold text-saffron">{c.reason}</span>}
          <div className="text-[12.5px] text-muted">
            {c.customer ? `${c.customer} · ` : ""}
            {timeAgo(c.at)}
            {c.status === "taken" && (
              <>
                {" · "}
                <span className="font-semibold text-jade">{mine ? L("You're going") : L("{0} is going", c.toName)}</span>
                {c.assignedBy ? L(" · sent by {0}", c.assignedBy) : ""}
              </>
            )}
            {c.status === "open" && L(" · no one yet")}
          </div>
        </div>
      </div>
      <div className="mt-2 flex gap-2">
        {c.status === "open" && canGo && (
          <Button
            size="sm"
            className="flex-1"
            onClick={() => {
              const first = callActions.take(c.id);
              toast(first ? `${first} is already going` : `You're going to ${where}`);
            }}
          >
            {L("I'll go")}</Button>
        )}
        {(mine || (c.status === "taken" && canAssign)) && (
          <Button size="sm" className="flex-1" variant={mine ? "primary" : "plain"} onClick={() => { callActions.done(c.id); toast(L("{0} · done", where)); }}>
            <Check size={15} /> {L("Done")}</Button>
        )}
        {canAssign && (
          <Button size="sm" variant="plain" className={clsx(!(c.status === "open" && canGo) && !(mine || c.status === "taken") && "flex-1")} onClick={() => onAssign(c)}>
            <UserRound size={15} /> {c.status === "open" ? L("Assign") : L("Change")}
          </Button>
        )}
      </div>
    </div>
  );
}

/** The calls for this outlet, for "Needs you now". */
export function useOutletCalls() {
  const calls = useCalls();
  const outlet = useCurrentOutlet();
  const me = useMe();
  const live = liveCalls(calls).filter((c) => !c.outletId || !outlet.id || c.outletId === outlet.id);
  if (!me) return [];
  if (answersCalls(me, outlet.id) || assignsCalls(me)) return live.slice().reverse(); // oldest first
  // someone who only takes payments: the bill calls
  return handlesBill(me, outlet.id) ? live.filter(isBillCall).reverse() : [];
}

export function WaiterCallCards({ calls }: { calls: WaiterCall[] }) {
  const [assign, setAssign] = useState<WaiterCall | null>(null);
  return (
    <>
      {calls.map((c) => (
        <CallCard key={c.id} c={c} onAssign={setAssign} />
      ))}
      <AssignSheet call={assign} onClose={() => setAssign(null)} />
    </>
  );
}

/** A small bar above the tabs on every screen (not home, which has "Needs you now"). */
export function WaiterCallBar() {
  const path = usePathname() ?? "";
  const calls = useOutletCalls();
  const me = useMe();
  const toast = useToast();
  const [assign, setAssign] = useState<WaiterCall | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const quiet = useQuiet();
  if (path === "/app" || quiet) return null;
  // what needs this person: open calls, then the one they're on
  const c = calls.find((x) => x.status === "open" && !hidden.includes(x.id)) ?? calls.find((x) => x.status === "taken" && x.to === me?.id && !hidden.includes(x.id));
  if (!c) return null;
  const where = callWhere(c);
  const canGo = answersCall(me, c);
  const open = c.status === "open";
  const more = calls.filter((x) => x.status === "open").length - (open ? 1 : 0);
  return (
    <>
      <div className="fixed inset-x-3 bottom-[calc(88px+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md animate-pop items-center gap-2 rounded-[18px] bg-ink py-2.5 pl-4 pr-2 text-canvas shadow-float lg:bottom-6 lg:left-auto lg:right-6 lg:mx-0">
        <BellRing size={18} className={clsx("shrink-0", open ? "animate-pulse text-saffron" : "text-jade")} />
        <span className="min-w-0 flex-1 text-[13.5px] leading-tight">
          <b>{where}</b> {open ? (isBillCall(c) ? L("wants the bill") : L("is calling")) : L("· you're going")}
          {more > 0 && <span className="block text-[11.5px] text-canvas/60">+{more} {L("more calling")}</span>}
        </span>
        {open && canGo && (
          <button
            onClick={() => {
              const first = callActions.take(c.id);
              toast(first ? `${first} is already going` : `You're going to ${where}`);
            }}
            className="rounded-full bg-canvas px-3 py-1.5 text-[13px] font-semibold text-ink"
          >
            {L("I'll go")}</button>
        )}
        {open && assignsCalls(me) && (
          <button onClick={() => setAssign(c)} className="rounded-full bg-canvas/15 px-3 py-1.5 text-[13px] font-semibold">
            {L("Assign")}</button>
        )}
        {!open && (
          <button onClick={() => { callActions.done(c.id); toast(L("{0} · done", where)); }} className="rounded-full bg-canvas px-3 py-1.5 text-[13px] font-semibold text-ink">
            {L("Done")}</button>
        )}
        <button onClick={() => setHidden((h) => [...h, c.id])} aria-label={L("Hide")} className="p-1 text-canvas/60"><X size={16} /></button>
      </div>
      <AssignSheet call={assign} onClose={() => setAssign(null)} />
    </>
  );
}
