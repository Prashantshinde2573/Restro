// Festival posters on the server (service role). The tables are read and written only here:
// signed-in users have no access to them, so every check happens in this file and the routes.
import { admin } from "./supabase-admin";
import { log } from "./env";
import {
  assignDesigns,
  canOffer,
  clearsOn,
  cleanOffer,
  getsOccasion,
  inAudience,
  phaseOf,
  planRunning,
  postersOn,
  todayIN,
  type AccessMode,
  type OwnerPoster,
  type OwnerPosters,
  type PosterDetails,
} from "@/lib/posters";

export const BUCKET = "posters";

export interface OccasionRow {
  id: string;
  kind: "festival" | "custom";
  festival: string | null;
  title: string;
  greeting: string;
  event_date: string;
  show_from: string;
  last_day: string;
  audience: "all" | "city" | "pick";
  city: string;
  rids: string[];
  cleared_at: string | null;
  created_at: string;
}
export interface DesignRow {
  id: string;
  occasion_id: string;
  no: number;
  post_path: string;
  status_path: string | null;
}
export interface AccessRow {
  rid: string;
  mode: AccessMode;
  name: string | null;
  phone: string | null;
  address: string | null;
  logo: string | null;
}
export interface RestRow {
  id: string;
  name: string;
  plan: string;
  status: string;
  renews_at: string;
  grace_until: string | null;
  city: string | null;
  phone: string | null;
  logo: string | null;
  address: string;
}

export const publicUrl = (path: string | null) => (path ? admin().storage.from(BUCKET).getPublicUrl(path).data.publicUrl : null);

function must<T>(r: { data: T | null; error: { message: string } | null }, what: string): T {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return (r.data ?? ([] as unknown)) as T;
}

/** Every restaurant with what a poster needs (address from its first outlet). */
export async function restaurants(only?: string): Promise<RestRow[]> {
  const db = admin();
  let q = db.from("restaurants").select("id, name, plan, status, renews_at, grace_until, city, phone, logo").order("created_at");
  if (only) q = q.eq("id", only);
  const rows = must(await q, "restaurants") as Omit<RestRow, "address">[];
  let oq = db.from("outlets").select("rid, id, data");
  if (only) oq = oq.eq("rid", only);
  const outlets = must(await oq, "outlets") as { rid: string; id: string; data: { address?: string; sort?: number } }[];
  const first = new Map<string, { sort: number; address: string }>();
  for (const o of outlets) {
    const s = o.data?.sort ?? 0;
    const cur = first.get(o.rid);
    if (!cur || s < cur.sort) first.set(o.rid, { sort: s, address: String(o.data?.address ?? "") });
  }
  return rows.map((r) => ({ ...r, address: first.get(r.id)?.address ?? "" }));
}

export async function accessRows(only?: string): Promise<Map<string, AccessRow>> {
  let q = admin().from("poster_access").select("rid, mode, name, phone, address, logo");
  if (only) q = q.eq("rid", only);
  const rows = must(await q, "poster_access") as AccessRow[];
  return new Map(rows.map((a) => [a.rid, a]));
}

/** The details printed on the poster: the super admin's poster-only edits, else the setup. */
export function detailsOf(r: RestRow, a?: AccessRow): PosterDetails {
  return {
    name: (a?.name ?? r.name ?? "").trim(),
    phone: (a?.phone ?? r.phone ?? "").trim(),
    address: (a?.address ?? r.address ?? "").trim(),
    logo: a?.logo ?? r.logo ?? null,
  };
}

/** Gets posters now: plan running, and on by plan or switched on by the super admin. */
export const eligible = (r: RestRow, a?: AccessRow, now = Date.now()) => planRunning(r, now) && postersOn(r.plan, a?.mode);

/** Make sure every restaurant that can see a live occasion has its design (fixed once made). */
export async function syncDeliveries(o: OccasionRow, rests: RestRow[], access: Map<string, AccessRow>, designs: DesignRow[]) {
  const ph = phaseOf(o);
  if (ph !== "live" && ph !== "ending") return 0;
  const nos = designs.filter((d) => d.occasion_id === o.id).map((d) => d.no);
  if (!nos.length) return 0;
  const db = admin();
  const existing = must(await db.from("poster_deliveries").select("rid, design_no").eq("occasion_id", o.id), "deliveries") as { rid: string; design_no: number }[];
  const has = new Set(existing.map((e) => e.rid));
  // restaurants that already have one keep it (even if they are off now); new ones only when they can see it
  const who = rests.filter((r) => has.has(r.id) || getsOccasion(o, r, access.get(r.id)?.mode));
  const add = assignDesigns(nos, who.map((r) => ({ rid: r.id, city: r.city })), existing.map((e) => ({ rid: e.rid, designNo: e.design_no })));
  if (!add.length) return 0;
  const fresh = add.filter((x) => !has.has(x.rid)).map((x) => ({ occasion_id: o.id, rid: x.rid, design_no: x.designNo }));
  if (fresh.length) {
    const { error } = await db.from("poster_deliveries").upsert(fresh, { onConflict: "occasion_id,rid", ignoreDuplicates: true });
    if (error) throw new Error(`deliveries: ${error.message}`);
  }
  // a design that was removed: those restaurants move to another one
  for (const x of add.filter((x) => has.has(x.rid))) {
    await db.from("poster_deliveries").update({ design_no: x.designNo }).eq("occasion_id", o.id).eq("rid", x.rid);
  }
  return add.length;
}

