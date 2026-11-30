import { readFile } from "node:fs/promises";
import { join } from "node:path";

// The picture shown when a Restropi link is shared (WhatsApp, LinkedIn, X, Google): a designed
// image (public/brand/og.jpg, 1200×630, under 100 KB so WhatsApp always shows it). To change it,
// replace that file.
export const alt = "Restropi: your whole restaurant on one phone. Billing, KOT, QR orders and UPI.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";

export default async function Image() {
  const jpg = await readFile(join(process.cwd(), "public/brand/og.jpg"));
  return new Response(new Uint8Array(jpg), {
    headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=3600, s-maxage=86400" },
  });
}
