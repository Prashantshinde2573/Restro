// The bill, three ways: printed receipt (80 mm thermal printer or A4 via the
// browser), a PDF to share, and a WhatsApp e-bill. Same content in all three.
import { gstRate, halfGstLabel, inr } from "@/lib/format";
import { invoicePdf, rupeesInWords } from "./invoice-pdf";
import QRCode from "qrcode";
import { upiUri } from "./upi";
import { billPrinters, printSlip, reportPrintError } from "@/lib/print/printers";
import { billSlip } from "@/lib/print/slips";
import { english } from "@/lib/print/text-slip";

/** Printed bills are in English letters only (Marathi/Hindi names written in English). */
const englishReceipt = (r: ReceiptData): ReceiptData => ({
  ...r,
  settings: { ...r.settings, name: english(r.settings.name), address: english(r.settings.address), billFooter: r.settings.billFooter ? english(r.settings.billFooter) : r.settings.billFooter },
  outletName: english(r.outletName),
  label: english(r.label),
  lines: r.lines.map((l) => ({ ...l, name: english(l.name) })),
  discounts: r.discounts?.map((d) => ({ ...d, label: english(d.label) })),
  charges: r.charges?.map((c) => ({ ...c, label: english(c.label) })),
  by: r.by ? english(r.by) : r.by,
  customer: r.customer ? english(r.customer) : r.customer,
});
import type { OutletSettings, Payment } from "@/lib/types";

