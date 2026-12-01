// ESC/POS: the language almost every receipt and kitchen printer speaks (58 mm and 80 mm,
// Bluetooth, USB or serial). We send each slip as one picture, so Marathi, Hindi, ₹ and the
// pay QR print the same on every printer, whatever fonts it has inside.

/** Printable width in dots (203 dpi heads): 58 mm paper → 384, 80 mm paper → 576. */
export const DOTS = { 58: 384, 80: 576 } as const;
export type PaperWidth = keyof typeof DOTS;

/** Black-and-white rows of a picture, 8 dots to a byte (1 = black). */
export function toMono(img: ImageData) {
  const { width, height, data } = img;
  const bytesPerRow = Math.ceil(width / 8);
  const out = new Uint8Array(bytesPerRow * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      // transparent counts as white; dark enough counts as black
      const a = data[i + 3] / 255;
      const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) * a + 255 * (1 - a);
      if (lum < 150) out[y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return { bytesPerRow, height, bits: out };
}

const cat = (parts: Uint8Array[]) => {
  const n = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

/**
 * One slip: reset, centre, the picture in bands (GS v 0; older printers take at most ~255 rows
 * at a time), feed and cut. Printers without a cutter ignore the cut.
 */
export function slipBytes(img: ImageData, opts: { cut?: boolean; feed?: number } = {}) {
  const { bytesPerRow, height, bits } = toMono(img);
  const parts: Uint8Array[] = [Uint8Array.of(0x1b, 0x40), Uint8Array.of(0x1b, 0x61, 0x01)];
  const BAND = 200;
  for (let y = 0; y < height; y += BAND) {
    const h = Math.min(BAND, height - y);
    parts.push(Uint8Array.of(0x1d, 0x76, 0x30, 0x00, bytesPerRow & 0xff, bytesPerRow >> 8, h & 0xff, h >> 8));
    parts.push(bits.subarray(y * bytesPerRow, (y + h) * bytesPerRow));
  }
  parts.push(Uint8Array.of(0x1b, 0x61, 0x00, 0x1b, 0x64, opts.feed ?? 4));
  if (opts.cut !== false) parts.push(Uint8Array.of(0x1d, 0x56, 0x42, 0x00));
  return cat(parts);
}
