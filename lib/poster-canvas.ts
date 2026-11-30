// Puts a restaurant's details on a festival design, on the phone (nothing is stored on the
// server). The design keeps its bottom ~30% plain. Over it goes a curved band in the design's own
// colours (deep for dark designs, cream for light ones) with the logo, name, address and phone,
// like a printed poster's footer. The offer sits on a red sale ribbon with a "%" sticker above the
// curve, right on the design (the greeting, when there is no offer, on a small pill).
import type { PosterDetails, PosterOffer } from "./posters";

const FONT = '"Instrument Sans Variable", "Instrument Sans Fallback", "Noto Sans Devanagari", system-ui, sans-serif';

// lucide icons (24×24), drawn as lines
const PHONE = "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z";
const PIN = "M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z M15 10a3 3 0 1 1-6 0a3 3 0 1 1 6 0";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => res(img);
    img.onerror = () => rej(new Error("Couldn't load the image"));
    img.src = src;
  });
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** The biggest font size (≤ max) at which `text` fits in `width`. */
function fit(c: CanvasRenderingContext2D, text: string, weight: number, max: number, min: number, width: number) {
  let s = max;
  for (; s > min; s -= 1) {
    c.font = `${weight} ${s}px ${FONT}`;
    if (c.measureText(text).width <= width) break;
  }
  c.font = `${weight} ${s}px ${FONT}`;
  return s;
}
/** Cut text with … so it fits. */
function clip(c: CanvasRenderingContext2D, text: string, width: number) {
  if (c.measureText(text).width <= width) return text;
  let t = text;
  while (t.length > 1 && c.measureText(t + "…").width > width) t = t.slice(0, -1);
  return t.trimEnd() + "…";
}

function icon(c: CanvasRenderingContext2D, path: string, x: number, y: number, size: number, color: string) {
  c.save();
  c.translate(x, y);
  c.scale(size / 24, size / 24);
  c.strokeStyle = color;
  c.lineWidth = 2.2;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.stroke(new Path2D(path));
  c.restore();
}