/** What the owner's "Festival posters" screen shows. */
export async function ownerPosters(rid: string): Promise<OwnerPosters> {
  const db = admin();
  const [rest] = await restaurants(rid);
  if (!rest) throw new Error("Restaurant not found");
  const access = await accessRows(rid);
  const a = access.get(rid);
  const on = eligible(rest, a);
  const today = todayIN();

  const occasions = must(await db.from("poster_occasions").select("*").order("event_date"), "occasions") as OccasionRow[];
  const designs = must(await db.from("poster_designs").select("id, occasion_id, no, post_path, status_path"), "designs") as DesignRow[];
  type Mine = { occasion_id: string; design_no: number; offer: unknown; downloaded_at: string | null };
  const read = async () => must(await db.from("poster_deliveries").select("occasion_id, design_no, offer, downloaded_at").eq("rid", rid), "deliveries") as Mine[];
  let mine = await read();
  // a live occasion this restaurant should have but has no design for yet: share out now
  // (with the whole city in view, so neighbours keep getting different designs)
  const missing = occasions.filter((o) => ["live", "ending"].includes(phaseOf(o, today)) && getsOccasion(o, rest, a?.mode) && designs.some((d) => d.occasion_id === o.id) && !mine.some((m) => m.occasion_id === o.id && designs.some((d) => d.occasion_id === o.id && d.no === m.design_no)));
  if (missing.length) {
    const [all, allAccess] = await Promise.all([restaurants(), accessRows()]);
    for (const o of missing) await syncDeliveries(o, all, allAccess, designs).catch((e) => log("posters.sync_failed", { reason: String((e as Error).message).slice(0, 120) }));
    mine = await read();
  }
  const byId = new Map(occasions.map((o) => [o.id, o]));
  const current: OwnerPoster[] = [];
  const past: OwnerPoster[] = [];
  for (const d of mine) {
    const o = byId.get(d.occasion_id);
    if (!o) continue;
    const ph = phaseOf(o, today);
    const des = designs.find((x) => x.occasion_id === o.id && x.no === d.design_no);
    const item: OwnerPoster = {
      occasionId: o.id,
      kind: o.kind,
      title: o.title,
      greeting: o.greeting,
      eventDate: o.event_date,
      lastDay: o.last_day,
      clearsOn: clearsOn(o.last_day),
      phase: ph,
      designNo: d.design_no,
      post: ph === "expired" ? null : publicUrl(des?.post_path ?? null),
      status: ph === "expired" ? null : publicUrl(des?.status_path ?? null),
      offer: canOffer(rest.plan) ? cleanOffer(d.offer) : null,
      downloadedAt: d.downloaded_at,
    };
    if (ph === "expired") past.push(item);
    // a restaurant switched off sees no new posters; the ones it has stay in its history
    else if (item.post && getsOccasion(o, rest, a?.mode)) current.push(item);
  }
  current.sort((x, y) => x.eventDate.localeCompare(y.eventDate));
  past.sort((x, y) => y.eventDate.localeCompare(x.eventDate));
  // a Starter restaurant picked for an occasion sees its posters, so the screen isn't the "upgrade" one
  return { on: on || current.length > 0, canOffer: canOffer(rest.plan), details: detailsOf(rest, a), current, past };
}

/** Every file of an occasion, including uploads that were never saved as a design. */
export async function removeFolder(occasionId: string) {
  const store = admin().storage.from(BUCKET);
  let files = 0;
  for (let i = 0; i < 10; i++) {
    const { data, error } = await store.list(`o/${occasionId}`, { limit: 100 });
    if (error) throw new Error(`list: ${error.message}`);
    const paths = (data ?? []).filter((f) => f.id).map((f) => `o/${occasionId}/${f.name}`);
    if (!paths.length) break;
    const { error: rmErr } = await store.remove(paths);
    if (rmErr) throw new Error(`remove: ${rmErr.message}`);
    files += paths.length;
    if (paths.length < 100) break;
  }
  return files;
}

/** Delete the images of occasions 8 days past their last day. The text record stays. */
export async function clearExpired(today = todayIN()) {
  const db = admin();
  const occasions = must(await db.from("poster_occasions").select("*").is("cleared_at", null), "occasions") as OccasionRow[];
  let cleared = 0, files = 0;
  for (const o of occasions) {
    if (today < clearsOn(o.last_day)) continue;
    try {
      files += await removeFolder(o.id);
    } catch (e) {
      log("posters.clear_failed", { occasion: o.id, reason: String((e as Error).message).slice(0, 120) });
      continue;
    }
    await db.from("poster_designs").delete().eq("occasion_id", o.id);
    await db.from("poster_occasions").update({ cleared_at: new Date().toISOString() }).eq("id", o.id);
    cleared++;
  }
  return { cleared, files };
}

/** The nightly job: give every eligible restaurant its design for live occasions, then clear old images. */
export async function runPosterJob() {
  const db = admin();
  const occasions = must(await db.from("poster_occasions").select("*").is("cleared_at", null), "occasions") as OccasionRow[];
  let assigned = 0;
  const live = occasions.filter((o) => ["live", "ending"].includes(phaseOf(o)));
  if (live.length) {
    const [rests, access] = await Promise.all([restaurants(), accessRows()]);
    const designs = must(await db.from("poster_designs").select("id, occasion_id, no, post_path, status_path"), "designs") as DesignRow[];
    for (const o of live) assigned += await syncDeliveries(o, rests, access, designs).catch(() => 0);
  }
  const c = await clearExpired();
  log("posters.job", { assigned, cleared: c.cleared, files: c.files });
  return { assigned, ...c };
}
