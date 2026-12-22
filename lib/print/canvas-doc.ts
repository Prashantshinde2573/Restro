// Lays out a slip (bill or KOT) as a picture: lines of text, two-column rows, rules and a QR,
// on a canvas as wide as the paper. Text wraps by width, so long dish names never run off.
import QRCode from "qrcode";
import { english } from "./text-slip";

const FONT = `system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Mangal", sans-serif`;

type Align = "left" | "center" | "right";
type TextOpt = { size?: number; bold?: boolean; align?: Align; invert?: boolean };
type Op =
  | { k: "text"; s: string; o: TextOpt }
  | { k: "row"; l: string; r: string; o: TextOpt }
  | { k: "item"; name: string; qty: string; rate: string; amt: string; o: TextOpt }
  | { k: "rule"; dashed: boolean; thick?: boolean }
  | { k: "gap"; h: number }
  | { k: "qr"; data: string; size: number };

/** A slip, built top to bottom; `render()` draws it on a canvas `width` dots wide. */
export class Slip {
  private ops: Op[] = [];
  constructor(readonly width: number) {}
  /** text size scales with paper: the same slip reads well on 58 mm and 80 mm */
  private px = (pt: number) => Math.round(pt * (this.width / 384));
  text(s: string, o: TextOpt = {}) {
    s = english(s);
    if (s.trim()) this.ops.push({ k: "text", s, o });
    return this;
  }
  row(l: string, r: string, o: TextOpt = {}) {
    this.ops.push({ k: "row", l: english(l), r: english(r), o });
    return this;
  }
  item(name: string, qty: string, rate: string, amt: string, o: TextOpt = {}) {
    this.ops.push({ k: "item", name: english(name), qty: english(qty), rate: english(rate), amt: english(amt), o });
    return this;
  }
  rule(dashed = true, thick = false) {
    this.ops.push({ k: "rule", dashed, thick });
    return this;
  }
  gap(h = 8) {
    this.ops.push({ k: "gap", h });
    return this;
  }
  qr(data: string, size = 0.55) {
    this.ops.push({ k: "qr", data, size });
    return this;
  }

