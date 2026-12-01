"use client";

// Runs in the background on a device with printers:
//  • Auto KOT: when an order reaches the kitchen (or more is added, or a dish is cancelled),
//    its KOT prints by itself on this device's kitchen printers.
//  • When a printer can't be reached, a small bar says so; one tap reconnects and prints what waited.
// On a device without printers it does nothing.
import { Printer, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { L } from "@/lib/i18n";
import { inKitchen, useCurrentOutlet, useOrders } from "@/lib/live";
import { orderWhere, useTables } from "@/lib/tables";
import type { Order } from "@/lib/types";
import { printKot } from "@/lib/print/kot";
import { baseline, kotJobs, type KotRecord } from "@/lib/print/kot-diff";
import { PRINT_ERROR, getSetup, kotPrinters, pendingCount, retryPending, usePrintSetup, usePrintVersion } from "@/lib/print/printers";

const REC_KEY = "restropi.kotPrinted.v1";
const DAY = 864e5;
const loadRecs = (): Record<string, KotRecord> => {
  try {
    return JSON.parse(localStorage.getItem(REC_KEY) || "{}");
  } catch {
    return {};
  }
};
const saveRecs = (r: Record<string, KotRecord>) => {
  const cut = Date.now() - 2 * DAY;
  const keep = Object.fromEntries(Object.entries(r).filter(([, v]) => v.t > cut));
  try {
    localStorage.setItem(REC_KEY, JSON.stringify(keep));
  } catch {}
};

export function PrintAgent() {
  const setup = usePrintSetup();
  usePrintVersion();
  const outlet = useCurrentOutlet();
  const orders = useOrders();
  const tables = useTables();
  const recs = useRef<Record<string, KotRecord> | null>(null);
  const chain = useRef<Promise<unknown>>(Promise.resolve()); // slips go out in order
  const [err, setErr] = useState<{ id: string; name: string; msg: string } | null>(null);
  const on = setup.autoKot && setup.printers.some((p) => p.kot);

  // Auto KOT
  useEffect(() => {
    if (!on) return;
    recs.current ??= loadRecs();
    const since = new Date(getSetup().autoSince ?? 0).getTime();
    const mine = orders.filter((o) => (!o.outletId || o.outletId === outlet.id) && new Date(o.createdAt).getTime() > Date.now() - DAY);
    const work: { o: Order; jobs: ReturnType<typeof kotJobs> }[] = [];
    for (const o of mine) {
      const rec = recs.current[o.id];
      // orders from before Auto KOT was turned on (or before this device knew them) are not printed
      const k = inKitchen(o).status;
      if (!rec && (new Date(o.createdAt).getTime() < since || !["new", "accepted", "preparing"].includes(k))) {
        recs.current[o.id] = baseline(o);
        continue;
      }
      const jobs = kotJobs(o, k, rec);
      recs.current[o.id] = jobs.next;
      if (jobs.add.length || jobs.cancel.length) work.push({ o, jobs });
    }
    saveRecs(recs.current);
    if (!work.length) return;
    chain.current = chain.current.then(async () => {
      for (const { o, jobs } of work) {
        const where = orderWhere(o, tables);
        if (jobs.cancel.length) await printKot(o, where, jobs.cancel, "cancel", { reason: jobs.reason });
        if (jobs.add.length) await printKot(o, where, jobs.add, jobs.addKind);
      }
    }).catch(() => {});
  }, [on, orders, outlet.id, tables]);

  // a printer couldn't be reached
  useEffect(() => {
    const f = (e: Event) => setErr((e as CustomEvent).detail);
    window.addEventListener(PRINT_ERROR, f);
    return () => window.removeEventListener(PRINT_ERROR, f);
  }, []);
  // keep the screen awake on a kitchen device that prints by itself
  useEffect(() => {
    if (!on) return;
    type WL = { release(): Promise<void> };
    let lock: WL | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request(t: "screen"): Promise<WL> } };
    const take = () => {
      if (document.visibilityState === "visible") nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    };
    take();
    document.addEventListener("visibilitychange", take);
    return () => {
      document.removeEventListener("visibilitychange", take);
      lock?.release().catch(() => {});
    };
  }, [on]);

  if (!err) return null;
  const waiting = pendingCount(err.id);
  if (!getSetup().printers.some((p) => p.id === err.id)) return null;
  const retry = () => {
    const id = err.id;
    setErr(null);
    retryPending(id).catch(() => {});
  };
  return (
    <div role="alert" className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+76px)] z-[60] mx-auto flex max-w-[460px] items-center gap-3 rounded-group bg-ink px-4 py-3 text-canvas shadow-float lg:bottom-6">
      <Printer size={18} className="shrink-0 text-saffron" />
      <div className="min-w-0 flex-1 text-[13.5px] leading-snug">
        <b>{err.name}</b> {err.msg === "tap" ? L("needs a tap to connect.") : L("isn't printing. Check it's on and near.")}
        {waiting > 0 && <span className="text-canvas/70"> · {L("{0} waiting", waiting)}</span>}
      </div>
      <button onClick={retry} className="h-9 shrink-0 rounded-full bg-jade px-4 text-[13px] font-semibold text-white">{waiting ? L("Print now") : L("Connect")}</button>
      <button aria-label={L("Close")} onClick={() => setErr(null)} className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-canvas/60 hover:text-canvas">
        <X size={16} />
      </button>
    </div>
  );
}

/** Used by the Printers screen: is any printer on this device set for KOTs? */
export const hasKotPrinter = () => kotPrinters().length > 0;
