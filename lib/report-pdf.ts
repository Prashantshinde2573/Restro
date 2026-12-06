// The daily report and the monthly profit & loss as PDF files (English; Marathi/Hindi names are written
// in English letters, like the printed bills). The same code makes the PDF in the app and on the server.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { english } from "./print/text-slip";
import type { DailyReport, MonthlyReport } from "./report-calc";

/** Only what the PDF's built-in font can draw: English letters, numbers and signs. */
const safe = (t: string) => english(t).replace(/[^\x20-\x7E]/g, "").replace(/\s+/g, " ").trim();

const W = 595.28;
const H = 841.89;
const M = 42;
const JADE = rgb(0.055, 0.478, 0.373);
const INK = rgb(0.086, 0.125, 0.11);
const MUTED = rgb(0.38, 0.42, 0.4);
const LINE = rgb(0.86, 0.86, 0.82);
const ROSE = rgb(0.71, 0.26, 0.23);

export const rs = (n: number) => {
  const neg = n < 0;
  const v = Math.abs(n);
  const s = v.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
  return `${neg ? "- " : ""}Rs. ${s}`;
};
const niceDay = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
};
const niceMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
};
const MODE: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", bank: "Bank" };

class Writer {
  doc!: PDFDocument;
  page!: PDFPage;
  font!: PDFFont;
  bold!: PDFFont;
  y = 0;
  static async make() {
    const w = new Writer();
    w.doc = await PDFDocument.create();
    w.font = await w.doc.embedFont(StandardFonts.Helvetica);
    w.bold = await w.doc.embedFont(StandardFonts.HelveticaBold);
    w.newPage();
    return w;
  }
  newPage() {
    this.page = this.doc.addPage([W, H]);
    this.y = H - M;
    this.page.drawText("Restropi", { x: W - M - this.bold.widthOfTextAtSize("Restropi", 9), y: 24, size: 9, font: this.bold, color: JADE });
  }
  need(h: number) {
    if (this.y - h < M + 20) this.newPage();
  }
  /** Split text into lines that fit `max` points (long words are cut into pieces, never dropped). */
  wrap(t: string, max: number, size: number, f: PDFFont): string[] {
    const words = safe(t).split(" ").filter(Boolean);
    const lines: string[] = [];
    let cur = "";
    const fits = (x: string) => f.widthOfTextAtSize(x, size) <= max;
    for (let w of words) {
      while (!fits(w)) {
        let i = w.length - 1;
        while (i > 1 && !fits(w.slice(0, i))) i--;
        if (cur) { lines.push(cur); cur = ""; }
        lines.push(w.slice(0, i));
        w = w.slice(i);
      }
      const next = cur ? `${cur} ${w}` : w;
      if (fits(next)) cur = next;
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [""];
  }
  text(t: string, x: number, size = 10, opts: { bold?: boolean; color?: ReturnType<typeof rgb>; right?: number } = {}) {
    const f = opts.bold ? this.bold : this.font;
    const [first] = this.wrap(t, (opts.right ?? W - M) - x, size, f);
    this.page.drawText(first, { x, y: this.y, size, font: f, color: opts.color ?? INK });
  }
  right(t: string, xRight: number, size = 10, opts: { bold?: boolean; color?: ReturnType<typeof rgb> } = {}) {
    const f = opts.bold ? this.bold : this.font;
    const s = safe(t);
    this.page.drawText(s, { x: xRight - f.widthOfTextAtSize(s, size), y: this.y, size, font: f, color: opts.color ?? INK });
  }
  /** a thin line under the text just written */
  rule(below = 6) {
    this.page.drawLine({ start: { x: M, y: this.y - below }, end: { x: W - M, y: this.y - below }, thickness: 0.6, color: LINE });
  }
  head(title: string, sub: string, who: string) {
    this.text(who, M, 11, { bold: true, color: JADE });
    this.y -= 26;
    this.text(title, M, 20, { bold: true });
    this.y -= 18;
    this.text(sub, M, 11, { color: MUTED });
    this.y -= 26;
  }
  section(t: string) {
    this.need(40);
    this.y -= 6;
    this.text(t, M, 12, { bold: true, color: JADE });
    this.y -= 20;
  }
  /** label on the left (wraps), value on the right */
  row(label: string, value: string, opts: { bold?: boolean; color?: ReturnType<typeof rgb>; size?: number } = {}) {
    const size = opts.size ?? 10.5;
    const f = opts.bold ? this.bold : this.font;
    const vw = f.widthOfTextAtSize(safe(value), size);
    const lines = this.wrap(label, W - M * 2 - vw - 16, size, f);
    const lh = size + 3;
    this.need(lines.length * lh + 10);
    this.right(value, W - M, size, { bold: opts.bold, color: opts.color });
    lines.forEach((l, i) => {
      if (i) this.y -= lh;
      this.page.drawText(l, { x: M, y: this.y, size, font: f, color: INK });
    });
    this.rule(7);
    this.y -= size + 11;
  }
  /** a table: the last column is a money column (right aligned); other cells wrap */
  table(cols: { label: string; x: number }[], rows: string[][]) {
    const last = cols.length - 1;
    const size = 9.5;
    const lh = 12;
    // the money column keeps the width of its widest value, so nothing runs into it
    const moneyW = Math.max(this.bold.widthOfTextAtSize(safe(cols[last].label), 9), ...rows.map((r) => this.font.widthOfTextAtSize(safe(r[last] ?? ""), size)));
    const limit = (i: number) => (i + 1 < last ? cols[i + 1].x : W - M - moneyW) - 8;
    this.need(30);
    cols.forEach((c, i) => (i === last ? this.right(c.label, W - M, 9, { bold: true, color: MUTED }) : this.text(c.label, c.x, 9, { bold: true, color: MUTED, right: limit(i) })));
    this.rule(5);
    this.y -= 17;
    for (const r of rows) {
      const cells = r.slice(0, last).map((v, i) => this.wrap(v, limit(i) - cols[i].x, size, this.font));
      const n = Math.max(1, ...cells.map((c) => c.length));
      this.need(n * lh + 4);
      this.right(r[last] ?? "", W - M, size);
      cells.forEach((c, i) => c.forEach((l, k) => this.page.drawText(l, { x: cols[i].x, y: this.y - k * lh, size, font: this.font, color: INK })));
      this.y -= n * lh + 5;
    }
    this.y -= 4;
  }
  note(t: string) {
    const lines = this.wrap(t, W - M * 2, 8.5, this.font);
    this.need(lines.length * 11 + 6);
    for (const l of lines) {
      this.page.drawText(l, { x: M, y: this.y, size: 8.5, font: this.font, color: MUTED });
      this.y -= 11;
    }
    this.y -= 4;
  }
}

/** One PDF with a daily report for each outlet. */
export async function dailyPdf(restaurant: string, reports: DailyReport[]): Promise<Uint8Array> {
  const w = await Writer.make();
  reports.forEach((r, i) => {
    if (i > 0) w.newPage();
    w.head("Daily report", `${niceDay(r.day)}${reports.length > 1 || r.outletName ? ` - ${r.outletName}` : ""}`, restaurant);

    w.section("Sales");
    w.row("Paid bills", String(r.bills));
    w.row("Sales (with GST)", rs(r.sales), { bold: true });
    w.row("GST in sales", rs(r.gst));
    w.row("Sales without GST", rs(r.netSales));
    w.row("Average bill", rs(r.avgBill));
    w.row("Discounts given", rs(r.discounts));
    if (r.cancelled) w.row("Cancelled orders", String(r.cancelled));

    w.section("Money received");
    w.row("Cash", rs(r.methods.cash));
    w.row("UPI", rs(r.methods.upi));
    w.row("Card", rs(r.methods.card));
    w.row("Online total (UPI + card)", rs(r.online), { bold: true });
    if (r.khataGiven) w.row("On khata (to be paid later)", rs(r.khataGiven));

    if (r.khataGiven || r.khataIn.total) {
      w.section("Khata");
      w.row("Bills put on khata today", rs(r.khataGiven));
      w.row("Paid into khatas today", rs(r.khataIn.total), { bold: true });
      if (r.khataIn.total) w.note(`Cash ${rs(r.khataIn.cash)} - UPI ${rs(r.khataIn.upi)} - Card ${rs(r.khataIn.card)}. Khata cash is in the drawer below.`);
    }

    w.section("Expenses of the day");
    if (r.expenses.length) w.table([{ label: "What for", x: M }, { label: "Paid by", x: M + 120 }, { label: "Note", x: M + 170 }, { label: "Added by", x: M + 320 }, { label: "Amount", x: W - M }], r.expenses.map((e) => [e.category, MODE[e.mode] ?? e.mode, e.note ?? "", e.by, rs(e.amount)]));
    else w.note("No expenses added for this day.");
    w.row("Daily expenses", rs(r.spent), { bold: true });

    w.section("Day's account");
    w.row("Sales collected", rs(r.sales));
    w.row("Daily expenses", `- ${rs(r.spent)}`);
    w.row("Left after expenses", rs(r.left), { bold: true, color: r.left < 0 ? ROSE : JADE, size: 12 });

    w.section("Cash drawer");
    w.row("Opening cash (morning change)", r.opening ? rs(r.opening) : "Not added");
    w.row("Cash collected", `+ ${rs(r.cash)}`);
    if (r.khataIn.cash) w.row("Khata paid in cash", `+ ${rs(r.khataIn.cash)}`);
    w.row("Expenses paid in cash", `- ${rs(r.spentCash)}`);
    w.row("Should be in the drawer", rs(r.drawer), { bold: true, color: r.drawer < 0 ? ROSE : JADE, size: 12 });
    w.note("Opening cash is not sales or an expense: profit & loss does not change. Monthly expenses (salary, rent...) are in the monthly profit & loss.");

    if (r.topDishes.length) {
      w.section("Top dishes");
      w.table([{ label: "Dish", x: M }, { label: "Plates", x: M + 300 }, { label: "Sales (without GST)", x: W - M }], r.topDishes.map((d) => [d.name, String(d.qty), rs(d.sales)]));
    }
    if (r.categories.length) {
      w.section("Sales by category");
      w.table([{ label: "Category", x: M }, { label: "Sales (without GST)", x: W - M }], r.categories.map((c) => [c.name, rs(c.sales)]));
    }
    if (r.channels.length) {
      w.section("Where orders came from");
      w.table([{ label: "From", x: M }, { label: "Paid bills", x: W - M }], r.channels.map((c) => [c.name, String(c.bills)]));
    }
  });
  return w.doc.save();
}

/** One PDF with the month's profit & loss for each outlet. */
export async function monthlyPdf(restaurant: string, reports: MonthlyReport[]): Promise<Uint8Array> {
  const w = await Writer.make();
  reports.forEach((r, i) => {
    if (i > 0) w.newPage();
    w.head("Profit & loss", `${niceMonth(r.month)}${r.outletName ? ` - ${r.outletName}` : ""}`, restaurant);
    w.section("Summary");
    w.row("Paid bills", String(r.bills));
    w.row("Sales (with GST)", rs(r.sales));
    w.row("GST (goes to the government)", `- ${rs(r.gst)}`);
    w.row("Sales without GST", rs(r.netSales), { bold: true });
    w.row("Daily expenses", `- ${rs(r.daily)}`);
    w.row("Monthly expenses", `- ${rs(r.monthly)}`);
    w.row(r.profit < 0 ? "Loss" : "Profit", rs(Math.abs(r.profit)), { bold: true, size: 14, color: r.profit < 0 ? ROSE : JADE });
    if (r.margin !== null) w.row("Margin (profit / sales without GST)", `${r.margin}%`);
    w.section("Money received");
    w.row("Cash", rs(r.cash));
    w.row("Online (UPI + card)", rs(r.online));
    if (r.byCategory.length) {
      w.section("Expenses by category");
      w.table([{ label: "Category", x: M }, { label: "Amount", x: W - M }], r.byCategory.map((c) => [c.category, rs(c.amount)]));
    }
    w.section("Every expense");
    if (r.list.length) w.table([{ label: "Date", x: M }, { label: "Type", x: M + 62 }, { label: "What for", x: M + 112 }, { label: "Paid by", x: M + 262 }, { label: "Added by", x: M + 307 }, { label: "Amount", x: W - M }], r.list.map((e) => [e.day, e.kind === "daily" ? "Daily" : "Monthly", e.category + (e.note ? ` (${e.note})` : ""), MODE[e.mode] ?? e.mode, e.by, rs(e.amount)]));
    else w.note("No expenses added for this month.");
    w.note("Profit = sales without GST - daily expenses - monthly expenses. Bills count in the month they were made.");
  });
  return w.doc.save();
}
