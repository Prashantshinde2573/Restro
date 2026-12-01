"use client";

// Cancel a whole order, or some of one dish. A person the owner trusts with cancels does it at
// once; anyone else's cancel goes to them as a request (Approve / Keep).
import clsx from "clsx";
import { Minus, Plus, XCircle } from "lucide-react";
import { useState } from "react";
import { L } from "@/lib/i18n";
import { mayCancelNow, orderActions, useMe } from "@/lib/live";
import type { Order } from "@/lib/types";
import { Button } from "./ui";

const REASONS = ["Guest changed mind", "Out of stock", "Wrong order", "Taking too long"];

export function CancelPanel({ order, idx, by, onClose, onDone }: { order: Order; idx?: number; by: string; onClose: () => void; onDone: (msg: string) => void }) {
  const me = useMe();
  const line = idx !== undefined ? order.lines[idx] : undefined;
  const [qty, setQty] = useState(line?.qty ?? 1);
  const [reason, setReason] = useState("");
  const now = mayCancelNow(me, order);
  const what = line ? `${qty}× ${line.name}` : L("order #{0}", order.number || "—");
  const go = () => {
    const r = orderActions.cancel(order.id, { idx, qty: line ? qty : undefined, reason: reason || undefined, by });
    if (r === "done") onDone(line ? L("{0} cancelled", what) : L("#{0} cancelled", order.number));
    else if (r === "asked") onDone(L("Cancel request sent for approval"));
    else onDone(L(r));
  };
  return (
    <div className="animate-pop space-y-3 rounded-group bg-rose-soft/60 p-3.5 ring-1 ring-rose/20">
      <div className="flex items-center gap-2">
        <XCircle size={17} className="shrink-0 text-rose" />
        <div className="min-w-0 flex-1 text-[14.5px] font-semibold">
          {L("Cancel")} {line ? line.name : what}?
        </div>
        {line && line.qty > 1 && (
          <div className="flex shrink-0 items-center gap-1 rounded-full bg-surface p-0.5 ring-1 ring-line">
            <button aria-label={L("Less")} onClick={() => setQty((q) => Math.max(1, q - 1))} className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-sunken"><Minus size={14} /></button>
            <span className="w-8 text-center text-[14px] font-semibold tnum">{qty}</span>
            <button aria-label={L("More")} onClick={() => setQty((q) => Math.min(line.qty, q + 1))} className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-sunken"><Plus size={14} /></button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {REASONS.map((r) => (
          <button
            key={r}
            onClick={() => setReason((x) => (x === r ? "" : r))}
            aria-pressed={reason === r}
            className={clsx("rounded-full px-3 py-1.5 text-[12.5px] font-semibold ring-1 transition", reason === r ? "bg-ink text-canvas ring-ink" : "bg-surface text-ink ring-line hover:bg-sunken")}
          >
            {L(r)}
          </button>
        ))}
      </div>
      {!now && <p className="text-[12.5px] text-muted">{L("The owner or a manager approves it.")}</p>}
      <div className="flex gap-2">
        <Button variant="plain" size="sm" className="flex-1" onClick={onClose}>{L("Keep")}</Button>
        <Button variant="danger" size="sm" className="flex-1 !bg-rose !text-white" onClick={go}>{now ? L("Yes, cancel") : L("Ask to cancel")}</Button>
      </div>
    </div>
  );
}

/** Someone asked to cancel: the approver says yes or no; the one who asked sees it waiting. */
export function CancelRequestBanner({ order, canAnswer, by, onDone }: { order: Order; canAnswer: boolean; by: string; onDone: (msg: string) => void }) {
  const r = order.cancelRequest;
  if (!r) return null;
  const what = r.line ? `${r.line.qty}× ${r.line.name}` : L("the whole order");
  return (
    <div className="space-y-2.5 rounded-ctl bg-rose-soft px-3 py-2.5 text-[13.5px]">
      <div>
        <b>{r.by}</b> {L("asked to cancel")} <b>{what}</b>
        {r.reason ? <> · {L(r.reason)}</> : null}
      </div>
      {canAnswer ? (
        <div className="flex gap-2">
          <Button variant="plain" size="sm" className="flex-1" onClick={() => { orderActions.answerCancel(order.id, false, by); onDone(L("Kept on the order")); }}>{L("Keep")}</Button>
          <Button variant="danger" size="sm" className="flex-1 !bg-rose !text-white" onClick={() => { const p = orderActions.answerCancel(order.id, true, by); onDone(p ? L(p) : L("Cancelled")); }}>{L("Approve cancel")}</Button>
        </div>
      ) : (
        <div className="text-[12.5px] text-muted">{L("Waiting for the owner or a manager to approve.")}</div>
      )}
    </div>
  );
}
