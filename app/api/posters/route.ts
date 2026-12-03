// The owner's festival posters: this restaurant's current posters and the ones it got before.
// Only the owner (two-step code passed when it's on). Offers only on Growth and up.
import { env, log } from "@/lib/server/env";
import { json, sameSite } from "@/lib/server/http";
import { admin, caller, isPlatformAdmin } from "@/lib/server/supabase-admin";
import { ownerPosters } from "@/lib/server/posters";
import { canOffer, cleanOffer, phaseOf } from "@/lib/posters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

/** null: not this restaurant's owner; "expired": the login on this device isn't valid any more. */
async function ownerRid(req: Request): Promise<{ rid: string; plan: string } | null | "expired"> {
  const me = await caller(req);
  if (!me) return "expired";
  if (!me.mfaOk) return null;
  const { data } = await admin().from("restaurants").select("id, plan").eq("owner_uid", me.id).maybeSingle();
  return data ? { rid: data.id as string, plan: data.plan as string } : null;
}

export async function GET(req: Request) {
  if (!env.serviceKey) return json({ error: "not_configured" }, 503);
  const who = await ownerRid(req);
  if (who === "expired") return json({ error: "expired" }, 401);
  if (!who) {
    // a Restropi admin opening the app sees why (they aren't this restaurant's owner)
    const me = await caller(req);
    if (me && (await isPlatformAdmin(me))) return json({ error: "You're signed in as the Restropi admin. Sign in with the restaurant owner's account to see its posters." }, 403);
    return json({ error: "Only the owner can see festival posters" }, 403);
  }
  try {
    return json(await ownerPosters(who.rid));
  } catch (e) {
    log("posters.owner_failed", { reason: (e as Error).message.slice(0, 160) });
    return json({ error: "Could not load posters" }, 500);
  }
}

export async function POST(req: Request) {
  if (!env.serviceKey) return json({ error: "not_configured" }, 503);
  if (!sameSite(req)) return json({ error: "Forbidden" }, 403);
  const who = await ownerRid(req);
  if (who === "expired") return json({ error: "expired" }, 401);
  if (!who) return json({ error: "Only the owner can do this" }, 403);
  const b = (await req.json().catch(() => ({}))) as { occasionId?: unknown; offer?: unknown; downloaded?: unknown };
  const occasionId = String(b.occasionId ?? "");
  if (!UUID.test(occasionId)) return json({ error: "Poster not found" }, 404);
  const db = admin();
  const { data: o } = await db.from("poster_occasions").select("show_from, last_day, cleared_at").eq("id", occasionId).maybeSingle();
  const { data: d } = await db.from("poster_deliveries").select("rid").eq("occasion_id", occasionId).eq("rid", who.rid).maybeSingle();
  if (!o || !d) return json({ error: "Poster not found" }, 404);
  if (phaseOf(o) === "expired") return json({ error: "This poster has expired" }, 410);

  if (b.downloaded === true) {
    await db.from("poster_deliveries").update({ downloaded_at: new Date().toISOString() }).eq("occasion_id", occasionId).eq("rid", who.rid);
    return json({ ok: true });
  }
  if ("offer" in b) {
    if (!canOffer(who.plan)) return json({ error: "Offers on posters come with the Growth plan" }, 403);
    const offer = cleanOffer(b.offer);
    const { error } = await db.from("poster_deliveries").update({ offer }).eq("occasion_id", occasionId).eq("rid", who.rid);
    if (error) return json({ error: "Could not save the offer" }, 500);
    return json({ ok: true, offer });
  }
  return json({ error: "Nothing to save" }, 400);
}
