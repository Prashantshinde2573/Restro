// Restaurant-wise backups (Supabase Free plan has none of its own).
// Every night each restaurant's data goes to its own file in the private "backups" bucket:
//   backups/<restaurant id>/<YYYY-MM-DD>.json   — kept 7 days, for a quick restore.
// The same file, gzipped, goes to Google Drive, so a copy lives outside Supabase:
//   <Drive folder>/<2026-W50 (08–14 Dec)>/<Restaurant name> · <YYYY-MM-DD>.json.gz
// On the 1st of every month the files also go by email; while Drive is not set up, on Sundays
// too. If Drive fails, the super admin gets an email that night.
import { admin } from "./supabase-admin";
import { env, FROM_SUPPORT, log } from "./env";
import { sendEmail } from "./resend";
import { gzipSync } from "node:zlib";
import { driveReady, saveToDrive, weekName } from "./gdrive";

const BUCKET = "backups";
const KEEP_DAYS = 7;
const TABLES = ["outlets", "members", "categories", "menu_items", "dining_tables", "orders", "guests", "feedback", "stock_items", "coupons", "activity", "waiter_calls", "attendance", "staff_pay", "pay_entries", "expenses", "cash_floats", "khata_accounts", "khata_entries"] as const;

const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10); // India date

async function rowsOf(table: string, rid: string) {
  const db = admin();
  const out: unknown[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select("*").eq("rid", rid).order("id").range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function backupRestaurant(rid: string) {
  const db = admin();
  const { data: restaurant, error } = await db.from("restaurants").select("*").eq("id", rid).maybeSingle();
  if (error || !restaurant) throw new Error(`restaurant ${rid}: ${error?.message ?? "not found"}`);
  const tables: Record<string, unknown[]> = {};
  for (const t of TABLES) tables[t] = await rowsOf(t, rid);
  const body = JSON.stringify({ kind: "restropi-backup", version: 1, rid, at: new Date().toISOString(), restaurant, tables });
  const path = `${rid}/${today()}.json`;
  const { error: upErr } = await db.storage.from(BUCKET).upload(path, new Blob([body], { type: "application/json" }), { upsert: true, contentType: "application/json" });
  if (upErr) throw new Error(`upload ${path}: ${upErr.message}`);
  return { rid, name: String((restaurant as { name?: string }).name ?? rid), path, bytes: body.length, rows: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length])), body };
}

async function prune(rid: string) {
  const db = admin();
  const { data } = await db.storage.from(BUCKET).list(rid, { limit: 1000 });
  const cutoff = new Date(Date.now() + 5.5 * 3600_000 - KEEP_DAYS * 86_400_000).toISOString().slice(0, 10); // India date, like the file names
  const old = (data ?? []).filter((f) => f.name.replace(".json", "") < cutoff).map((f) => `${rid}/${f.name}`);
  if (old.length) await db.storage.from(BUCKET).remove(old);
  return old.length;
}

/** Every file in the bucket, as "<folder>/<name>". */
async function allFiles() {
  const db = admin();
  const { data: dirs } = await db.storage.from(BUCKET).list("", { limit: 1000 });
  const out: string[] = [];
  for (const d of dirs ?? []) {
    if (d.id) continue; // a file at the top (none expected), not a folder
    const { data } = await db.storage.from(BUCKET).list(d.name, { limit: 1000 });
    for (const f of data ?? []) out.push(`${d.name}/${f.name}`);
  }
  return out;
}

async function removeAll(paths: string[]) {
  const db = admin();
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await db.storage.from(BUCKET).remove(paths.slice(i, i + 100));
    if (error) throw new Error(`remove: ${error.message}`);
  }
  return paths.length;
}

/** Backups of restaurants that no longer exist: nothing else ever removes them. */
async function pruneGone(live: Set<string>) {
  const gone = (await allFiles()).filter((p) => !live.has(p.split("/")[0]));
  return gone.length ? removeAll(gone) : 0;
}

/** Super admin: delete every backup in Supabase except today's (Drive copies stay). */
export async function clearOldBackups() {
  const keep = `/${today()}.json`;
  return removeAll((await allFiles()).filter((p) => !p.endsWith(keep)));
}