export interface ReceiptData {
  settings: OutletSettings;
  outletName: string;
  label: string; // "Table T4", "Takeaway"
  billNo?: number;
  lines: { name: string; qty: number; price: number }[];
  totals: { subtotal: number; discount: number; charges?: number; taxable?: number; cgst: number; sgst: number; roundOff: number; total: number };
  payments: Payment[];
  /** each discount with its reason ("Coupon WELCOME26", "Stamp card · Free coffee"); else one "Discount" line */
  discounts?: { label: string; amount: number }[];
  /** extra charges added on top of the items ("Cake cutting", "Seating charge (1h 30m)") */
  charges?: { label: string; amount: number }[];
  by?: string; // who billed it
  customer?: string;
  when?: Date;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export const money = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const methodName = (m: string) => (m === "upi" ? "UPI" : m === "cash" ? "Cash" : m === "card" ? "Card" : m);
export const title = () => (gstRate() > 0 ? "TAX INVOICE" : "BILL");
/** The discount lines of a bill: each with its reason when known. */
export const offLines = (r: ReceiptData) =>
  r.discounts?.filter((d) => d.amount > 0).length ? r.discounts.filter((d) => d.amount > 0) : r.totals.discount ? [{ label: "Discount", amount: r.totals.discount }] : [];
/** The extra-charge lines of a bill. */
export const chargeLines = (r: ReceiptData) => (r.charges ?? []).filter((c) => c.amount > 0);
/** "Taxable value" is shown when it differs from the item subtotal (a discount or an extra charge). */
export const taxableOf = (r: ReceiptData) => Math.round((r.totals.subtotal - r.totals.discount + chargeLines(r).reduce((s, c) => s + c.amount, 0)) * 100) / 100;
export const whenText = (d: Date) => `${d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}, ${d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`;

/** File name for this bill when printed, saved as PDF or shared: "Chai_Point_Cafe_101". */
export function billFileName(r: Pick<ReceiptData, "settings" | "outletName" | "billNo" | "when">) {
  const cafe = (r.settings.name || r.outletName || "Bill")
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s-]+/g, "_")
    .slice(0, 40) || "Bill";
  const d = r.when ?? new Date();
  const no = r.billNo ?? `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}_${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
  return `${cafe}_${no}`;
}

/** Still to pay on this bill (nothing once it's paid). */
export const dueOf = (r: ReceiptData) => Math.max(0, Math.round((r.totals.total - r.payments.reduce((a, p) => a + p.amount, 0)) * 100) / 100);

/** A black-and-white UPI QR as SVG for the printed bill: the guest scans it, the exact amount fills in. */
function payQrSvg(upi: string, payee: string, amount: number) {
  const qr = QRCode.create(upiUri({ upi, payee, amount }), { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.modules.get(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${n + 4} ${n + 4}" width="160" height="160" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

export function printReceipt(input: ReceiptData) {
  const r = englishReceipt(input);
  // a bill printer set up on this device (Bluetooth / USB / serial): straight to it, no print window
  const set = billPrinters();
  const direct = set.find((p) => p.kind !== "system");
  if (direct) {
    printSlip(direct, (b) => billSlip(r, b), { tapped: true }).catch((e) => reportPrintError(direct, e));
    return true;
  }
  const narrow = set.some((p) => p.kind === "system" && p.paper === 58); // a 58 mm printer through the print window
  const file = billFileName(r);
  const s = r.settings;
  const now = r.when ?? new Date();
  const items = r.lines.reduce((a, l) => a + l.qty, 0);
  const rows = r.lines
    .map((l) => `<tr><td class=n>${esc(l.name)}</td><td class=c>${l.qty}</td><td class=r>${money(l.price)}</td><td class=r>${money(l.qty * l.price)}</td></tr>`)
    .join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(file)}</title><style>
    @page{size:${narrow ? 58 : 80}mm auto;margin:${narrow ? 1.5 : 3}mm}
    *{box-sizing:border-box}
    body{font:${narrow ? 10.5 : 12}px/1.4 "Segoe UI",Roboto,Arial,sans-serif;color:#000;width:${narrow ? 54 : 74}mm;margin:0 auto;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .center{text-align:center}.sm{font-size:10.5px}.xs{font-size:9.5px;color:#333}
    h1{font-size:17px;margin:0;letter-spacing:.01em}
    .tag{display:inline-block;margin:6px 0 2px;padding:2px 10px;border:1.5px solid #000;border-radius:999px;font-weight:700;font-size:10.5px;letter-spacing:.12em}
    .meta{display:flex;justify-content:space-between;font-size:11px;margin:1px 0}
    table{width:100%;border-collapse:collapse}
    th{font-size:9.5px;text-transform:uppercase;letter-spacing:.06em;text-align:left;border-bottom:1px solid #000;padding:3px 0}
    td{padding:3px 0;vertical-align:top}.n{padding-right:4px}.c{text-align:center;width:22px}.r{text-align:right;white-space:nowrap;padding-left:4px}
    th.c{text-align:center}th.r{text-align:right}
    hr{border:0;border-top:1px dashed #000;margin:7px 0}
    .tot td{padding:1.5px 0}.grand td{font-size:16px;font-weight:800;padding-top:5px;border-top:1.5px solid #000}
    .paid{margin-top:6px;padding:5px 7px;border:1px solid #000;border-radius:6px;font-size:11px}
    .foot{margin-top:8px;font-weight:600}
    .pay{margin-top:8px;padding-top:6px;border-top:1px dashed #000}.pay svg{display:block;margin:4px auto}
  </style></head><body>
    <div class=center>
      ${s.logo ? `<img src="${esc(s.logo)}" alt="" style="display:block;margin:0 auto 4px;max-height:52px;max-width:60%;filter:grayscale(1) contrast(1.2)">` : ""}
      <h1>${esc(s.name || r.outletName)}</h1>
      ${r.outletName && s.name && r.outletName !== s.name ? `<div class=sm>${esc(r.outletName)}</div>` : ""}
      ${s.address ? `<div class=xs>${esc(s.address)}</div>` : ""}
      ${s.phone ? `<div class=xs>Ph: ${esc(s.phone)}</div>` : ""}
      ${s.gstin ? `<div class=xs>GSTIN: ${esc(s.gstin)}</div>` : ""}
      ${s.fssai ? `<div class=xs>FSSAI Lic. No: ${esc(s.fssai)}</div>` : ""}
      <div class=tag>${title()}</div>
    </div>
    <hr>
    <div class=meta><span><b>Bill No:</b> ${r.billNo ?? "—"}</span><span>${esc(r.label)}</span></div>
    <div class=meta><span>${esc(whenText(now))}</span><span>${r.by ? `By: ${esc(r.by)}` : ""}</span></div>
    ${r.customer ? `<div class=meta><span>Guest: ${esc(r.customer)}</span><span></span></div>` : ""}
    <hr>
    <table><thead><tr><th>Item</th><th class=c>Qty</th><th class=r>Rate</th><th class=r>Amount</th></tr></thead><tbody>${rows}</tbody></table>
    <hr>
    <table class=tot>
      <tr><td>Items: ${items}</td><td class=r>Subtotal</td><td class=r>${money(r.totals.subtotal)}</td></tr>
      ${offLines(r).map((d) => `<tr><td></td><td class=r>${esc(d.label)}</td><td class=r>-${money(d.amount)}</td></tr>`).join("")}
      ${chargeLines(r).map((c) => `<tr><td></td><td class=r>${esc(c.label)}</td><td class=r>+${money(c.amount)}</td></tr>`).join("")}
      ${r.totals.discount || chargeLines(r).length ? `<tr><td></td><td class=r>Taxable value</td><td class=r>${money(taxableOf(r))}</td></tr>` : ""}
      ${gstRate() > 0 ? `<tr><td></td><td class=r>CGST @ ${halfGstLabel()}</td><td class=r>${money(r.totals.cgst)}</td></tr><tr><td></td><td class=r>SGST @ ${halfGstLabel()}</td><td class=r>${money(r.totals.sgst)}</td></tr>` : ""}
      ${Math.abs(r.totals.roundOff) >= 0.01 ? `<tr><td></td><td class=r>Round off</td><td class=r>${money(r.totals.roundOff)}</td></tr>` : ""}
      <tr class=grand><td colspan=2>TOTAL</td><td class=r>₹${money(r.totals.total)}</td></tr>
    </table>
    <div class=xs>${esc(rupeesInWords(r.totals.total))}</div>
    ${r.payments.length ? `<div class=paid><b>PAID</b> &nbsp;${r.payments.map((p) => `${methodName(p.method)} ₹${money(p.amount)}`).join(" + ")}</div>` : ""}
    ${dueOf(r) > 0 && s.upi ? `<div class="center pay"><div class=sm><b>Scan to pay ₹${money(dueOf(r))}</b></div>${payQrSvg(s.upi, s.name || r.outletName, dueOf(r))}<div class=xs>Any UPI app · amount fills in</div></div>` : ""}
    <div class="center foot">${esc(s.billFooter || "Thank you! Please visit again.")}</div>
    <div class="center xs" style="margin-top:4px">Computer generated bill · Restropi</div>
    <script>window.onload=()=>{window.print();setTimeout(()=>window.close(),300)}</script>
  </body></html>`;
  const w = window.open("", "_blank", "width=420,height=700");
  if (!w) return false;
  w.document.write(html);
  w.document.close();
  // "Save as PDF" names the file after the page title. Some phones and the installed app
  // print from this window's title instead, so name it the same for a minute.
  const before = document.title;
  document.title = file;
  window.setTimeout(() => { if (document.title === file) document.title = before; }, 60_000);
  return true;
}

