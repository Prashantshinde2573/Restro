// Google Drive for backups, through a small Google Apps Script that the Drive owner adds to
// their own account (docs/drive-backup-script.gs). The script saves what we send into their
// folder. Only two values in env, never in code or the browser:
//   GDRIVE_SCRIPT_URL     the script's web app address (…/exec)
//   GDRIVE_SCRIPT_SECRET  a long random word, the same one written in the script
const cfg = { url: process.env.GDRIVE_SCRIPT_URL ?? "", secret: process.env.GDRIVE_SCRIPT_SECRET ?? "" };
export const driveReady = () => /^https:\/\/script\.google\.com\//.test(cfg.url) && cfg.secret.length >= 16;

/** Save one file into <Drive folder>/<week>/<name>. Same name again replaces it. */
export async function saveToDrive(week: string, name: string, bytes: Uint8Array) {
  const res = await fetch(cfg.url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ secret: cfg.secret, week, name, data: Buffer.from(bytes).toString("base64") }),
    redirect: "follow",
  });
  const text = await res.text();
  let j: { ok?: boolean; error?: string } = {};
  try {
    j = JSON.parse(text);
  } catch {
    throw new Error(`Drive script answered ${res.status}: ${text.slice(0, 120)}`);
  }
  if (!j.ok) throw new Error(`Drive script: ${j.error ?? "failed"}`);
}

/** "2026-W50 (07–13 Dec)" for an India date YYYY-MM-DD (weeks run Monday to Sunday). */
export function weekName(day: string) {
  const d = new Date(`${day}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // Monday 0
  const mon = new Date(d.getTime() - dow * 86_400_000);
  const sun = new Date(mon.getTime() + 6 * 86_400_000);
  // ISO week number: the week with this year's first Thursday is week 1
  const thu = new Date(mon.getTime() + 3 * 86_400_000);
  const jan1 = Date.UTC(thu.getUTCFullYear(), 0, 1);
  const wk = Math.floor((thu.getTime() - jan1) / 86_400_000 / 7) + 1;
  const fmt = (x: Date) => x.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });
  const a = fmt(mon), b = fmt(sun);
  const range = a.slice(3) === b.slice(3) ? `${a.slice(0, 2)}–${b}` : `${a}–${b}`;
  return `${thu.getUTCFullYear()}-W${String(wk).padStart(2, "0")} (${range})`;
}