/** Back up every restaurant. Returns what was saved; never throws for one bad restaurant. */
export async function runBackups({ email, monthly = false }: { email: boolean; monthly?: boolean }) {
  const db = admin();
  const { data: list, error } = await db.from("restaurants").select("id").order("id");
  if (error) throw new Error(error.message);
  const done: { rid: string; name: string; bytes: number; rows: Record<string, number>; body: string }[] = [];
  const failed: { rid: string; reason: string }[] = [];
  for (const r of list ?? []) {
    try {
      done.push(await backupRestaurant(r.id));
      await prune(r.id);
    } catch (e) {
      failed.push({ rid: r.id, reason: (e as Error).message.slice(0, 200) });
    }
  }
  try {
    await pruneGone(new Set((list ?? []).map((r) => r.id)));
  } catch (e) {
    log("backup.prune_gone_failed", { reason: (e as Error).message.slice(0, 160) });
  }
  // off-site copy: Google Drive, one folder per week
  let drive: { saved: number; failed: string[] } | null = null;
  if (driveReady() && done.length) {
    drive = { saved: 0, failed: [] };
    try {
      const day = today();
      const week = weekName(day);
      for (const d of done) {
        try {
          const safe = d.name.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || d.rid;
          await saveToDrive(week, `${safe} · ${day}.json.gz`, gzipSync(Buffer.from(d.body)));
          drive.saved++;
        } catch (e) {
          drive.failed.push(`${d.rid}: ${(e as Error).message.slice(0, 120)}`);
        }
      }
    } catch (e) {
      drive.failed.push(`all: ${(e as Error).message.slice(0, 160)}`);
    }
    if (drive.failed.length && env.resendKey) {
      await sendEmail({
        from: FROM_SUPPORT,
        to: env.notifyEmail,
        subject: `Restropi backup to Google Drive failed · ${today()}`,
        text: `Saved in Supabase, but not on Google Drive:\n${drive.failed.join("\n")}\n\nCheck the Drive script is still deployed and its secret matches GDRIVE_SCRIPT_SECRET.`,
        html: `<p>Saved in Supabase, but not on Google Drive:</p><ul>${drive.failed.map((f) => `<li>${f.replace(/</g, "&lt;")}</li>`).join("")}</ul><p>Check the Drive script is still deployed and its secret matches GDRIVE_SCRIPT_SECRET.</p>`,
        tag: "backup",
      });
    }
  }
  let emailed = false;
  // email copy: on the 1st of every month, and on Sundays while Drive is not set up (gzipped files)
  if ((monthly || (email && !driveReady())) && done.length && env.resendKey) {
    const what = monthly ? "Monthly" : "Weekly";
    const res = await sendEmail({
      from: FROM_SUPPORT,
      to: env.notifyEmail,
      subject: `Restropi ${what.toLowerCase()} backup · ${today()} · ${done.length} restaurants`,
      text: `${what} copy of every restaurant's data (${done.length} gzipped files attached).${failed.length ? `\nFailed: ${failed.map((f) => f.rid).join(", ")}` : ""}`,
      html: `<p>${what} copy of every restaurant's data: ${done.length} gzipped files attached. Keep this email.</p>${failed.length ? `<p><b>Failed:</b> ${failed.map((f) => f.rid).join(", ")}</p>` : ""}`,
      tag: "backup",
      attachments: done.map((d) => ({ filename: `${d.rid}-${today()}.json.gz`, content: gzipSync(Buffer.from(d.body)).toString("base64") })),
    });
    emailed = res.ok;
  }
  const summary = { saved: done.map(({ rid, bytes }) => ({ rid, bytes })), failed, emailed, drive };
  log("backup.done", { saved: done.length, failed: failed.length, emailed, drive: drive ? drive.saved : "off" });
  return summary;
}

/** Super admin: the backup files of every restaurant, newest first, with short-lived download links. */
export async function listBackups() {
  const db = admin();
  const { data: rests } = await db.from("restaurants").select("id, name").order("name");
  const out: { rid: string; name: string; files: { date: string; size: number; url: string | null }[] }[] = [];
  for (const r of rests ?? []) {
    const { data } = await db.storage.from(BUCKET).list(r.id, { limit: 100, sortBy: { column: "name", order: "desc" } });
    const files = [];
    for (const f of (data ?? []).filter((x) => x.name.endsWith(".json")).slice(0, KEEP_DAYS)) {
      const { data: s } = await db.storage.from(BUCKET).createSignedUrl(`${r.id}/${f.name}`, 600, { download: `${r.id}-${f.name}` });
      files.push({ date: f.name.replace(".json", ""), size: Number((f.metadata as { size?: number } | null)?.size ?? 0), url: s?.signedUrl ?? null });
    }
    out.push({ rid: r.id, name: r.name, files });
  }
  return out;
}
