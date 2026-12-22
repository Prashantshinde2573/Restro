// Plain-text ESC/POS slips: the printer's own English font, so it prints the same on every
// receipt/kitchen printer (no pictures). Marathi/Hindi words are written in English letters
// ("पनीर टिक्का" → "Paneer Tikka"), ₹ becomes "Rs." — printers have no such letters.
import { toLatin } from "@/lib/voice-parse";

/** Characters per line in the printer's normal font: 58 mm → 32, 80 mm → 48. */
export const COLS = { 58: 32, 80: 48 } as const;
export type Paper = keyof typeof COLS;

type Align = "left" | "center" | "right";
export type TextOpt = { size?: number; bold?: boolean; align?: Align; invert?: boolean };

/** English letters only: what any printer can print. */
export function english(s: string | undefined | null): string {
  if (!s) return "";
  let t = s
    .replace(/₹\s?/g, "Rs.")
    .replace(/[×✕]/g, "x")
    .replace(/[→⇒]/g, "->")
    .replace(/[·•]/g, "-")
    .replace(/[–—]/g, "-")
    .replace(/[‘’′]/g, "'")
    .replace(/[“”″]/g, '"')
    .replace(/…/g, "...");
  if (/[ऀ-ॿ]/.test(t)) {
    // Devanagari words → English letters, the first letter of each word capitalised
    t = t.replace(/[ऀ-ॿ]+/g, (w) => {
      const l = toLatin(w).replace(/aa/g, "a"); // "मसाला" → "masala", not "masaalaa"
      return l.charAt(0).toUpperCase() + l.slice(1);
    });
  }
  // accents off (é → e), anything else non-English dropped
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\x20-\x7E\n]/g, "");
}

/** Builds the bytes of one slip, line by line. */
export class TextSlip {
  private out: number[] = [];
  private readonly cols: number;
  constructor(readonly paper: Paper) {
    this.cols = COLS[paper];
    this.out.push(0x1b, 0x40, 0x1b, 0x74, 0x00); // reset, standard character table
  }
  private raw(...b: number[]) {
    this.out.push(...b);
  }
  private str(s: string) {
    for (let i = 0; i < s.length; i++) this.out.push(s.charCodeAt(i) & 0x7f);
  }
  /** big text: double height (≥24) or double height and width (≥28) */
  private mode(o: TextOpt) {
    const sz = o.size ?? 20;
    const big = sz >= 28 ? 0x30 : sz >= 24 ? 0x10 : 0x00;
    this.raw(0x1b, 0x21, big | (o.bold ? 0x08 : 0), 0x1b, 0x45, o.bold ? 1 : 0, 0x1d, 0x42, o.invert ? 1 : 0);
    return big & 0x20 ? Math.floor(this.cols / 2) : this.cols;
  }
  private reset() {
    this.raw(0x1b, 0x21, 0, 0x1b, 0x45, 0, 0x1d, 0x42, 0, 0x1b, 0x61, 0);
  }
  private align(a: Align = "left") {
    this.raw(0x1b, 0x61, a === "center" ? 1 : a === "right" ? 2 : 0);
  }
  private wrap(s: string, width: number) {
    const lines: string[] = [];
    for (const para of s.split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        let w = word;
        while (w.length > width) {
          if (line) lines.push(line), (line = "");
          lines.push(w.slice(0, width));
          w = w.slice(width);
        }
        if (!line) line = w;
        else if (line.length + 1 + w.length <= width) line += " " + w;
        else lines.push(line), (line = w);
      }
      lines.push(line);
    }
    return lines;
  }

  text(s: string, o: TextOpt = {}) {
    const t = english(s);
    if (!t.trim()) return this;
    this.align(o.align);
    const width = this.mode(o);
    for (const l of this.wrap(t, width)) {
      this.str(o.invert ? ` ${l} ` : l);
      this.raw(0x0a);
    }
    this.reset();
    return this;
  }
  row(l: string, r: string, o: TextOpt = {}) {
    const L = english(l);
    const R = english(r);
    this.align("left");
    const width = this.mode(o);
    const lines = this.wrap(L, Math.max(8, width - R.length - 1));
    lines.forEach((x, i) => {
      this.str(i === 0 ? x + " ".repeat(Math.max(1, width - x.length - R.length)) + R : x);
      this.raw(0x0a);
    });
    this.reset();
    return this;
  }
  item(name: string, qty: string, rate: string, amt: string, o: TextOpt = {}) {
    // 58 mm (32): name 13 | qty 3 | rate 7 | amount 9 · 80 mm (48): name 24 | qty 4 | rate 9 | amount 11
    const width = this.mode({ ...o, size: Math.min(o.size ?? 20, 22) });
    const wide = this.cols >= 48;
    const qw = wide ? 4 : 3, rw = wide ? 9 : 7, aw = wide ? 11 : 9;
    const nw = width - qw - rw - aw;
    const lines = this.wrap(english(name), nw);
    lines.forEach((x, i) => {
      this.str(i === 0 ? x.padEnd(nw) + english(qty).padStart(qw) + english(rate).padStart(rw) + english(amt).padStart(aw) : x);
      this.raw(0x0a);
    });
    this.reset();
    return this;
  }
  rule(dashed = true, thick = false) {
    this.str((thick ? "=" : dashed ? "-" : "-").repeat(this.cols));
    this.raw(0x0a);
    return this;
  }
  gap(h = 8) {
    if (h >= 6) this.raw(0x0a);
    return this;
  }
  /** The printer draws the QR itself (GS ( k). Printers that can't, skip it. */
  qr(data: string, size = 0.55) {
    const bytes = Array.from(new TextEncoder().encode(data));
    const n = bytes.length + 3;
    const dot = Math.max(3, Math.min(8, Math.round((this.cols >= 48 ? 9 : 6) * (size / 0.55))));
    this.align("center");
    this.raw(0x1d, 0x28, 0x6b, 4, 0, 0x31, 0x41, 0x32, 0x00); // model 2
    this.raw(0x1d, 0x28, 0x6b, 3, 0, 0x31, 0x43, dot); // dot size
    this.raw(0x1d, 0x28, 0x6b, 3, 0, 0x31, 0x45, 0x31); // error correction M
    this.raw(0x1d, 0x28, 0x6b, n & 0xff, n >> 8, 0x31, 0x50, 0x30, ...bytes); // store
    this.raw(0x1d, 0x28, 0x6b, 3, 0, 0x31, 0x51, 0x30); // print (moves the paper on by itself: no blank line after)
    this.reset();
    return this;
  }
  bytes(opts: { cut?: boolean } = {}) {
    const end = [0x1b, 0x64, 2]; // just past the tear bar: no blank paper at the end
    if (opts.cut !== false) end.push(0x1d, 0x56, 0x42, 0x00);
    return Uint8Array.from([...this.out, ...end]);
  }
}
