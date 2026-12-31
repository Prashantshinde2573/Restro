// Hourly seating charge: some cafés charge by the hour for certain tables (indoor, couple tables).
// The clock starts with the table's first order and runs until the bill is paid. No rounding:
// the guest pays for the minutes they sat (less any free minutes the café gives).
import type { BillCharge, Table } from "./types";

export type Hourly = NonNullable<Table["hourly"]>;

/** This table charges by the hour. */
export const isHourly = (t?: Pick<Table, "hourly"> | null): t is Pick<Table, "hourly"> & { hourly: Hourly } => !!t?.hourly && t.hourly.rate > 0;

export const durationText = (min: number) => {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
};

/** Minutes since the bill's first order. */
export function seatedMinutes(orders: { createdAt: string }[], now = Date.now()) {
  const start = Math.min(...orders.map((o) => new Date(o.createdAt).getTime()).filter((x) => Number.isFinite(x)));
  if (!Number.isFinite(start)) return 0;
  return Math.max(0, Math.floor((now - start) / 60000));
}

/** The seating charge for a bill right now, or null when the table doesn't charge by the hour. */
export function seatingCharge(hourly: Hourly | undefined, orders: { createdAt: string }[], now = Date.now()): (BillCharge & { minutes: number }) | null {
  if (!hourly || !(hourly.rate > 0) || !orders.length) return null;
  const minutes = seatedMinutes(orders, now);
  const billable = Math.max(0, minutes - Math.max(0, hourly.freeMin ?? 0));
  const amount = Math.round((hourly.rate * billable) / 60);
  return { id: "seating", kind: "seating", label: `Seating charge (${durationText(minutes)})`, amount, minutes };
}