  render(): HTMLCanvasElement {
    const W = this.width;
    const pad = this.px(4);
    const measure = document.createElement("canvas").getContext("2d")!;
    const font = (o: TextOpt) => `${o.bold ? 700 : 400} ${this.px(o.size ?? 22)}px ${FONT}`;
    const wrap = (s: string, o: TextOpt, max: number) => {
      measure.font = font(o);
      const out: string[] = [];
      for (const para of s.split("\n")) {
        let line = "";
        for (const word of para.split(/(\s+)/)) {
          const next = line + word;
          if (measure.measureText(next).width <= max || !line.trim()) line = next;
          else {
            out.push(line.trimEnd());
            line = word.trimStart();
          }
          // one very long word: break it by letters
          while (measure.measureText(line).width > max && line.length > 1) {
            let cut = line.length - 1;
            while (cut > 1 && measure.measureText(line.slice(0, cut)).width > max) cut--;
            out.push(line.slice(0, cut));
            line = line.slice(cut);
          }
        }
        out.push(line.trimEnd());
      }
      return out;
    };
    const lh = (o: TextOpt) => Math.round(this.px(o.size ?? 22) * 1.32);

    // 1. measure: what goes where
    type Draw = (g: CanvasRenderingContext2D, y: number) => void;
    const draws: { h: number; draw: Draw }[] = [];
    for (const op of this.ops) {
      if (op.k === "gap") draws.push({ h: this.px(op.h), draw: () => {} });
      else if (op.k === "rule") {
        const h = this.px(op.thick ? 10 : 8);
        draws.push({
          h,
          draw: (g, y) => {
            g.fillStyle = "#000";
            const t = op.thick ? 3 : 2;
            if (!op.dashed) return g.fillRect(pad, y + h / 2 - t / 2, W - 2 * pad, t);
            for (let x = pad; x < W - pad; x += 10) g.fillRect(x, y + h / 2 - 1, 6, 2);
          },
        });
      } else if (op.k === "text") {
        const lines = wrap(op.s, op.o, W - 2 * pad - (op.o.invert ? this.px(16) : 0));
        const h = lines.length * lh(op.o) + (op.o.invert ? this.px(8) : 0);
        draws.push({
          h,
          draw: (g, y) => {
            g.font = font(op.o);
            if (op.o.invert) {
              g.fillStyle = "#000";
              g.fillRect(pad, y, W - 2 * pad, h);
              g.fillStyle = "#fff";
              y += this.px(4);
            } else g.fillStyle = "#000";
            g.textBaseline = "top";
            for (const [i, l] of lines.entries()) {
              const a = op.o.align ?? "left";
              g.textAlign = a;
              const x = a === "left" ? pad : a === "right" ? W - pad : W / 2;
              g.fillText(l, x, y + i * lh(op.o) + this.px(2));
            }
          },
        });
      } else if (op.k === "row") {
        measure.font = font(op.o);
        const rw = measure.measureText(op.r).width;
        const lines = wrap(op.l, op.o, Math.max(40, W - 2 * pad - rw - this.px(10)));
        const h = lines.length * lh(op.o);
        draws.push({
          h,
          draw: (g, y) => {
            g.font = font(op.o);
            g.fillStyle = "#000";
            g.textBaseline = "top";
            g.textAlign = "left";
            lines.forEach((l, i) => g.fillText(l, pad, y + i * lh(op.o) + this.px(2)));
            g.textAlign = "right";
            g.fillText(op.r, W - pad, y + this.px(2));
          },
        });
      } else if (op.k === "item") {
        // name (wraps) | qty | rate | amount
        measure.font = font(op.o);
        const amtW = Math.max(measure.measureText(op.amt).width, measure.measureText("0000.00").width);
        const rateW = Math.max(measure.measureText(op.rate).width, measure.measureText("000.00").width);
        const qtyW = Math.max(measure.measureText(op.qty).width, measure.measureText("00").width);
        const gapW = this.px(8);
        const nameW = W - 2 * pad - amtW - rateW - qtyW - 3 * gapW;
        const lines = wrap(op.name, op.o, Math.max(40, nameW));
        const h = lines.length * lh(op.o);
        draws.push({
          h,
          draw: (g, y) => {
            g.font = font(op.o);
            g.fillStyle = "#000";
            g.textBaseline = "top";
            g.textAlign = "left";
            lines.forEach((l, i) => g.fillText(l, pad, y + i * lh(op.o) + this.px(2)));
            g.textAlign = "center";
            g.fillText(op.qty, pad + nameW + gapW + qtyW / 2, y + this.px(2));
            g.textAlign = "right";
            g.fillText(op.rate, pad + nameW + 2 * gapW + qtyW + rateW, y + this.px(2));
            g.fillText(op.amt, W - pad, y + this.px(2));
          },
        });
      } else if (op.k === "qr") {
        const qr = QRCode.create(op.data, { errorCorrectionLevel: "M" });
        const n = qr.modules.size;
        const cell = Math.max(2, Math.floor((W * op.size) / (n + 4)));
        const side = cell * (n + 4);
        draws.push({
          h: side,
          draw: (g, y) => {
            const x0 = Math.round((W - side) / 2) + 2 * cell;
            g.fillStyle = "#000";
            for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.modules.get(r, c)) g.fillRect(x0 + c * cell, y + 2 * cell + r * cell, cell, cell);
          },
        });
      }
    }

    // 2. draw
    const H = draws.reduce((s, d) => s + d.h, 0) + 2 * pad;
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = Math.max(1, H);
    const g = cv.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, W, cv.height);
    let y = pad;
    for (const d of draws) {
      d.draw(g, y);
      y += d.h;
    }
    return cv;
  }
}
