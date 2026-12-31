import { gstRate } from "./format";

/** A bill's totals: GST on the amount after discount (plus any extra charges), rounded to the rupee (round-off shown).
 *  Discounts come off the items only; extra charges are added after them. No charges = exactly the old bill. */
export function billTotals(subtotal: number, discount = 0, charges = 0) {
  const extra = Math.max(0, Math.round(charges * 100) / 100);
  const taxable = Math.max(0, subtotal - discount) + extra;
  const gst = Math.round(taxable * gstRate() * 100) / 100;
  const total = Math.round(taxable + gst);
  return { subtotal, discount, ...(extra > 0 ? { charges: extra } : {}), taxable, cgst: gst / 2, sgst: gst / 2, roundOff: total - (taxable + gst), total };
}

/** The extra charges on a bill (on any of its orders). */
export const chargesTotal = (list: { charges?: { amount: number }[] }[]) =>
  list.reduce((s, o) => s + (o.charges ?? []).reduce((a, c) => a + (c.amount > 0 ? c.amount : 0), 0), 0);
