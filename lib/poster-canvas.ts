// Puts a restaurant's details on a festival design, on the phone (nothing is stored on the
// server). The design keeps its bottom ~30% plain: the offer ribbon goes in the upper 10% of
// that, the details strip (logo, name, phone, address) in the bottom 20%.
import type { PosterDetails, PosterOffer } from "./posters";

const FONT = '"Instrument Sans Variable", "Instrument Sans Fallback", "Noto Sans Devanagari", system-ui, sans-serif';
const INK = "#16201B";
const MUTED = "#4B5751";
const SAFFRON = "#E8590C";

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

export interface ComposeInput {
  design: string; // image link
  details: PosterDetails;
  offer?: PosterOffer | null;
  greeting?: string;
}

/** Draw the poster and give back the canvas (1080 wide; the design's own height). */
export async function drawPoster({ design, details, offer, greeting }: ComposeInput): Promise<HTMLCanvasElement> {
  try {
    await Promise.all([document.fonts.load(`700 40px ${FONT}`), document.fonts.load(`500 30px ${FONT}`)]);
  } catch {}
  const img = await loadImage(design);
  const W = 1080;
  const H = Math.round((W * img.naturalHeight) / Math.max(1, img.naturalWidth));
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d")!;
  c.drawImage(img, 0, 0, W, H);

  const unit = Math.min(W, H); // sizes follow the short side, so post and status look alike
  const pad = Math.round(unit * 0.035);

  // details strip: bottom 20%
  const stripH = Math.round(Math.min(H * 0.2, unit * 0.24));
  const sx = pad, sy = H - stripH - pad + Math.round(pad * 0.4), sw = W - pad * 2, sh = stripH - Math.round(pad * 0.4);
  c.save();
  c.globalAlpha = 0.94;
  c.fillStyle = "#FFFFFF";
  roundRect(c, sx, sy, sw, sh, Math.round(sh * 0.18));
  c.fill();
  c.restore();

  const inner = Math.round(sh * 0.14);
  let tx = sx + inner;
  // logo in a white round badge (works for any logo); no logo: the name only
  if (details.logo) {
    try {
      const logo = await loadImage(details.logo);
      const d = sh - inner * 2;
      const cx = sx + inner + d / 2, cy = sy + sh / 2;
      c.save();
      c.beginPath();
      c.arc(cx, cy, d / 2, 0, Math.PI * 2);
      c.fillStyle = "#FFFFFF";
      c.fill();
      c.lineWidth = Math.max(2, d * 0.025);
      c.strokeStyle = "rgba(22,32,27,0.12)";
      c.stroke();
      c.clip();
      const k = Math.min((d * 0.78) / logo.naturalWidth, (d * 0.78) / logo.naturalHeight);
      const lw = logo.naturalWidth * k, lh = logo.naturalHeight * k;
      c.drawImage(logo, cx - lw / 2, cy - lh / 2, lw, lh);
      c.restore();
      tx = sx + inner * 2 + d;
    } catch {
      /* logo didn't load: name only */
    }
  }
  const tw = sx + sw - inner - tx;
  const lines: { text: string; weight: number; max: number; color: string }[] = [];
  if (details.name) lines.push({ text: details.name, weight: 700, max: Math.round(sh * 0.3), color: INK });
  if (details.phone) lines.push({ text: details.phone, weight: 600, max: Math.round(sh * 0.19), color: INK });
  if (details.address) lines.push({ text: details.address, weight: 500, max: Math.round(sh * 0.16), color: MUTED });
  const sizes = lines.map((l) => {
    const s = fit(c, l.text, l.weight, l.max, Math.round(l.max * 0.5), tw);
    return s;
  });
  const gap = Math.round(sh * 0.05);
  const total = sizes.reduce((a, s) => a + s * 1.15, 0) + gap * Math.max(0, lines.length - 1);
  let y = sy + (sh - total) / 2;
  c.textBaseline = "top";
  c.textAlign = "left";
  lines.forEach((l, i) => {
    c.font = `${l.weight} ${sizes[i]}px ${FONT}`;
    c.fillStyle = l.color;
    c.fillText(clip(c, l.text, tw), tx, y + sizes[i] * 0.05);
    y += sizes[i] * 1.15 + gap;
  });

  // ribbon just above the strip: the offer, else the greeting line
  const ribbon = offer?.text || greeting || "";
  if (ribbon) {
    const rh = Math.round(Math.min(H * 0.08, unit * 0.085));
    const ry = sy - rh - Math.round(pad * 0.5);
    const isOffer = !!offer?.text;
    const size = fit(c, ribbon, 700, Math.round(rh * 0.5), Math.round(rh * 0.3), sw - rh);
    const rw = Math.min(sw, c.measureText(ribbon).width + rh * 1.1);
    const rx = (W - rw) / 2;
    c.save();
    c.fillStyle = isOffer ? SAFFRON : "rgba(22,32,27,0.82)";
    roundRect(c, rx, ry, rw, rh, rh / 2);
    c.fill();
    c.fillStyle = "#FFFFFF";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `700 ${size}px ${FONT}`;
    c.fillText(clip(c, ribbon, rw - rh * 0.6), W / 2, ry + rh / 2 + size * 0.04);
    c.restore();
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