type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as RGB;
const css = (c: RGB, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const lum = (c: RGB) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;

/** The design's own colours: its average near the bottom and its strongest colour (the band is
 *  made from both, so it belongs to the design). */
function designColours(img: HTMLImageElement): { avg: RGB; accent: RGB } {
  try {
    const n = 32;
    const s = document.createElement("canvas");
    s.width = n;
    s.height = n;
    const x = s.getContext("2d", { willReadFrequently: true })!;
    x.drawImage(img, 0, 0, n, n);
    const d = x.getImageData(0, 0, n, n).data;
    let r = 0, g = 0, b = 0, cnt = 0, best: RGB = [120, 80, 40], score = -1;
    for (let i = 0; i < d.length; i += 4) {
      const px: RGB = [d[i], d[i + 1], d[i + 2]];
      const max = Math.max(...px), min = Math.min(...px);
      const sat = max ? (max - min) / max : 0;
      const sc = sat * (max / 255) * (max > 40 && max < 250 ? 1 : 0.3);
      if (sc > score) { score = sc; best = px; }
      if (i / 4 >= n * n * 0.62) { r += px[0]; g += px[1]; b += px[2]; cnt++; }
    }
    return { avg: [r / cnt, g / cnt, b / cnt].map(Math.round) as RGB, accent: best };
  } catch {
    return { avg: [60, 40, 30], accent: [150, 100, 40] };
  }
}

/** A logo with see-through corners is a cut-out (shown whole on white); otherwise a photo (cropped round). */
function isCutout(logo: HTMLImageElement): boolean {
  try {
    const s = document.createElement("canvas");
    s.width = 16;
    s.height = 16;
    const x = s.getContext("2d", { willReadFrequently: true })!;
    x.drawImage(logo, 0, 0, 16, 16);
    const d = x.getImageData(0, 0, 16, 16).data;
    const a = (px: number, py: number) => d[(py * 16 + px) * 4 + 3];
    return a(0, 0) < 200 || a(15, 0) < 200 || a(0, 15) < 200 || a(15, 15) < 200;
  } catch {
    return true;
  }
}

/** The offer: a red sale ribbon with notched ends, slightly tilted, with a gold "%" sticker on
 *  its left and a stitched line inside, so it reads as a discount at a glance. */
function drawOffer(c: CanvasRenderingContext2D, text: string, W: number, bottom: number, px: number, u: number) {
  const rh = 88 * u;
  const r = rh * 0.78; // sticker radius
  const notch = rh * 0.32;
  const maxText = W - 2 * px - r * 1.6 - notch * 2 - 40 * u;
  const size = fit(c, text, 800, Math.round(38 * u), Math.round(22 * u), maxText);
  const tw = Math.min(maxText, c.measureText(text).width);
  const w = tw + r * 1.15 + notch * 2 + 46 * u;
  const x = (W - w) / 2 + r * 0.35;
  const y = bottom - rh - 30 * u;
  c.save();
  c.translate(W / 2, y + rh / 2);
  c.rotate((-2.5 * Math.PI) / 180);
  c.translate(-W / 2, -(y + rh / 2));
  // ribbon
  const ribbon = () => {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + w, y);
    c.lineTo(x + w - notch, y + rh / 2);
    c.lineTo(x + w, y + rh);
    c.lineTo(x, y + rh);
    c.lineTo(x + notch, y + rh / 2);
    c.closePath();
  };
  c.save();
  c.shadowColor = "rgba(0,0,0,0.35)";
  c.shadowBlur = 18 * u;
  c.shadowOffsetY = 6 * u;
  ribbon();
  const g = c.createLinearGradient(0, y, 0, y + rh);
  g.addColorStop(0, "#F0443A");
  g.addColorStop(1, "#B3141F");
  c.fillStyle = g;
  c.fill();
  c.restore();
  // stitched line, like a coupon
  c.save();
  c.beginPath();
  c.moveTo(x + notch + 14 * u, y + 10 * u);
  c.lineTo(x + w - notch - 14 * u, y + 10 * u);
  c.moveTo(x + notch + 14 * u, y + rh - 10 * u);
  c.lineTo(x + w - notch - 14 * u, y + rh - 10 * u);
  c.setLineDash([10 * u, 8 * u]);
  c.strokeStyle = "rgba(255,255,255,0.55)";
  c.lineWidth = 2.5 * u;
  c.stroke();
  c.restore();
  // text
  c.fillStyle = "#FFFFFF";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = `800 ${size}px ${FONT}`;
  const textX = x + r * 1.15 + (w - r * 1.15 - notch) / 2;
  c.fillText(clip(c, text, maxText), textX, y + rh / 2 + size * 0.05);
  // "%" sticker: a gold burst over the left end
  const sx = x + r * 0.35, sy = y + rh / 2;
  c.save();
  c.shadowColor = "rgba(0,0,0,0.35)";
  c.shadowBlur = 14 * u;
  c.shadowOffsetY = 4 * u;
  c.beginPath();
  const spikes = 18;
  for (let i = 0; i < spikes * 2; i++) {
    const rr = i % 2 ? r * 0.86 : r;
    const a = (i * Math.PI) / spikes - Math.PI / 2;
    const px2 = sx + Math.cos(a) * rr, py2 = sy + Math.sin(a) * rr;
    if (i) c.lineTo(px2, py2);
    else c.moveTo(px2, py2);
  }
  c.closePath();
  const gg = c.createRadialGradient(sx - r * 0.3, sy - r * 0.3, r * 0.1, sx, sy, r);
  gg.addColorStop(0, "#FFE9A8");
  gg.addColorStop(1, "#E0A12E");
  c.fillStyle = gg;
  c.fill();
  c.restore();
  c.beginPath();
  c.arc(sx, sy, r * 0.7, 0, Math.PI * 2);
  c.strokeStyle = "rgba(122,62,0,0.45)";
  c.lineWidth = 2 * u;
  c.setLineDash([4 * u, 4 * u]);
  c.stroke();
  c.setLineDash([]);
  c.fillStyle = "#9E1018";
  c.font = `800 ${Math.round(r * 0.95)}px ${FONT}`;
  c.fillText("%", sx, sy + r * 0.04);
  c.restore();
}

export interface ComposeInput {
  design: string; // image link
  details: PosterDetails;
  offer?: PosterOffer | null;
  greeting?: string;
}

