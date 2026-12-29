// Super admin: festival posters. Occasions (festival or custom), their designs, which
// restaurants get posters, and the poster-only details (name, logo, phone, address).
import { env, log } from "@/lib/server/env";
import { json, sameSite } from "@/lib/server/http";
import { admin, caller, isPlatformAdmin } from "@/lib/server/supabase-admin";
import {
  BUCKET,
  accessRows,
  detailsOf,
  eligible,
  publicUrl,
  restaurants,
  removeFolder,
  runPosterJob,
  syncDeliveries,
  type DesignRow,
  type OccasionRow,
} from "@/lib/server/posters";
import { FESTIVALS, assignDesigns, getsOccasion, inAudience, isDay, phaseOf, planRunning } from "@/lib/posters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_IMG = 3_000_000; // bytes, after the browser shrinks it
const MAX_LOGO = 700_000;
const UUID = /^[0-9a-f-]{36}$/i;
const str = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

function imageType(b: Buffer): string | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length > 12 && b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP") return "image/webp";
  return null;
}
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const rand = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

async function upload(path: string, b64: unknown, max: number) {
  const buf = Buffer.from(String(b64 ?? ""), "base64");
  const type = imageType(buf);
  if (!type) throw new Error("That isn't a JPG, PNG or WebP image");
  if (buf.length > max) throw new Error("The image is too large");
  const full = `${path}.${EXT[type]}`;
  const { error } = await admin().storage.from(BUCKET).upload(full, buf, { contentType: type, cacheControl: "31536000", upsert: false });
  if (error) {
    log("posters.upload_failed", { reason: error.message.slice(0, 120) });
    throw new Error("Could not upload the image");
  }
  return full;
}

async function list() {
  const db = admin();
  const [occ, des, del, rests, access] = await Promise.all([
    db.from("poster_occasions").select("*").order("event_date", { ascending: false }),
    db.from("poster_designs").select("id, occasion_id, no, post_path, status_path").order("no"),
    db.from("poster_deliveries").select("occasion_id, rid, design_no, offer, downloaded_at"),
    restaurants(),
    accessRows(),
  ]);
  if (occ.error || des.error || del.error) throw new Error((occ.error ?? des.error ?? del.error)!.message);
  const designs = (des.data ?? []) as DesignRow[];
  const deliveries = (del.data ?? []) as { occasion_id: string; rid: string; design_no: number; offer: { text?: string } | null; downloaded_at: string | null }[];
  return {
    festivals: FESTIVALS,
    occasions: ((occ.data ?? []) as OccasionRow[]).map((o) => ({
      ...o,
      phase: phaseOf(o),
      designs: designs.filter((d) => d.occasion_id === o.id).map((d) => ({ id: d.id, no: d.no, post: publicUrl(d.post_path), status: publicUrl(d.status_path) })),
      deliveries: deliveries.filter((d) => d.occasion_id === o.id).map((d) => ({ rid: d.rid, designNo: d.design_no, offer: d.offer?.text ?? "", downloaded: !!d.downloaded_at })),
    })),
    restaurants: rests.map((r) => {
      const a = access.get(r.id);
      return {
        id: r.id,
        name: r.name,
        plan: r.plan,
        city: r.city ?? "",
        running: planRunning(r),
        mode: a?.mode ?? "auto",
        on: eligible(r, a),
        details: detailsOf(r, a),
        setup: { name: r.name ?? "", phone: r.phone ?? "", address: r.address, logo: r.logo },
        edited: { name: a?.name != null, phone: a?.phone != null, address: a?.address != null, logo: a?.logo != null },
      };
    }),
  };
}

