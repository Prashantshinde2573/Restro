import { describe, expect, it } from "vitest";
import { baseline, kotJobs } from "@/lib/print/kot-diff";
import type { Order, OrderLine } from "@/lib/types";
import { DOTS, toMono } from "@/lib/print/escpos";

const l = (name: string, qty: number, extra: Partial<OrderLine> = {}): OrderLine => ({ itemId: name, name, qty, price: 100, station: "kitchen", ...extra });
type O = Pick<Order, "lines" | "cancelledLines" | "status" | "cancelReason">;
const names = (ls: { name: string; qty: number }[]) => ls.map((x) => `${x.qty} ${x.name}`);

describe("auto KOT: what to print", () => {
  it("a new order prints once, when it reaches the kitchen", () => {
    const o: O = { status: "new", lines: [l("Paneer Tikka", 2), l("Naan", 4)] };
    const a = kotJobs(o, "new", undefined);
    expect(a.add).toEqual([]); // waiting to be accepted
    const b = kotJobs({ ...o, status: "accepted" }, "accepted", a.next);
    expect(names(b.add)).toEqual(["2 Paneer Tikka", "4 Naan"]);
    expect(b.addKind).toBe("new");
    const c = kotJobs({ ...o, status: "preparing" }, "preparing", b.next);
    expect(c.add).toEqual([]); // never twice
  });
  it("an add-on prints only what was added", () => {
    const o: O = { status: "accepted", lines: [l("Naan", 2)] };
    const a = kotJobs(o, "accepted", undefined);
    const b = kotJobs({ ...o, lines: [l("Naan", 2), l("Naan", 1, { round: 1, addOn: true }), l("Lassi", 1, { round: 1, addOn: true })] }, "accepted", a.next);
    expect(names(b.add)).toEqual(["1 Naan", "1 Lassi"]);
    expect(b.addKind).toBe("addon");
  });
  it("a cancelled dish prints a cancel slip; the whole order too", () => {
    const o: O = { status: "accepted", lines: [l("Naan", 3), l("Dal", 1)] };
    const a = kotJobs(o, "accepted", undefined);
    const b = kotJobs({ ...o, lines: [l("Naan", 2), l("Dal", 1)], cancelledLines: [{ ...l("Naan", 1), cancelledAt: "", by: "Raj", reason: "Out of stock" }] }, "accepted", a.next);
    expect(names(b.cancel)).toEqual(["1 Naan"]);
    expect(b.reason).toBe("Out of stock");
    expect(b.add).toEqual([]);
    const c = kotJobs({ status: "cancelled", lines: [l("Naan", 2), l("Dal", 1)], cancelledLines: b.next.x ? [{ ...l("Naan", 1), cancelledAt: "", by: "Raj" }] : [], cancelReason: "Wrong order" }, "cancelled", b.next);
    expect(names(c.cancel)).toEqual(["2 Naan", "1 Dal"]);
    expect(kotJobs({ status: "cancelled", lines: [l("Naan", 2)] }, "cancelled", c.next).cancel).toEqual([]);
  });
  it("orders from before Auto KOT never print", () => {
    const o: O = { status: "preparing", lines: [l("Naan", 2)] };
    expect(kotJobs(o, "preparing", baseline(o)).add).toEqual([]);
  });
  it("a dish never sent to the kitchen and then cancelled prints nothing", () => {
    expect(kotJobs({ status: "cancelled", lines: [l("Naan", 1)] }, "cancelled", kotJobs({ status: "new", lines: [l("Naan", 1)] }, "new", undefined).next).cancel).toEqual([]);
  });
});

describe("printer bytes", () => {
  it("turns a picture into black and white rows", () => {
    const w = 16, h = 2;
    const data = new Uint8ClampedArray(w * h * 4).fill(255);
    data.set([0, 0, 0, 255], 0); // first dot black
    const m = toMono({ width: w, height: h, data } as unknown as ImageData);
    expect(m.bytesPerRow).toBe(2);
    expect(m.bits[0]).toBe(0x80);
    expect(m.bits[1]).toBe(0);
    expect(DOTS[58]).toBe(384);
  });
});

import { TextSlip, english } from "@/lib/print/text-slip";
import { billSlip, kotSlip } from "@/lib/print/slips";

/** What the paper shows: the printable text of the bytes, line by line. */
const paper = (b: Uint8Array) => {
  const out: string[] = [];
  let line = "";
  for (let i = 0; i < b.length; i++) {
    const c = b[i];
    if (c === 0x1b || c === 0x1d) {
      // skip a command: ESC/GS + its bytes (the QR "store" carries its data)
      if (c === 0x1d && b[i + 1] === 0x28 && b[i + 2] === 0x6b) i += 4 + (b[i + 3] | (b[i + 4] << 8));
      else i += b[i + 1] === 0x56 ? 3 : 2;
      continue;
    }
    if (c === 0x0a) out.push(line), (line = "");
    else line += String.fromCharCode(c);
  }
  return out;
};

describe("printed in English, plain text", () => {
  it("writes Marathi in English letters and ₹ as Rs.", () => {
    expect(english("पनीर टिक्का ₹120 × 2")).toBe("Paneer Tikka Rs.120 x 2");
    expect(english("Café · Special")).toBe("Cafe - Special");
  });
  it("a 58 mm bill: every line fits 32 letters, only English bytes", () => {
    const t = new TextSlip(58);
    billSlip(
      {
        settings: { name: "अन्नपूर्णा कॅफे", address: "Baner Road, Pune", upi: "cafe@okhdfc" } as never,
        outletName: "Baner", label: "Table T4", billNo: 12, by: "Rohan",
        lines: [{ name: "मसाला डोसा Special Mysore style with chutney", qty: 2, price: 140 }, { name: "Butter Naan", qty: 4, price: 60 }],
        totals: { subtotal: 520, discount: 0, cgst: 13, sgst: 13, roundOff: 0, total: 546 }, payments: [],
      },
      t,
    );
    const b = t.bytes();
    const lines = paper(b);
    expect(lines.every((l) => l.length <= 34)).toBe(true); // 32 + spaces of an inverted line
    expect(lines.join("\n")).toContain("Butter Naan");
    expect(lines.join("\n")).toMatch(/Masala Dosa/);
    expect(lines.join("\n")).toContain("Scan & pay Rs.546.00 by UPI");
  });
  it("a KOT on 80 mm", () => {
    const t = new TextSlip(80);
    kotSlip({ kind: "new", where: "Table T4", number: 7, at: new Date(), lines: [{ qty: 2, name: "पनीर टिक्का", note: "कमी तिखट" }] }, t);
    const s = paper(t.bytes()).join("\n");
    expect(s).toContain("KOT");
    expect(s).toContain("Paneer Tikka");
    expect(s).not.toMatch(/[^\x00-\x7F]/);
  });
});

import { googleReviewLink } from "@/lib/live";
describe("Google review link", () => {
  it("takes only Google's own addresses", () => {
    expect(googleReviewLink("https://g.page/r/CabcXYZ/review")).toBe("https://g.page/r/CabcXYZ/review");
    expect(googleReviewLink("search.google.com/local/writereview?placeid=abc")).toContain("https://search.google.com/local/writereview");
    expect(googleReviewLink("https://maps.app.goo.gl/xyz")).toBeTruthy();
    expect(googleReviewLink("https://evil.com/g.page")).toBeNull();
    expect(googleReviewLink("http://g.page/r/x")).toBeNull();
    expect(googleReviewLink("")).toBeNull();
  });
});
