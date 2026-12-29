// Festival posters: the parts both the server and the phone use: the festival list, the dates
// (India time), who gets posters, and how designs are shared out between restaurants of a city.

import type { PlanId } from "./access";

/** Festivals to pick from in the super admin, with this season's dates (lunar dates move every
 *  year: the super admin can correct a date, and this list needs a yearly update). */
export const FESTIVALS: { key: string; name: string; date: string; greeting: string }[] = [
  { key: "christmas", name: "Christmas", date: "2026-12-25", greeting: "Merry Christmas" },
  { key: "new-year", name: "New Year", date: "2027-01-01", greeting: "Happy New Year" },
  { key: "makar-sankranti", name: "Makar Sankranti", date: "2027-01-15", greeting: "Happy Makar Sankranti" },
  { key: "republic-day", name: "Republic Day", date: "2027-01-26", greeting: "Happy Republic Day" },
  { key: "shivjayanti", name: "Shivjayanti", date: "2027-02-19", greeting: "Shivjayanti chya shubhechha" },
  { key: "eid-ul-fitr", name: "Eid ul-Fitr", date: "2027-03-10", greeting: "Eid Mubarak" },
  { key: "holi", name: "Holi", date: "2027-03-22", greeting: "Happy Holi" },
  { key: "gudi-padwa", name: "Gudi Padwa", date: "2027-04-07", greeting: "Gudi Padwa chya shubhechha" },
  { key: "ram-navami", name: "Ram Navami", date: "2027-04-15", greeting: "Happy Ram Navami" },
  { key: "maharashtra-day", name: "Maharashtra Day", date: "2027-05-01", greeting: "Maharashtra Dinachya shubhechha" },
  { key: "bakri-eid", name: "Bakri Eid", date: "2027-05-17", greeting: "Eid Mubarak" },
  { key: "independence-day", name: "Independence Day", date: "2027-08-15", greeting: "Happy Independence Day" },
  { key: "raksha-bandhan", name: "Raksha Bandhan", date: "2027-08-17", greeting: "Happy Raksha Bandhan" },
  { key: "ganeshotsav", name: "Ganeshotsav", date: "2027-09-04", greeting: "Ganpati Bappa Morya" },
  { key: "navratri", name: "Navratri", date: "2027-09-30", greeting: "Happy Navratri" },
  { key: "dussehra", name: "Dussehra", date: "2027-10-09", greeting: "Happy Dussehra" },
  { key: "diwali", name: "Diwali · Laxmi Pujan", date: "2027-10-29", greeting: "Happy Diwali" },
  { key: "diwali-padwa", name: "Diwali Padwa", date: "2027-10-30", greeting: "Diwali Padwa chya shubhechha" },
  { key: "bhaubeej", name: "Bhaubeej", date: "2027-10-31", greeting: "Happy Bhaubeej" },
];

/** Images are deleted this many days after the last day. */
export const CLEAR_AFTER_DAYS = 8;
/** A festival shows from this many days before its date. */
export const SHOW_BEFORE_DAYS = 5;
/** Owners are reminded this many days before the images go. */
export const REMIND_BEFORE_CLEAR_DAYS = 2;
export const OFFER_MAX = 60;

/** Today in India as YYYY-MM-DD. */
export const todayIN = (now = Date.now()) => new Date(now + 5.5 * 3600_000).toISOString().slice(0, 10);
/** YYYY-MM-DD plus n days. */
export function addDays(d: string, n: number): string {
  const t = Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) + n * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}
export const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
/** The day the images are deleted. */
export const clearsOn = (lastDay: string) => addDays(lastDay, CLEAR_AFTER_DAYS);

export type PosterPhase = "soon" | "live" | "ending" | "expired";
/** Where an occasion stands today: not yet shown, shown, past its last day (images still there), images gone. */
export function phaseOf(o: { show_from: string; last_day: string; cleared_at?: string | null }, today = todayIN()): PosterPhase {
  if (o.cleared_at || today >= clearsOn(o.last_day)) return "expired";
  if (today < o.show_from) return "soon";
  if (today > o.last_day) return "ending";
  return "live";
}

/* ---------------- who gets posters ---------------- */
export type AccessMode = "auto" | "on" | "off";
const POSTER_PLANS: PlanId[] = ["growth", "pro", "chain"];
/** Growth and up get posters by plan; the super admin can switch any restaurant on (Starter too) or off. */
export function postersOn(plan: string, mode: AccessMode | undefined): boolean {
  if (mode === "off") return false;
  if (mode === "on") return true;
  return POSTER_PLANS.includes(plan as PlanId);
}
/**
 * Does this restaurant get this occasion's poster? The plan must be running. A restaurant the super
 * admin picked by hand for the occasion gets it on any plan (unless posters are switched off for it);
 * everyone else goes by plan or the on/off switch.
 */