export async function POST(req: Request) {
  if (!env.serviceKey) return json({ error: "not_configured" }, 503);
  if (!sameSite(req)) return json({ error: "Forbidden" }, 403);
  const me = await caller(req);
  if (!me) return json({ error: "Sign in first" }, 401);
  if (!(await isPlatformAdmin(me))) return json({ error: "Only the super admin can do this" }, 403);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const db = admin();
  try {
    switch (b.action) {
      case "list":
        return json(await list());

      case "saveOccasion": {
        const kind = b.kind === "custom" ? "custom" : "festival";
        const title = str(b.title, 60);
        const greeting = str(b.greeting, 80);
        const festival = kind === "festival" ? str(b.festival, 40) || null : null;
        const audience = b.audience === "city" || b.audience === "pick" ? b.audience : "all";
        const city = audience === "city" ? str(b.city, 60) : "";
        const rids = audience === "pick" && Array.isArray(b.rids) ? [...new Set(b.rids.map((x) => str(x, 80)).filter(Boolean))].slice(0, 500) : [];
        const { eventDate, showFrom, lastDay } = b as Record<string, unknown>;
        if (!title) return json({ error: "Add a title" }, 400);
        if (!isDay(eventDate) || !isDay(showFrom) || !isDay(lastDay)) return json({ error: "Pick the dates" }, 400);
        if (showFrom > lastDay) return json({ error: "The last day is before the first day" }, 400);
        if (audience === "city" && !city) return json({ error: "Type the city" }, 400);
        if (audience === "pick" && !rids.length) return json({ error: "Pick at least one restaurant" }, 400);
        const row = { kind, festival, title, greeting, event_date: eventDate, show_from: showFrom, last_day: lastDay, audience, city, rids };
        const id = typeof b.id === "string" && UUID.test(b.id) ? b.id : null;
        if (id) {
          const { data: old } = await db.from("poster_occasions").select("cleared_at").eq("id", id).maybeSingle();
          if (!old) return json({ error: "Not found" }, 404);
          if (old.cleared_at) return json({ error: "This one has expired; its images are cleared" }, 409);
          const { error } = await db.from("poster_occasions").update(row).eq("id", id);
          if (error) throw new Error(error.message);
          return json({ ok: true, id });
        }
        const { data, error } = await db.from("poster_occasions").insert(row).select("id").single();
        if (error) throw new Error(error.message);
        log("posters.occasion", { kind });
        return json({ ok: true, id: data.id });
      }

      case "deleteOccasion": {
        const id = String(b.id ?? "");
        if (!UUID.test(id)) return json({ error: "Not found" }, 404);
        await removeFolder(id);
        const { error } = await db.from("poster_occasions").delete().eq("id", id);
        if (error) throw new Error(error.message);
        return json({ ok: true });
      }

      case "uploadUrls": {
        // the phone uploads the images straight to storage (big files never pass through here)
        const id = String(b.occasionId ?? "");
        if (!UUID.test(id)) return json({ error: "Not found" }, 404);
        const { data: o } = await db.from("poster_occasions").select("cleared_at").eq("id", id).maybeSingle();
        if (!o) return json({ error: "Not found" }, 404);
        if (o.cleared_at) return json({ error: "This one has expired" }, 409);
        const n = Math.max(1, Math.min(12, Number(b.count) || 1));
        const out: { path: string; token: string }[] = [];
        for (let i = 0; i < n; i++) {
          const path = `o/${id}/${rand()}.jpg`;
          const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
          if (error || !data) throw new Error(`upload link: ${error?.message ?? "none"}`);
          out.push({ path, token: data.token });
        }
        return json({ ok: true, uploads: out });
      }

      case "addDesign": {
        // after the upload: check the file is there, then save it as the next design (or as the status size of one)
        const id = String(b.occasionId ?? "");
        if (!UUID.test(id)) return json({ error: "Not found" }, 404);
        const { data: o } = await db.from("poster_occasions").select("cleared_at").eq("id", id).maybeSingle();
        if (!o) return json({ error: "Not found" }, 404);
        if (o.cleared_at) return json({ error: "This one has expired" }, 409);
        const path = String(b.path ?? "");
        if (!new RegExp(`^o/${id}/[a-z0-9-]+\\.jpg$`).test(path)) return json({ error: "Upload the image again" }, 400);
        const name = path.split("/").pop()!;
        const { data: found } = await db.storage.from(BUCKET).list(`o/${id}`, { search: name, limit: 5 });
        const file = (found ?? []).find((f) => f.name === name);
        if (!file) return json({ error: "The image didn't upload. Try again." }, 400);
        const size = Number((file.metadata as { size?: number } | null)?.size ?? 0);
        if (size > MAX_IMG) {
          await db.storage.from(BUCKET).remove([path]);
          return json({ error: "The image is too large" }, 413);
        }
        // the status size (9:16) of an existing design
        if (typeof b.designId === "string" && UUID.test(b.designId)) {
          const { data: d } = await db.from("poster_designs").select("status_path").eq("id", b.designId).eq("occasion_id", id).maybeSingle();
          if (!d) return json({ error: "Not found" }, 404);
          const { error } = await db.from("poster_designs").update({ status_path: path }).eq("id", b.designId);
          if (error) throw new Error(error.message);
          if (d.status_path) await db.storage.from(BUCKET).remove([d.status_path]);
          return json({ ok: true });
        }
        for (let tries = 0; tries < 4; tries++) {
          const { data: last } = await db.from("poster_designs").select("no").eq("occasion_id", id).order("no", { ascending: false }).limit(1);
          const { count } = await db.from("poster_designs").select("id", { count: "exact", head: true }).eq("occasion_id", id);
          if ((count ?? 0) >= 12) {
            await db.storage.from(BUCKET).remove([path]);
            return json({ error: "Up to 12 designs" }, 400);
          }
          const no = ((last?.[0]?.no as number | undefined) ?? 0) + 1;
          const { error } = await db.from("poster_designs").insert({ occasion_id: id, no, post_path: path, status_path: null });
          if (!error) return json({ ok: true, no });
          if (!/duplicate|unique/i.test(error.message)) throw new Error(error.message);
        }
        throw new Error("busy, try again");
      }

      case "removeStatus": {
        const id = String(b.id ?? "");
        if (!UUID.test(id)) return json({ error: "Not found" }, 404);
        const { data: d } = await db.from("poster_designs").select("status_path").eq("id", id).maybeSingle();
        if (!d) return json({ error: "Not found" }, 404);
        await db.from("poster_designs").update({ status_path: null }).eq("id", id);
        if (d.status_path) await db.storage.from(BUCKET).remove([d.status_path]);
        return json({ ok: true });
      }

      case "removeDesign": {
        const id = String(b.id ?? "");
        if (!UUID.test(id)) return json({ error: "Not found" }, 404);
        const { data: d } = await db.from("poster_designs").select("post_path, status_path").eq("id", id).maybeSingle();
        if (!d) return json({ error: "Not found" }, 404);
        await db.storage.from(BUCKET).remove([d.post_path, d.status_path].filter(Boolean) as string[]);
        await db.from("poster_designs").delete().eq("id", id);
        return json({ ok: true });
      }

      case "setAccess": {
        const rid = str(b.rid, 80);
        const { data: r } = await db.from("restaurants").select("id").eq("id", rid).maybeSingle();
        if (!r) return json({ error: "Restaurant not found" }, 404);
        const { data: cur } = await db.from("poster_access").select("*").eq("rid", rid).maybeSingle();
        const next: Record<string, unknown> = { rid, mode: cur?.mode ?? "auto", name: cur?.name ?? null, phone: cur?.phone ?? null, address: cur?.address ?? null, logo: cur?.logo ?? null };
        if (b.mode === "auto" || b.mode === "on" || b.mode === "off") next.mode = b.mode;
        // a text sets the poster-only value; null goes back to the restaurant's setup
        const field = (k: "name" | "phone" | "address", max: number) => {
          if (!(k in b)) return;
          next[k] = b[k] === null ? null : str(b[k], max);
        };
        field("name", 60);
        field("phone", 30);
        field("address", 120);
        next.updated_at = new Date().toISOString();
        const { error } = await db.from("poster_access").upsert(next, { onConflict: "rid" });
        if (error) throw new Error(error.message);
        return json({ ok: true });
      }

      case "setLogo":
      case "resetLogo": {
        const rid = str(b.rid, 80);
        const { data: r } = await db.from("restaurants").select("id").eq("id", rid).maybeSingle();
        if (!r) return json({ error: "Restaurant not found" }, 404);
        const { data: cur } = await db.from("poster_access").select("*").eq("rid", rid).maybeSingle();
        const oldUrl = (cur?.logo as string | null) ?? null;
        let logo: string | null = null;
        if (b.action === "setLogo") logo = publicUrl(await upload(`logos/${rid}-${rand()}`, b.png, MAX_LOGO));
        const { error } = await db.from("poster_access").upsert({ rid, mode: cur?.mode ?? "auto", name: cur?.name ?? null, phone: cur?.phone ?? null, address: cur?.address ?? null, logo, updated_at: new Date().toISOString() }, { onConflict: "rid" });
        if (error) throw new Error(error.message);
        // the old poster-only logo file is not needed any more
        const mark = `/object/public/${BUCKET}/`;
        if (oldUrl && oldUrl.includes(mark)) await db.storage.from(BUCKET).remove([oldUrl.split(mark)[1]]).catch(() => undefined);
        return json({ ok: true, logo });
      }

      case "assignments": {
        // which design each restaurant gets: saved once the occasion is live; before that a preview
        const id = String(b.occasionId ?? "");
        const { data: o } = await db.from("poster_occasions").select("*").eq("id", id).maybeSingle();
        if (!o) return json({ error: "Not found" }, 404);
        const occ = o as OccasionRow;
        const [rests, access] = await Promise.all([restaurants(), accessRows()]);
        const { data: ds } = await db.from("poster_designs").select("id, occasion_id, no, post_path, status_path").eq("occasion_id", id);
        const designs = (ds ?? []) as DesignRow[];
        await syncDeliveries(occ, rests, access, designs);
        const { data: del } = await db.from("poster_deliveries").select("rid, design_no").eq("occasion_id", id);
        const saved = (del ?? []).map((d) => ({ rid: d.rid as string, designNo: d.design_no as number }));
        const who = rests.filter((r) => getsOccasion(occ, r, access.get(r.id)?.mode));
        const preview = assignDesigns(designs.map((d) => d.no), who.map((r) => ({ rid: r.id, city: r.city })), saved);
        return json({ ok: true, saved, preview });
      }

      case "runJob":
        return json({ ok: true, ...(await runPosterJob()) });

      default:
        return json({ error: "Unknown action" }, 400);
    }
  } catch (e) {
    const msg = (e as Error).message;
    log("posters.admin_failed", { action: String(b.action).slice(0, 20), reason: msg.slice(0, 160) });
    return json({ error: /image|upload/i.test(msg) ? msg : "Could not save. Try again." }, 500);
  }
}