/** Draw the poster and give back the canvas (1080 wide; the design's own height). */
export async function drawPoster({ design, details, offer, greeting }: ComposeInput): Promise<HTMLCanvasElement> {
  try {
    await Promise.all([document.fonts.load(`700 40px ${FONT}`), document.fonts.load(`500 30px ${FONT}`), document.fonts.load(`600 30px ${FONT}`)]);
  } catch {}
  const img = await loadImage(design);
  const logo = details.logo ? await loadImage(details.logo).catch(() => null) : null;
  const W = 1080;
  const H = Math.round((W * img.naturalHeight) / Math.max(1, img.naturalWidth));
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d")!;
  c.drawImage(img, 0, 0, W, H);

  const u = Math.min(W, H) / 1080; // sizes follow the short side, so post and status look alike
  // a deep band in the design's own tone (like a printed poster's footer), cream text, gold lines
  const { avg, accent } = designColours(img);
  const tone = mix(avg, accent, 0.55);
  const band: RGB = mix(tone, [10, 7, 5], lum(tone) > 0.5 ? 0.78 : 0.66);
  const bandTop: RGB = mix(band, tone, 0.28);
  const ink: RGB = [255, 246, 228];
  const soft: RGB = [232, 218, 194];
  const gold: RGB = [232, 194, 122];

  // the curved band
  const bh = Math.round(245 * u);
  const top = H - bh;
  const lift = 70 * u;
  const curve = () => {
    c.beginPath();
    c.moveTo(0, top - lift * 0.55);
    c.bezierCurveTo(W * 0.32, top - lift * 1.6, W * 0.6, top + lift * 0.9, W, top - lift * 0.15);
    c.lineTo(W, H);
    c.lineTo(0, H);
    c.closePath();
  };
  c.save();
  curve();
  const g = c.createLinearGradient(0, top - lift, 0, H);
  g.addColorStop(0, css(bandTop));
  g.addColorStop(1, css(band));
  c.fillStyle = g;
  c.fill();
  c.restore();
  // a thin gold line along the curve
  c.save();
  c.beginPath();
  c.moveTo(0, top - lift * 0.55);
  c.bezierCurveTo(W * 0.32, top - lift * 1.6, W * 0.6, top + lift * 0.9, W, top - lift * 0.15);
  c.strokeStyle = css(gold, 0.95);
  c.lineWidth = 3.5 * u;
  c.stroke();
  c.restore();

  // content area inside the band
  const px = 58 * u;
  const cy = top + (H - top) * 0.52;
  let tx = px;
  if (logo) {
    const d = 150 * u;
    const lx = px + d / 2;
    c.save();
    c.beginPath();
    c.arc(lx, cy, d / 2, 0, Math.PI * 2);
    c.fillStyle = "#FFFFFF";
    c.shadowColor = "rgba(0,0,0,0.25)";
    c.shadowBlur = 14 * u;
    c.fill();
    c.restore();
    c.save();
    c.beginPath();
    c.arc(lx, cy, d / 2, 0, Math.PI * 2);
    c.clip();
    if (isCutout(logo)) {
      const k = Math.min((d * 0.74) / logo.naturalWidth, (d * 0.74) / logo.naturalHeight);
      c.drawImage(logo, lx - (logo.naturalWidth * k) / 2, cy - (logo.naturalHeight * k) / 2, logo.naturalWidth * k, logo.naturalHeight * k);
    } else {
      const k = Math.max(d / logo.naturalWidth, d / logo.naturalHeight);
      c.drawImage(logo, lx - (logo.naturalWidth * k) / 2, cy - (logo.naturalHeight * k) / 2, logo.naturalWidth * k, logo.naturalHeight * k);
    }
    c.restore();
    c.beginPath();
    c.arc(lx, cy, d / 2 + 2 * u, 0, Math.PI * 2);
    c.strokeStyle = css(gold);
    c.lineWidth = 4 * u;
    c.stroke();
    tx = px + d + 34 * u;
  }
  const tw = W - px - tx;
  c.textBaseline = "middle";
  c.textAlign = "left";

  // name, then address (pin), then phone in an outlined pill
  const rows: (() => number)[] = [];
  const nameSize = details.name ? fit(c, details.name, 700, Math.round(58 * u), Math.round(30 * u), tw) : 0;
  const addrSize = Math.round(27 * u);
  const phoneSize = Math.round(29 * u);
  const gap = 14 * u;
  const heights = [details.name ? nameSize * 1.1 : 0, details.address ? addrSize * 1.3 : 0, details.phone ? phoneSize * 1.9 : 0].filter(Boolean);
  let y = cy - (heights.reduce((a, b) => a + b, 0) + gap * (heights.length - 1)) / 2;
  if (details.name) rows.push(() => {
    c.font = `700 ${nameSize}px ${FONT}`;
    c.fillStyle = css(ink);
    c.fillText(clip(c, details.name, tw), tx, y + nameSize * 0.55);
    return nameSize * 1.1;
  });
  if (details.address) rows.push(() => {
    const ic = addrSize * 1.05;
    icon(c, PIN, tx, y + (addrSize * 1.3 - ic) / 2, ic, css(gold));
    c.font = `500 ${addrSize}px ${FONT}`;
    c.fillStyle = css(soft);
    c.fillText(clip(c, details.address, tw - ic - 12 * u), tx + ic + 12 * u, y + addrSize * 0.68);
    return addrSize * 1.3;
  });
  if (details.phone) rows.push(() => {
    const h = phoneSize * 1.9;
    const ic = phoneSize * 0.95;
    c.font = `600 ${phoneSize}px ${FONT}`;
    const text = clip(c, details.phone, tw - ic - 60 * u);
    const w = Math.min(tw, c.measureText(text).width + ic + 54 * u);
    roundRect(c, tx, y, w, h, h / 2);
    c.strokeStyle = css(gold);
    c.lineWidth = 2.5 * u;
    c.stroke();
    icon(c, PHONE, tx + 18 * u, y + (h - ic) / 2, ic, css(gold));
    c.fillStyle = css(ink);
    c.fillText(text, tx + 18 * u + ic + 14 * u, y + h / 2 + phoneSize * 0.04);
    return h;
  });
  for (const r of rows) y += r() + gap;

  // above the curve, right on the design: the offer as a sale ribbon with a "%" sticker,
  // else the greeting on a small pill
  const lineY = top - lift * 1.15; // highest point of the curve, roughly
  if (offer?.text) drawOffer(c, offer.text, W, lineY, px, u);
  else if (greeting) {
    const rh = Math.round(70 * u);
    const maxW = W - 2 * px;
    const size = fit(c, greeting, 700, Math.round(34 * u), Math.round(22 * u), maxW - rh);
    const rw = Math.min(maxW, c.measureText(greeting).width + rh * 1.2);
    const ry = lineY - rh - 22 * u;
    c.save();
    c.shadowColor = "rgba(0,0,0,0.25)";
    c.shadowBlur = 14 * u;
    c.shadowOffsetY = 3 * u;
    roundRect(c, (W - rw) / 2, ry, rw, rh, rh / 2);
    c.fillStyle = css(band, 0.9);
    c.fill();
    c.restore();
    c.fillStyle = css(ink);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `700 ${size}px ${FONT}`;
    c.fillText(clip(c, greeting, rw - rh * 0.6), W / 2, ry + rh / 2 + size * 0.04);
  }
  return cv;
}

