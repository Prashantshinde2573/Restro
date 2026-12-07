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
/** Two-column label / amount table */
const KV = [{ label: "", x: M }, { label: "Amount", x: W - M }];
const JADE = rgb(0.055, 0.478, 0.373);
const INK = rgb(0.086, 0.125, 0.11);
const MUTED = rgb(0.38, 0.42, 0.4);
const LINE = rgb(0.86, 0.86, 0.82);
const ROSE = rgb(0.71, 0.26, 0.23);
const JADE_DEEP = rgb(0.035, 0.33, 0.26);
const SOFT = rgb(0.886, 0.945, 0.92);
const BAND = rgb(0.955, 0.958, 0.945);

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
  table(cols: { label: string; x: number }[], rows: string[][], total?: string[]) {
    const last = cols.length - 1;
    const size = 9.5;
    const lh = 12;
    // the money column keeps the width of its widest value, so nothing runs into it
    const moneyW = Math.max(this.bold.widthOfTextAtSize(safe(cols[last].label), 9), ...rows.map((r) => this.font.widthOfTextAtSize(safe(r[last] ?? ""), size)));
    const limit = (i: number) => (i + 1 < last ? cols[i + 1].x : W - M - moneyW) - 8;
    this.need(30);
    this.page.drawRectangle({ x: M, y: this.y - 5, width: W - M * 2, height: 17, color: BAND });
    cols.forEach((c, i) => (i === last ? this.right(c.label.toUpperCase(), W - M - 4, 8, { bold: true, color: MUTED }) : this.text(c.label.toUpperCase(), c.x + (i === 0 ? 4 : 0), 8, { bold: true, color: MUTED, right: limit(i) })));
    this.y -= 19;
    for (const r of rows) {
      const cells = r.slice(0, last).map((v, i) => this.wrap(v, limit(i) - cols[i].x, size, this.font));
      const n = Math.max(1, ...cells.map((c) => c.length));
      this.need(n * lh + 4);
      this.right(r[last] ?? "", W - M - 4, size);
      cells.forEach((c, i) => c.forEach((l, k) => this.page.drawText(l, { x: cols[i].x + (i === 0 ? 4 : 0), y: this.y - k * lh, size, font: this.font, color: INK })));
      this.rule(5 + (n - 1) * lh);
      this.y -= n * lh + 6;
    }
    if (total) {
      this.need(20);
      this.page.drawRectangle({ x: M, y: this.y - 6, width: W - M * 2, height: 18, color: BAND });
      this.right(total[last] ?? "", W - M - 4, size, { bold: true });
      total.slice(0, last).forEach((v, i) => v && this.text(v, cols[i].x + (i === 0 ? 4 : 0), size, { bold: true, right: limit(i) }));
      this.y -= 20;
    }
    this.y -= 6;
  }
  /** headline numbers in soft boxes, side by side */
  tiles(items: { label: string; value: string; sub?: string; bad?: boolean }[]) {
    const gap = 8;
    const w = (W - M * 2 - gap * (items.length - 1)) / items.length;
    const h = 58;
    this.need(h + 12);
    items.forEach((t, i) => {
      const x = M + i * (w + gap);
      this.page.drawRectangle({ x, y: this.y - h + 12, width: w, height: h, color: SOFT });
      const lab = this.wrap(t.label, w - 16, 8.5, this.font)[0];
      this.page.drawText(lab, { x: x + 8, y: this.y - 2, size: 8.5, font: this.font, color: JADE_DEEP });
      let size = 15;
      const val = safe(t.value);
      while (size > 9 && this.bold.widthOfTextAtSize(val, size) > w - 16) size -= 0.5;
      this.page.drawText(val, { x: x + 8, y: this.y - 22, size, font: this.bold, color: t.bad ? ROSE : JADE_DEEP });
      if (t.sub) this.page.drawText(this.wrap(t.sub, w - 16, 8, this.font)[0], { x: x + 8, y: this.y - 36, size: 8, font: this.font, color: MUTED });
    });
    this.y -= h + 8;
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

    w.tiles([
      { label: "Sales", value: rs(r.sales), sub: `${r.bills} paid bills` },
      { label: "Cash", value: rs(r.cash), sub: "in the drawer" },
      { label: "Online", value: rs(r.online), sub: "UPI + card" },
      r.khataGiven || r.khataIn.total || r.khataDue !== undefined
        ? { label: "Khata", value: rs(r.khataGiven), sub: "to be paid later" }
        : { label: "Average bill", value: rs(r.avgBill), sub: "sales / paid bills" },
    ]);

    w.section("Sales");
    w.table(
      KV,
      [
        ["Paid bills", String(r.bills)],
        ["Average bill", rs(r.avgBill)],
        ["Sales without GST", rs(r.netSales)],
        ["GST in sales", rs(r.gst)],
        ...(r.cancelled ? [["Cancelled orders", String(r.cancelled)]] : []),
        ["Discounts given (already taken off)", rs(r.discounts)],
      ],
      ["Total sales (with GST)", rs(r.sales)],
    );

    w.section("Money received");
    const way: [string, keyof typeof r.methods][] = [["Cash", "cash"], ["UPI", "upi"], ["Card", "card"], ...(r.khataGiven ? ([["Khata", "khata"]] as [string, keyof typeof r.methods][]) : [])];
    w.table(
      [{ label: "Method", x: M }, { label: "Bills", x: M + 300 }, { label: "Amount", x: W - M }],
      way.map(([l, k]) => [l, String(r.methodBills[k]), rs(r.methods[k])]),
      ["Total", String(r.bills), rs(r.methods.cash + r.methods.upi + r.methods.card + r.methods.khata)],
    );

    if (r.khataGiven || r.khataIn.total || r.khataDue) {
      w.section("Khata");
      w.table(
        KV,
        [
          ["Put on khata today (not paid yet)", rs(r.khataGiven)],
          ["Paid into khata today - cash", rs(r.khataIn.cash)],
          ["Paid into khata today - UPI", rs(r.khataIn.upi)],
          ["Paid into khata today - card", rs(r.khataIn.card)],
        ],
        r.khataDue !== undefined ? ["Total due (all guests, now)", rs(r.khataDue)] : ["Paid into khata today", rs(r.khataIn.total)],
      );
      w.note("Khata paid in is old bills being paid, so it is not in today's sales. Khata cash is in the drawer below.");
    }

    w.section("Expenses of the day");
    if (r.expenses.length) w.table([{ label: "What for", x: M }, { label: "Paid by", x: M + 120 }, { label: "Note", x: M + 170 }, { label: "Added by", x: M + 320 }, { label: "Amount", x: W - M }], r.expenses.map((e) => [e.category, MODE[e.mode] ?? e.mode, e.note ?? "", e.by, rs(e.amount)]), ["Total", "", "", "", rs(r.spent)]);
    else w.note("No expenses added for this day.");

    w.section("Day's account");
    w.table(KV, [["Total sales (with GST)", rs(r.sales)], ["Daily expenses", `- ${rs(r.spent)}`]], ["Left after expenses", rs(r.left)]);

    w.section("Cash drawer");
    w.table(
      KV,
      [
        ["Opening cash (morning)", r.opening ? rs(r.opening) : "Not added"],
        ["Cash received from sales", `+ ${rs(r.cash)}`],
        ...(r.khataIn.cash ? [["Khata paid in cash", `+ ${rs(r.khataIn.cash)}`]] : []),
        ["Expenses paid in cash", `- ${rs(r.spentCash)}`],
        ...(r.paidOut ? [["Cash paid out (staff salary / advance)", `- ${rs(r.paidOut)}`]] : []),
      ],
      ["Expected cash in drawer", rs(r.drawer)],
    );
    w.note("UPI and card payments go to the bank, not the drawer. Opening cash is not sales or an expense: profit & loss does not change. Monthly expenses (salary, rent...) are in the monthly profit & loss.");

    if (r.topDishes.length) {
      w.section("Top dishes");
      w.table([{ label: "Dish", x: M }, { label: "Plates", x: M + 300 }, { label: "Sales (without GST)", x: W - M }], r.topDishes.map((d) => [d.name, String(d.qty), rs(d.sales)]), ["Total (these dishes)", String(r.topDishes.reduce((a, d) => a + d.qty, 0)), rs(r.topDishes.reduce((a, d) => a + d.sales, 0))]);
    }
    if (r.categories.length) {
      w.section("Sales by category");
      w.table([{ label: "Category", x: M }, { label: "Sales (without GST)", x: W - M }], r.categories.map((c) => [c.name, rs(c.sales)]), ["Total", rs(r.categories.reduce((a, c) => a + c.sales, 0))]);
    }
    if (r.channels.length) {
      w.section("Where orders came from");
      w.table([{ label: "From", x: M }, { label: "Paid bills", x: W - M }], r.channels.map((c) => [c.name, String(c.bills)]), ["Total", String(r.channels.reduce((a, c) => a + c.bills, 0))]);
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
    w.tiles([
      { label: "Sales without GST", value: rs(r.netSales), sub: `${r.bills} paid bills` },
      { label: "All expenses", value: rs(r.expenses), sub: "daily + monthly" },
      { label: r.profit < 0 ? "Loss" : "Profit", value: rs(Math.abs(r.profit)), sub: r.margin !== null ? `${r.margin}% margin` : undefined, bad: r.profit < 0 },
    ]);
    w.section("Summary");
    w.table(
      KV,
      [
        ["Paid bills", String(r.bills)],
        ["Sales (with GST)", rs(r.sales)],
        ["GST (goes to the government)", `- ${rs(r.gst)}`],
        ["Sales without GST", rs(r.netSales)],
        ["Daily expenses", `- ${rs(r.daily)}`],
        ["Monthly expenses", `- ${rs(r.monthly)}`],
        ...(r.margin !== null ? [["Margin (profit / sales without GST)", `${r.margin}%`]] : []),
      ],
      [r.profit < 0 ? "Loss" : "Profit", rs(Math.abs(r.profit))],
    );
    w.section("Money received");
    w.table(KV, [["Cash", rs(r.cash)], ["Online (UPI + card)", rs(r.online)]], ["Total", rs(r.cash + r.online)]);
    if (r.byCategory.length) {
      w.section("Expenses by category");
      w.table([{ label: "Category", x: M }, { label: "Amount", x: W - M }], r.byCategory.map((c) => [c.category, rs(c.amount)]), ["Total", rs(r.expenses)]);
    }
    w.section("Every expense");
    if (r.list.length) w.table([{ label: "Date", x: M }, { label: "Type", x: M + 62 }, { label: "What for", x: M + 112 }, { label: "Paid by", x: M + 262 }, { label: "Added by", x: M + 307 }, { label: "Amount", x: W - M }], r.list.map((e) => [e.day, e.kind === "daily" ? "Daily" : "Monthly", e.category + (e.note ? ` (${e.note})` : ""), MODE[e.mode] ?? e.mode, e.by, rs(e.amount)]));
    else w.note("No expenses added for this month.");
    w.note("Profit = sales without GST - daily expenses - monthly expenses. Bills count in the month they were made.");
  });
  return w.doc.save();
}
