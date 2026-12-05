// Every 15 minutes (Supabase pg_cron calls this): emails the daily reports and last month's profit & loss
// that are due. The caller proves itself with the token kept in the database (cron_tokens), or CRON_SECRET.
import { emailReady, env, log } from "@/lib/server/env";
import { json } from "@/lib/server/http";
import { admin } from "@/lib/server/supabase-admin";
import { runScheduledReports } from "@/lib/server/reports";
import { timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

async function authorized(req: Request) {
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!got || got.length < 20) return false;
  if (process.env.CRON_SECRET && same(got, process.env.CRON_SECRET)) return true;
  const { data } = await admin().from("cron_tokens").select("token").eq("name", "reports").maybeSingle();
  return !!data?.token && same(got, data.token as string);
}

export async function GET(req: Request) {
  if (!env.serviceKey) return json({ error: "not_configured" }, 503);
  if (!(await authorized(req))) return json({ error: "Unauthorized" }, 401);
  if (!emailReady()) return json({ error: "not_configured" }, 503);
  try {
    const r = await runScheduledReports();
    log("reports.cron", r);
    return json({ ok: true, ...r });
  } catch (e) {
    log("reports.cron_failed", { reason: (e as Error).message.slice(0, 160) });
    return json({ error: "failed" }, 500);
  }
}