export async function posterBlob(input: ComposeInput): Promise<Blob> {
  const cv = await drawPoster(input);
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't make the poster"))), "image/jpeg", 0.92));
}

/** Share on WhatsApp (the phone's share sheet) when the phone can; otherwise download. */
export async function sharePoster(blob: Blob, name: string, text?: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], `${name}.jpg`, { type: "image/jpeg" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], ...(text ? { text } : {}) });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
    }
  }
  downloadPoster(blob, name);
  return "downloaded";
}
export function downloadPoster(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.jpg`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Read a picked image (falls back to <img> for formats createImageBitmap can't open). */
async function decode(file: File): Promise<{ src: CanvasImageSource; w: number; h: number }> {
  try {
    const bmp = await createImageBitmap(file);
    return { src: bmp, w: bmp.width, h: bmp.height };
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      return { src: img, w: img.naturalWidth, h: img.naturalHeight };
    } catch {
      throw new Error(`${file.name}: can't open this image. Use JPG or PNG.`);
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}

/** Shrink a picked design for upload: 1080 wide, JPEG, under ~2.5 MB. */
export async function designForUpload(file: File): Promise<{ blob: Blob; w: number; h: number }> {
  const { src, w, h } = await decode(file);
  if (!w || !h) throw new Error(`${file.name}: can't open this image. Use JPG or PNG.`);
  const k = Math.min(1, 1080 / w);
  const cv = document.createElement("canvas");
  cv.width = Math.round(w * k);
  cv.height = Math.round(h * k);
  const c = cv.getContext("2d")!;
  c.fillStyle = "#FFFFFF"; // transparent PNGs get a white background, not black
  c.fillRect(0, 0, cv.width, cv.height);
  c.drawImage(src, 0, 0, cv.width, cv.height);
  let blob: Blob | null = null;
  for (const q of [0.9, 0.82, 0.72, 0.6]) {
    blob = await new Promise<Blob | null>((res) => cv.toBlob(res, "image/jpeg", q));
    if (blob && blob.size <= 2_500_000) break;
  }
  if (!blob) throw new Error(`${file.name}: couldn't read the image`);
  return { blob, w: cv.width, h: cv.height };
}
export async function toB64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}
