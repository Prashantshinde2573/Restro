// What goes on paper: the bill (same content as the printed receipt) and the kitchen ticket (KOT).
import { gstRate, halfGstLabel } from "@/lib/format";
import { chargeLines, dueOf, methodName, money, offLines, taxableOf, title, whenText, type ReceiptData } from "@/components/receipt";
import { upiUri } from "@/components/upi";
import type { TextOpt } from "./text-slip";

/** Both the printer's text slip and the picture slip (for the print window) take the same lines. */
export interface SlipBuilder {
  text(s: string, o?: TextOpt): SlipBuilder;
  row(l: string, r: string, o?: TextOpt): SlipBuilder;
  /** a dish line: name (wraps in its column) | qty | rate | amount */
  item(name: string, qty: string, rate: string, amt: string, o?: TextOpt): SlipBuilder;
  rule(dashed?: boolean, thick?: boolean): SlipBuilder;
  gap(h?: number): SlipBuilder;
  qr(data: string, size?: number): SlipBuilder;
}

export function billSlip(r: ReceiptData, d: SlipBuilder) {
  // Laid out like a till receipt: one line per fact, columns for the dishes, no wasted paper.
  const s = r.settings;
  const items = r.lines.reduce((a, l) => a + l.qty, 0);
  const when = r.when ?? new Date();
  // big letters (double width) only when the name fits one line of them, else tall letters
  const name = s.name || r.outletName;
  d.text(name, { size: name.length <= 16 ? 28 : 24, bold: true, align: "center" });
  // top: only the name, phone and GSTIN (owner's choice, 22 Dec 2026: no address); FSSAI stays when set, the law asks for it on bills
  if (s.phone) d.text(`Ph: ${s.phone}`, { size: 17, align: "center" });
  if (s.gstin) d.text(`GSTIN: ${s.gstin}`, { size: 17, align: "center" });
  if (s.fssai) d.text(`FSSAI: ${s.fssai}`, { size: 17, align: "center" });
  if (gstRate() > 0) d.text(title(), { size: 18, bold: true, align: "center" });
  d.rule();
  d.row(`Bill: ${r.billNo ?? "—"}`, `${when.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" })} ${when.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }).replace(" ", "")}`, { size: 18 });
  d.row(r.label + (r.customer ? ` · ${r.customer}` : ""), r.by ? `By: ${r.by}` : "", { size: 18 });
  d.rule();
  d.item("Item", "Qty", "Rate", "Amt", { size: 18, bold: true });
  d.rule();
  for (const l of r.lines) d.item(l.name, String(l.qty), money(l.price), money(l.qty * l.price), { size: 18 });
  d.rule();
  d.row(`Subtotal (${items} ${items === 1 ? "item" : "items"})`, money(r.totals.subtotal), { size: 18 });
  for (const x of offLines(r)) d.row(x.label, `-${money(x.amount)}`, { size: 18 });
  for (const x of chargeLines(r)) d.row(x.label, `+${money(x.amount)}`, { size: 18 });
  if (r.totals.discount || chargeLines(r).length) d.row("Taxable value", money(taxableOf(r)), { size: 18 });
  if (r.totals.cgst || r.totals.sgst) {
    d.row(`CGST @ ${halfGstLabel()}`, money(r.totals.cgst), { size: 18 });
    d.row(`SGST @ ${halfGstLabel()}`, money(r.totals.sgst), { size: 18 });
  }
  if (Math.abs(r.totals.roundOff) >= 0.01) d.row("Round off", money(r.totals.roundOff), { size: 18 });
  d.rule();
  const tot = `₹${money(r.totals.total)}`;
  d.row("TOTAL", tot, { size: 20, bold: true });
  if (r.payments.length) d.text(`PAID  ${r.payments.map((p) => `${methodName(p.method)} ₹${money(p.amount)}`).join(" + ")}`, { size: 18, bold: true, invert: true });
  const due = dueOf(r);
  if (due > 0 && s.upi) {
    d.rule();
    d.text(`Scan & pay ₹${money(due)} by UPI`, { size: 17, bold: true, align: "center" }); // not the UPI ID itself (owner's choice, 16 Dec 2026)
    d.qr(upiUri({ upi: s.upi, payee: s.name || r.outletName, amount: due }), 0.45);
  }
  d.rule();
  d.text(s.billFooter || "Thank you! Please visit again.", { size: 18, bold: true, align: "center" });
  d.text("Powered by Restropi", { size: 14, align: "center" });
}

export type KotKind = "new" | "addon" | "cancel" | "reprint";
export interface KotData {
  kind: KotKind;
  where: string; // "Table T4", "Takeaway · Ravi"
  number?: number;
  typeLabel?: string; // Dine-in, Takeaway, Delivery, QR
  staff?: string;
  at: Date;
  station?: string; // "Kitchen", "Bar"… when the printer takes only some
  lines: { qty: number; name: string; note?: string }[];
  reason?: string; // why it was cancelled
}

export function kotSlip(k: KotData, d: SlipBuilder) {
  const head = k.kind === "cancel" ? "CANCELLED" : k.kind === "addon" ? "KOT · ADD-ON" : k.kind === "reprint" ? "KOT · REPRINT" : "KOT";
  d.text(k.station ? `${head} · ${k.station.toUpperCase()}` : head, { size: 22, bold: true, align: "center", invert: k.kind === "cancel" || k.kind === "addon" });
  d.gap(4).text(k.where, { size: 34, bold: true, align: "center" });
  d.row(k.number ? `#${k.number}${k.typeLabel ? ` · ${k.typeLabel}` : ""}` : k.typeLabel ?? "", k.at.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }), { size: 19 });
  if (k.staff) d.text(`By: ${k.staff}`, { size: 17 });
  d.rule(false, true);
  for (const l of k.lines) {
    d.row(l.name, `× ${l.qty}`, { size: 28, bold: true });
    if (l.note) d.text(`→ ${l.note}`, { size: 22, bold: true });
    d.gap(4);
  }
  d.rule(false, true);
  if (k.reason) d.text(`Reason: ${k.reason}`, { size: 19 });
  const n = k.lines.reduce((s, l) => s + l.qty, 0);
  d.text(`${n} ${n === 1 ? "item" : "items"}`, { size: 17, align: "right" });
}

/** A short slip to check a printer: the paper width, Marathi and Hindi letters, a QR. */
export function testSlip(name: string, paper: number, d: SlipBuilder) {
  d.text("Restropi", { size: 32, bold: true, align: "center" });
  d.text(`Test print · ${name}`, { size: 20, align: "center" });
  d.text(`${paper} mm paper`, { size: 18, align: "center" });
  d.rule();
  d.row("Paneer Tikka", "× 2", { size: 24, bold: true });
  d.row("Butter Naan", "× 4", { size: 24, bold: true });
  d.row("Masala Dosa", "₹120.00", { size: 20 });
  d.rule(false, true);
  d.text("If the lines above fit the paper, this printer is ready.", { size: 17, align: "center" });
  d.qr("Restropi test print OK", 0.4);
}
