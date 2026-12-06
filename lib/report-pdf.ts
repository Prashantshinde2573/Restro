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
  text(t: string, x: number, size = 10, opts: { bold?: boolean; color?: ReturnType<typeof rgb>; right?: number } = {}) {
    const f = opts.bold ? this.bold : this.font;
    let s = safe(t);
    const max = (opts.right ?? W - M) - x;
    while (s.length > 1 && f.widthOfTextAtSize(s, size) > max) s = s.slice(0, -1);
    this.page.drawText(s, { x, y: this.y, size, font: f, color: opts.color ?? INK });
  }
  right(t: string, xRight: number, size = 10, opts: { bold?: boolean; color?: ReturnType<typeof rgb> } = {}) {
    const f = opts.bold ? this.bold : this.font;
    const s = safe(t);
    this.page.drawText(s, { x: xRight - f.widthOfTextAtSize(s, size), y: this.y, size, font: f, color: opts.color ?? INK });
  }
  rule() {
    this.page.drawLine({ start: { x: M, y: this.y + 6 }, end: { x: W - M, y: this.y + 6 }, thickness: 0.6, color: LINE });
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
    this.y -= 18;
  }
  row(label: string, value: string, opts: { bold?: boolean; color?: ReturnType<typeof rgb>; size?: number } = {}) {
    this.need(18);
    const size = opts.size ?? 10.5;
    this.text(label, M, size, { bold: opts.bold, right: W - M - 140 });
    this.right(value, W - M, size, { bold: opts.bold, color: opts.color });
    this.y -= 6;
    this.rule();
    this.y -= 12;
  }
  /** a table: the last column is a money column (right aligned) */
  table(cols: { label: string; x: number }[], rows: string[][]) {
    this.need(30);
    cols.forEach((c, i) => (i === cols.length - 1 ? this.right(c.label, W - M, 9, { bold: true, color: MUTED }) : this.text(c.label, c.x, 9, { bold: true, color: MUTED, right: cols[i + 1]?.x ? cols[i + 1].x - 6 : W - M })));
    this.y -= 6;
    this.rule();
    this.y -= 12;
    for (const r of rows) {
      this.need(16);
      r.forEach((v, i) => (i === cols.length - 1 ? this.right(v, W - M, 9.5) : this.text(v, cols[i].x, 9.5, { right: cols[i + 1]?.x ? cols[i + 1].x - 6 : W - M })));
      this.y -= 15;
    }
    this.y -= 4;
  }
  note(t: string) {
    this.need(16);
    this.text(t, M, 8.5, { color: MUTED });
    this.y -= 14;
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

    w.section("Expenses of the day");
    if (r.expenses.length) w.table([{ label: "What for", x: M }, { label: "Paid by", x: M + 200 }, { label: "Note", x: M + 270 }, { label: "Added by", x: M + 400 }, { label: "Amount", x: W - M }], r.expenses.map((e) => [e.category, MODE[e.mode] ?? e.mode, e.note ?? "", e.by, rs(e.amount)]));
    else w.note("No expenses added for this day.");
    w.row("Daily expenses", rs(r.spent), { bold: true });

    w.section("Day's account");
    w.row("Sales collected", rs(r.sales));
    w.row("Daily expenses", `- ${rs(r.spent)}`);
    w.row("Left after expenses", rs(r.left), { bold: true, color: r.left < 0 ? ROSE : JADE, size: 12 });

    w.section("Cash drawer");
    w.row("Opening cash (morning change)", r.opening ? rs(r.opening) : "Not added");
    w.row("Cash collected", `+ ${rs(r.cash)}`);
    w.row("Expenses paid in cash", `- ${rs(r.spentCash)}`);
    w.row("Should be in the drawer", rs(r.drawer), { bold: true, color: r.drawer < 0 ? ROSE : JADE, size: 12 });
    w.note("Opening cash is not sales or an expense: profit & loss does not change. Monthly expenses (salary, rent...) are in the monthly profit & loss."); 

    if (r.topDishes.length) {
      w.section("Top dishes");
      w.table([{ label: "Dish", x: M }, { label: "Plates", x: M + 330 }, { label: "Sales (without GST)", x: W - M }], r.topDishes.map((d) => [d.name, String(d.qty), rs(d.sales)]));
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
    if (r.list.length) w.table([{ label: "Date", x: M }, { label: "Type", x: M + 80 }, { label: "What for", x: M + 140 }, { label: "Paid by", x: M + 290 }, { label: "Added by", x: M + 350 }, { label: "Amount", x: W - M }], r.list.map((e) => [e.day, e.kind === "daily" ? "Daily" : "Monthly", e.category + (e.note ? ` (${e.note})` : ""), MODE[e.mode] ?? e.mode, e.by, rs(e.amount)]));
    else w.note("No expenses added for this month.");
    w.note("Profit = sales without GST - daily expenses - monthly expenses. Bills count in the month they were made.");
  });
  return w.doc.save();
}
