"use client";

// Settings → Reports by email (owner): the day's report every day at a chosen time, and last
// month's profit & loss on the 1st, as PDFs to an email the owner picks.
import { useEffect, useState } from "react";
import { L } from "@/lib/i18n";
import { Button, Field, Hint, Toggle, inputCls } from "./ui";
import { useToast } from "./toast";
import { getReportSettings, saveReportSettings, sendReportNow, type ReportSettingsRow } from "@/lib/cloud";

const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const label = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

export function ReportEmail() {
  const toast = useToast();
  const [s, setS] = useState<ReportSettingsRow | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    getReportSettings().then(setS).catch((e: Error) => setErr(e.message));
  }, []);
  if (!s) return <p className="py-6 text-center text-[14px] text-muted">{err || L("Loading…")}</p>;
  const save = async () => {
    setBusy("save"); setErr("");
    try { await saveReportSettings(s); toast(L("Saved")); } catch (e) { setErr((e as Error).message); } finally { setBusy(""); }
  };
  const now = async (k: "daily" | "monthly") => {
    setBusy(k); setErr("");
    try { await saveReportSettings(s); await sendReportNow(k); toast(L("Sent. Check your email.")); } catch (e) { setErr((e as Error).message); } finally { setBusy(""); }
  };
  return (
    <div className="space-y-4">
      <Field label={L("Send to email")}>
        <input className={inputCls} type="email" inputMode="email" autoComplete="off" placeholder="reports@example.com" value={s.email} onChange={(e) => setS({ ...s, email: e.target.value })} />
      </Field>
      <div className="rounded-group bg-surface">
        <div className="flex items-center justify-between gap-4 border-b border-line/80 px-4 py-3">
          <div className="flex items-center gap-1 text-[15px]">{L("Daily report")}<Hint align="left">{L("Sales, cash and online, the day's expenses and what is left, as a PDF. Before noon it sends the day before's report; from noon, that day's.")}</Hint></div>
          <Toggle checked={s.dailyOn} onChange={(v) => setS({ ...s, dailyOn: v })} label={L("Daily report")} />
        </div>
        <div className="flex items-center justify-between gap-4 border-b border-line/80 px-4 py-3">
          <div className="text-[15px]">{L("Send at")}</div>
          <select className="rounded-[9px] bg-sunken px-3 py-1.5 text-[15px]" value={s.dailyTime} onChange={(e) => setS({ ...s, dailyTime: e.target.value })}>
            {TIMES.map((t) => <option key={t} value={t}>{t === "00:00" ? `12:00 AM · ${L("midnight")}` : label(t)}</option>)}
          </select>
        </div>
        <div className="flex items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-1 text-[15px]">{L("Monthly profit & loss")}<Hint align="left">{L("On the 1st, last month's profit or loss with every expense, as a PDF.")}</Hint></div>
          <Toggle checked={s.monthlyOn} onChange={(v) => setS({ ...s, monthlyOn: v })} label={L("Monthly profit & loss")} />
        </div>
      </div>
      {err && <p className="text-[13.5px] font-medium text-rose">{L(err)}</p>}
      <Button className="w-full" disabled={!!busy} onClick={save}>{busy === "save" ? L("Saving…") : L("Save")}</Button>
      <div className="flex gap-2">
        <Button variant="tinted" size="sm" className="flex-1" disabled={!!busy || !s.email} onClick={() => now("daily")}>{busy === "daily" ? L("Sending…") : L("Send today's now")}</Button>
        <Button variant="tinted" size="sm" className="flex-1" disabled={!!busy || !s.email} onClick={() => now("monthly")}>{busy === "monthly" ? L("Sending…") : L("Send this month's now")}</Button>
      </div>
    </div>
  );
}