/** WhatsApp e-bill: short, clear, looks like a bill. */
export function receiptText(r: ReceiptData) {
  const s = r.settings;
  const now = r.when ?? new Date();
  const line = "━━━━━━━━━━━━━━━";
  const out = [
    `*${s.name || r.outletName}*`,
    [r.outletName && r.outletName !== s.name ? r.outletName : "", s.phone ? `📞 ${s.phone}` : ""].filter(Boolean).join(" · "),
    s.gstin ? `GSTIN ${s.gstin}` : "",
    "",
    `🧾 *${title() === "BILL" ? "Bill" : "Tax invoice"}${r.billNo ? ` #${r.billNo}` : ""}*`,
    `${r.label} · ${whenText(now)}`,
    line,
    ...r.lines.map((l) => `${l.qty} × ${l.name}  —  ${inr(l.qty * l.price)}`),
    line,
    `Subtotal: ${inr(r.totals.subtotal, { decimals: true })}`,
    ...offLines(r).map((d) => `🎁 ${d.label}: −${inr(d.amount, { decimals: true })}`),
    ...chargeLines(r).map((c) => `➕ ${c.label}: +${inr(c.amount, { decimals: true })}`),
    gstRate() > 0 ? `CGST ${halfGstLabel()}: ${inr(r.totals.cgst, { decimals: true })}` : "",
    gstRate() > 0 ? `SGST ${halfGstLabel()}: ${inr(r.totals.sgst, { decimals: true })}` : "",
    `*Total: ${inr(r.totals.total)}*`,
    r.payments.length ? `✅ Paid · ${r.payments.map((p) => `${methodName(p.method)} ${inr(p.amount)}`).join(" + ")}` : "",
    "",
    `${s.billFooter || "Thank you for visiting us!"} 🙏`,
    "_Bill sent via Restropi_",
  ];
  return out.filter((x, i, a) => x !== "" || (a[i - 1] ?? "") !== "").join("\n").trim();
}

/** The same bill as a PDF (to share on WhatsApp or save). */
export function receiptPdfBlob(r: ReceiptData) {
  const s = r.settings;
  return invoicePdf({
    business: s.name || r.outletName,
    outletName: r.outletName && r.outletName !== s.name ? r.outletName : undefined,
    address: s.address,
    phone: s.phone,
    gstin: s.gstin,
    fssai: s.fssai,
    title: title(),
    billNo: r.billNo,
    where: r.label,
    when: r.when ?? new Date(),
    by: r.by,
    customer: r.customer,
    lines: r.lines,
    subtotal: r.totals.subtotal,
    discount: r.totals.discount,
    discounts: offLines(r),
    charges: chargeLines(r),
    gstHalfLabel: halfGstLabel(),
    cgst: r.totals.cgst,
    sgst: r.totals.sgst,
    roundOff: r.totals.roundOff,
    total: r.totals.total,
    payments: r.payments.map((p) => ({ label: methodName(p.method), amount: p.amount })),
    words: rupeesInWords(r.totals.total),
    footer: s.billFooter || "Thank you! Please visit again.",
  });
}
