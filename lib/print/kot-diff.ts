// What a kitchen printer still has to print for an order, given what it printed before.
// Pure (no browser), so it's tested on its own.
import type { Order, OrderLine } from "@/lib/types";

export const lineKey = (l: Pick<OrderLine, "itemId" | "name" | "note" | "round">) => `${l.itemId}|${l.name}|${l.note ?? ""}|${l.round ?? 0}`;

/** Per order: how many of each line went out on paper, how many cancelled dishes were seen, whether the cancel slip went out. */
export interface KotRecord {
  q: Record<string, number>;
  x: number;
  c?: 1;
  t: number;
}
type Line = Pick<OrderLine, "itemId" | "name" | "note" | "round" | "qty" | "station">;
export interface KotJobs {
  add: Line[];
  addKind: "new" | "addon";
  cancel: Line[];
  reason?: string;
  next: KotRecord;
}

/** Everything on the order right now, as if already printed (orders from before Auto KOT was on). */
export function baseline(o: Pick<Order, "lines" | "cancelledLines" | "status">, now = Date.now()): KotRecord {
  const q: Record<string, number> = {};
  for (const l of o.lines) q[lineKey(l)] = (q[lineKey(l)] ?? 0) + l.qty;
  return { q, x: o.cancelledLines?.length ?? 0, ...(o.status === "cancelled" ? { c: 1 as const } : {}), t: now };
}

/**
 * Compare the order with what was printed. `kitchen` is the order's kitchen state (a paid-first
 * order cooks while its own status says paid). Prints only while it's in the kitchen.
 */
export function kotJobs(o: Pick<Order, "lines" | "cancelledLines" | "status" | "cancelReason">, kitchen: Order["status"], rec: KotRecord | undefined, now = Date.now()): KotJobs {
  const next: KotRecord = rec ? { q: { ...rec.q }, x: rec.x, ...(rec.c ? { c: 1 as const } : {}), t: now } : { q: {}, x: o.cancelledLines?.length ?? 0, t: now };
  const printedAny = Object.values(next.q).some((n) => n > 0);
  const none: KotJobs = { add: [], addKind: "new", cancel: [], next };

  // the whole order was cancelled: one slip with what the kitchen had
  if (o.status === "cancelled") {
    if (next.c || !printedAny) return { ...none, next: { ...next, c: 1 } };
    const cancel = o.lines.filter((l) => (next.q[lineKey(l)] ?? 0) > 0).map((l) => ({ ...l, qty: Math.min(l.qty, next.q[lineKey(l)]) }));
    return { ...none, cancel, reason: o.cancelReason, next: { ...next, c: 1 } };
  }

  // dishes taken off since last time (only ones the kitchen got on paper)
  const cancel: Line[] = [];
  let reason: string | undefined;
  const gone = (o.cancelledLines ?? []).slice(rec ? rec.x : (o.cancelledLines?.length ?? 0));
  for (const l of gone) {
    const k = lineKey(l);
    const had = next.q[k] ?? 0;
    if (had > 0) {
      const n = Math.min(had, l.qty);
      cancel.push({ ...l, qty: n });
      next.q[k] = had - n;
      reason = reason ?? l.reason;
    }
  }
  next.x = o.cancelledLines?.length ?? 0;

  if (kitchen !== "accepted" && kitchen !== "preparing" && kitchen !== "ready") return { ...none, cancel, reason, next };

  // dishes not printed yet (a new order, or more added to it)
  const now_: Record<string, number> = {};
  const first: Record<string, Line> = {};
  for (const l of o.lines) {
    const k = lineKey(l);
    now_[k] = (now_[k] ?? 0) + l.qty;
    first[k] ??= l;
  }
  const add: Line[] = [];
  for (const [k, n] of Object.entries(now_)) {
    const d = n - (next.q[k] ?? 0);
    if (d > 0) {
      add.push({ ...first[k], qty: d });
      next.q[k] = n;
    }
  }
  return { add, addKind: printedAny ? "addon" : "new", cancel, reason, next };
}
