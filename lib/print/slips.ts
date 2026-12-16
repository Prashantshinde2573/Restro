// What goes on paper: the bill (same content as the printed receipt) and the kitchen ticket (KOT).
import { gstRate, halfGstLabel } from "@/lib/format";
import { rupeesInWords } from "@/components/invoice-pdf";
import { dueOf, methodName, money, offLines, title, whenText, type ReceiptData } from "@/components/receipt";
import { upiUri } from "@/components/upi";
import type { TextOpt } from "./text-slip";

/** Both the printer's text slip and the picture slip (for the print window) take the same lines. */
export interface SlipBuilder {
  text(s: string, o?: TextOpt): SlipBuilder;
  row(l: string, r: string, o?: TextOpt): SlipBuilder;
  item(name: string, qty: string, amt: string, o?: TextOpt): SlipBuilder;
  rule(dashed?: boolean, thick?: boolean): SlipBuilder;
  gap(h?: number): SlipBuilder;
  qr(data: string, size?: number): SlipBuilder;
}

export function billSlip(r: ReceiptData, d: SlipBuilder) {
  const s = r.settings;
  const items = r.lines.reduce((a, l) => a + l.qty, 0);
  d.text(s.name || r.outletName, { size: 30, bold: true, align: "center" });
  if (r.outletName && s.name && r.outletName !== s.name) d.text(r.outletName, { size: 19, align: "center" });
  if (s.address) d.text(s.address, { size: 17, align: "center" });
  if (s.phone) d.text(`Ph: ${s.phone}`, { size: 17, align: "center" });
  if (s.gstin) d.text(`GSTIN: ${s.gstin}`, { size: 17, align: "center" });
  if (s.fssai) d.text(`FSSAI Lic. No: ${s.fssai}`, { size: 17, align: "center" });
  d.gap(4).text(title(), { size: 20, bold: true, align: "center" });
  d.rule();
  d.row(`Bill No: ${r.billNo ?? "—"}`, r.label, { size: 19 });
  d.row(whenText(r.when ?? new Date()), r.by ? `By: ${r.by}` : "", { size: 18 });
  if (r.customer) d.text(`Guest: ${r.customer}`, { size: 18 });
  d.rule();
  d.item("Item", "Qty", "Amount", { size: 17, bold: true });
  d.rule(false);
  for (const l of r.lines) {
    d.item(l.name, String(l.qty), money(l.qty * l.price), { size: 20 });
    if (l.qty > 1) d.text(`  @ ${money(l.price)}`, { size: 16 });
  }
  d.rule();
  d.row(`Items: ${items}   Subtotal`, money(r.totals.subtotal), { size: 19 });
  for (const x of offLines(r)) d.row(x.label, `-${money(x.amount)}`, { size: 19 });
  if (r.totals.discount) d.row("Taxable value", money(r.totals.subtotal - r.totals.discount), { size: 19 });
  if (gstRate() > 0) {
    d.row(`CGST @ ${halfGstLabel()}`, money(r.totals.cgst), { size: 19 });
    d.row(`SGST @ ${halfGstLabel()}`, money(r.totals.sgst), { size: 19 });
  }
  if (Math.abs(r.totals.roundOff) >= 0.01) d.row("Round off", money(r.totals.roundOff), { size: 19 });
  d.rule(false, true);
  d.row("TOTAL", `₹${money(r.totals.total)}`, { size: 28, bold: true });
  d.text(rupeesInWords(r.totals.total), { size: 15 });
  if (r.payments.length) d.gap(4).text(`PAID  ${r.payments.map((p) => `${methodName(p.method)} ₹${money(p.amount)}`).join(" + ")}`, { size: 19, bold: true, invert: true });
  const due = dueOf(r);
  if (due > 0 && s.upi) {
    d.rule();
    d.text(`Scan to pay ₹${money(due)}`, { size: 22, bold: true, align: "center" });
    d.qr(upiUri({ upi: s.upi, payee: s.name || r.outletName, amount: due }), 0.6);
    d.text("Any UPI app · amount fills in", { size: 15, align: "center" }); // not the UPI ID itself (owner's choice, 16 Dec 2026)
  }
  d.gap(6).text(s.billFooter || "Thank you! Please visit again.", { size: 19, bold: true, align: "center" });
  d.text("Computer generated bill · Restropi", { size: 14, align: "center" });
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