export function getsOccasion(
  o: { audience: string; city: string; rids: string[] },
  r: { id: string; city: string | null; plan: string; status: string; renews_at: string; grace_until?: string | null },
  mode: AccessMode | undefined,
  now = Date.now(),
): boolean {
  if (!planRunning(r, now) || !inAudience(o, r)) return false;
  if (o.audience === "pick") return mode !== "off";
  return postersOn(r.plan, mode);
}

/** Only Growth and up can put an offer on a poster, even when the super admin switched Starter on. */
export const canOffer = (plan: string) => POSTER_PLANS.includes(plan as PlanId);

/** The restaurant's plan is running (active, and paid / on trial / in grace). */
export function planRunning(r: { status: string; renews_at: string; grace_until?: string | null }, now = Date.now()): boolean {
  if (r.status !== "active") return false;
  if (new Date(r.renews_at).getTime() > now) return true;
  return !!r.grace_until && new Date(r.grace_until).getTime() > now;
}

export const normCity = (c: string | null | undefined) => (c ?? "").trim().toLowerCase().replace(/\s+/g, " ");

/** Is this restaurant in the occasion's audience? */
export function inAudience(o: { audience: string; city: string; rids: string[] }, r: { id: string; city: string | null }): boolean {
  if (o.audience === "city") return !!normCity(o.city) && normCity(o.city) === normCity(r.city);
  if (o.audience === "pick") return o.rids.includes(r.id);
  return true;
}

/* ---------------- sharing out the designs ---------------- */
function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/**
 * Which design each restaurant gets. Restaurants of the same city get different designs while
 * there are enough (round-robin); with more restaurants than designs they are spread evenly.
 * An assignment, once made, stays; one whose design was removed gets a new one. A restaurant
 * added later gets the least-used design in its city. Returns only the new or changed rows.
 */
export function assignDesigns(
  designNos: number[],
  restaurants: { rid: string; city: string | null }[],
  existing: { rid: string; designNo: number }[],
): { rid: string; designNo: number }[] {
  const nos = [...new Set(designNos)].sort((a, b) => a - b);
  if (!nos.length) return [];
  const valid = new Set(nos);
  const had = new Map(existing.map((e) => [e.rid, e.designNo]));
  const byCity = new Map<string, string[]>();
  const cityOf = new Map<string, string>();
  for (const r of restaurants) {
    const c = normCity(r.city);
    cityOf.set(r.rid, c);
    if (!byCity.has(c)) byCity.set(c, []);
    byCity.get(c)!.push(r.rid);
  }
  const out: { rid: string; designNo: number }[] = [];
  for (const [city, rids] of byCity) {
    const count = new Map(nos.map((n) => [n, 0]));
    const todo: string[] = [];
    for (const rid of rids) {
      const d = had.get(rid);
      if (d !== undefined && valid.has(d)) count.set(d, count.get(d)! + 1);
      else todo.push(rid);
    }
    // each city starts at a different design, so a design isn't used everywhere first
    const start = hash(city) % nos.length;
    const order = nos.map((_, i) => nos[(start + i) % nos.length]);
    for (const rid of todo.sort()) {
      let best = order[0];
      for (const n of order) if (count.get(n)! < count.get(best)!) best = n;
      count.set(best, count.get(best)! + 1);
      out.push({ rid, designNo: best });
    }
  }
  return out;
}

/* ---------------- the offer on a poster ---------------- */
export interface PosterOffer {
  text: string;
  couponId?: string;
}
/** Clean an offer from the phone: one line, at most 60 characters. Null when empty. */
export function cleanOffer(v: unknown): PosterOffer | null {
  if (!v || typeof v !== "object") return null;
  const o = v as { text?: unknown; couponId?: unknown };
  const text = String(o.text ?? "").replace(/\s+/g, " ").trim().slice(0, OFFER_MAX);
  if (!text) return null;
  const couponId = typeof o.couponId === "string" && o.couponId.length <= 80 ? o.couponId : undefined;
  return couponId ? { text, couponId } : { text };
}

/* ---------------- what the owner's phone gets ---------------- */
export interface PosterDetails {
  name: string;
  phone: string;
  address: string;
  logo: string | null;
}
export interface OwnerPoster {
  occasionId: string;
  kind: "festival" | "custom";
  title: string;
  greeting: string;
  eventDate: string;
  lastDay: string;
  clearsOn: string;
  phase: PosterPhase;
  designNo: number;
  post: string | null; // image links (null once deleted)
  status: string | null;
  offer: PosterOffer | null;
  downloadedAt: string | null;
}
export interface OwnerPosters {
  on: boolean;
  canOffer: boolean;
  details: PosterDetails;
  current: OwnerPoster[];
  past: OwnerPoster[];
}
