// The owner's "Reports by email" settings, and "Send now" (a test, or the report again).
import { after } from "next/server";
import { env, log } from "@/lib/server/env";
import { json, sameSite } from "@/lib/server/http";
import { admin, caller } from "@/lib/server/supabase-admin";
// settings only here; the report and PDF code loads when a report is actually sent
import { DEFAULTS, EMAIL_RE, TIME_RE, toSettings } from "@/lib/server/report-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function ownerRid(req: Request): Promise<string | null | "expired"> {
  const me = await caller(req);
  if (!me) return "expired";
  if (!me.mfaOk) return null;
  const { data } = await admin().from("restaurants").select("id").eq("owner_uid", me.id).maybeSingle();
  return data ? (data.id as string) : null;
}

export async function GET(req: Request) {
  if (!env.serviceKey) return json({ error: "not_configured" }, 503);
  const rid = await ownerRid(req);
  if (rid === "expired") return json({ error: "expired" }, 401);
  if (!rid) return json({ error: "Only the owner can change reports by email" }, 403);
  const { data } = await admin().from("report_settings").select("email, daily_on, daily_time, monthly_on").eq("rid", rid).maybeSingle();
  return json(data ? toSettings(data) : DEFAULTS);
}

export async function POST(req: Request) {
  if (!env.serviceKey) return json({ error: "not_configured" }, 503);
  if (!sameSite(req)) return json({ error: "Forbidden" }, 403);
  const rid = await ownerRid(req);
  if (rid === "expired") return json({ error: "expired" }, 401);
  if (!rid) return json({ error: "Only the owner can change reports by email" }, 403);
  const body = (await req.json().catch(() => ({}))) as { settings?: Partial<typeof DEFAULTS>; send?: "daily" | "monthly" };
  const db = admin();

  if (body.settings) {
    const s = body.settings;
    const email = String(s.email ?? "").trim().toLowerCase();
    const time = String(s.dailyTime ?? "00:00");
    if (email && !EMAIL_RE.test(email)) return json({ error: "Check the email address" }, 400);
    if (!TIME_RE.test(time)) return json({ error: "Pick a time" }, 400);
    if ((s.dailyOn || s.monthlyOn) && !email) return json({ error: "Add an email to send the reports to" }, 400);
    const { error } = await db.from("report_settings").upsert({ rid, email: email || null, daily_on: !!s.dailyOn, daily_time: time, monthly_on: !!s.monthlyOn, updated_at: new Date().toISOString() });
    if (error) return json({ error: "Could not save" }, 500);
    if (!body.send) return json({ ok: true });
  }

  if (body.send === "daily" || body.send === "monthly") {
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const [{ data }, { count }] = await Promise.all([
      db.from("report_settings").select("email").eq("rid", rid).maybeSingle(),
      // at most 10 "send now" a day per restaurant
      db.from("email_log").select("id", { count: "exact", head: true }).eq("kind", "report_now").eq("key", rid).gte("at", since),
    ]);
    const to = (data?.email as string) ?? "";
    if (!EMAIL_RE.test(to)) return json({ error: "Save an email first" }, 400);
    if ((count ?? 0) >= 10) return json({ error: "That's enough for today. Try again tomorrow." }, 429);
    await db.from("email_log").insert({ kind: "report_now", key: rid });
    const kind = body.send;
    // answer at once; the report is made and emailed right after (it takes a few seconds)
    after(async () => {
      try {
        const { sendDaily, sendMonthly } = await import("@/lib/server/reports");
        const { istParts } = await import("@/lib/report-calc");
        const p = istParts(Date.now());
        const res = kind === "daily" ? await sendDaily(rid, p.day, to) : await sendMonthly(rid, p.month, to);
        if (!res.ok) log("reports.now_failed", { reason: res.error.slice(0, 160) });
      } catch (e) {
        log("reports.now_failed", { reason: (e as Error).message.slice(0, 160) });
      }
    });
    return json({ ok: true, queued: true });
  }
  return json({ error: "Nothing to do" }, 400);
}
