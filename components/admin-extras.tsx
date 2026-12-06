"use client";

// Super admin: where owners pay and message (WhatsApp, UPI), and coupons that
// take money off the Restropi plan price.
import clsx from "clsx";
import { Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button, Field, Segmented, Sheet, Toggle, inputCls } from "./ui";
import { useToast } from "./toast";
import { isValidUpi } from "./upi";
import { DEFAULT_REMINDERS, checkPlanCoupon, deletePlanCoupon, getPlatformSettings, listPlanCoupons, savePlanCoupon, savePlatformSettings, type PlanCoupon, type PlanReminders, type PlatformSettings } from "@/lib/cloud";
import { cyclePrice, plans } from "@/lib/plans";
import { ADDON_FEATURES, addonFrom, addonLabel } from "@/lib/addons";
import { inr } from "@/lib/format";

const errText = (e: unknown) => (e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : "Something went wrong");

/* ---------------- contact and payments ---------------- */
export function PlatformSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [p, setP] = useState<PlatformSettings>({ whatsapp: "", upi: "", payee: "", reminders: DEFAULT_REMINDERS });
  const rem = p.reminders ?? DEFAULT_REMINDERS;
  const setRem = (patch: Partial<PlanReminders>) => setP((x) => ({ ...x, reminders: { ...(x.reminders ?? DEFAULT_REMINDERS), ...patch } }));
  const [newDay, setNewDay] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) getPlatformSettings().then(setP).catch(() => {});
  }, [open]);
  const digits = p.whatsapp.replace(/\D/g, "");
  const err =
    digits && digits.length < 10
      ? "WhatsApp number looks short"
      : p.upi && !isValidUpi(p.upi)
        ? "UPI ID looks wrong (like name@bank)"
        : rem.email && !rem.days.length
          ? "Add at least one email day"
          : null;

  const save = async () => {
    setBusy(true);
    try {
      // 10 digits = Indian number: add the country code wa.me needs
      await savePlatformSettings({ ...p, whatsapp: digits.length === 10 ? `91${digits}` : digits, upi: p.upi.trim() });
      toast("Saved");
      onClose();
    } catch (e) {
      toast(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Payments, WhatsApp & reminders"
      footer={<Button size="lg" className="w-full" disabled={busy || !!err} onClick={save}>{err ?? (busy ? "Saving…" : "Save")}</Button>}
    >
      <div className="space-y-4">
        <OnlinePlanPay open={open} />
        <p className="text-[14px] text-muted">Owners also see these when they renew or change their plan: they can pay by UPI and send the request on WhatsApp to this number.</p>
        <Field label="WhatsApp number" hint="With country code, like 919876543210. A 10-digit number gets +91.">
          <input className={inputCls} inputMode="tel" value={p.whatsapp} onChange={(e) => setP({ ...p, whatsapp: e.target.value })} placeholder="919876543210" />
        </Field>
        <Field label="UPI ID for plan payments" hint="Leave empty to share payment details on WhatsApp instead.">
          <input className={inputCls} value={p.upi} onChange={(e) => setP({ ...p, upi: e.target.value })} placeholder="restropi@okaxis" autoCapitalize="off" />
        </Field>
        <Field label="Name shown on UPI">
          <input className={inputCls} value={p.payee} onChange={(e) => setP({ ...p, payee: e.target.value })} placeholder="Restropi" />
        </Field>

        {/* plan reminders: when owners hear that their plan is ending */}
        <div className="space-y-3 border-t border-line pt-5">
          <div>
            <div className="text-[16px] font-semibold">Plan ending reminders</div>
            <p className="text-[13.5px] text-muted">How owners hear that their plan is ending. When it ends and you give a grace period, they get one email and see a banner every day.</p>
          </div>
          <Field label="In the app: every day from" hint="A banner and a bell notice each day, from this many days before the plan ends.">
            <div className="flex items-center gap-2">
              <input className={clsx(inputCls, "!w-24")} inputMode="numeric" value={String(rem.from)} onChange={(e) => setRem({ from: Math.max(1, Math.min(60, Number(e.target.value.replace(/\D/g, "")) || 1)) })} aria-label="Days before, in the app" />
              <span className="text-[14.5px] text-muted">days before</span>
            </div>
          </Field>
          <Field label="Email on these days before" hint="0 = on the last day. Example: 10, 3, 1">
            <div className="flex flex-wrap items-center gap-2">
              {rem.days.map((d) => (
                <span key={d} className="flex items-center gap-1 rounded-full bg-jade-soft py-1 pl-3 pr-1 text-[14px] font-semibold text-jade-deep">
                  {d === 0 ? "Last day" : `${d} day${d === 1 ? "" : "s"}`}
                  <button type="button" aria-label={`Remove ${d}`} onClick={() => setRem({ days: rem.days.filter((x) => x !== d) })} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/60">×</button>
                </span>
              ))}
              <span className="flex items-center gap-1">
                <input className={clsx(inputCls, "!h-9 !w-20 !text-[14px]")} inputMode="numeric" placeholder="Days" value={newDay} onChange={(e) => setNewDay(e.target.value.replace(/\D/g, "").slice(0, 2))} aria-label="Add an email day" />
                <Button
                  size="sm"
                  variant="plain"
                  className="!bg-surface"
                  onClick={() => {
                    const n = Math.round(Number(newDay));
                    if (newDay === "" || !Number.isFinite(n) || n < 0 || n > 60) return;
                    setRem({ days: [...new Set([...rem.days, n])].sort((a, b) => b - a) });
                    setNewDay("");
                  }}
                >
                  Add
                </Button>
              </span>
            </div>
          </Field>
          <div className="overflow-hidden rounded-group bg-surface">
            <div className="flex items-center gap-3 px-4 py-3">
              <span className="flex-1 text-[15px]">Show in the owner&apos;s app</span>
              <Toggle checked={rem.app} onChange={(v) => setRem({ app: v })} label="Show reminders in the app" />
            </div>
            <div className="flex items-center gap-3 border-t border-line/80 px-4 py-3">
              <span className="flex-1 text-[15px]">Email the owner before the plan ends</span>
              <Toggle checked={rem.email} onChange={(v) => setRem({ email: v })} label="Email reminders" />
            </div>
          </div>
        </div>

        {/* add-on prices: a higher plan's feature sold on its own */}
        <div className="space-y-3 border-t border-line pt-5">
          <div>
            <div className="text-[16px] font-semibold">Add-on prices</div>
            <p className="text-[13.5px] text-muted">₹ a month for one feature bought on its own. Empty = not sold to owners (you can still give it free from a restaurant&apos;s page). With a plan for 6 months or a year, add-ons get the same deal (5 or 10 months&apos; price).</p>
          </div>
          <div className="overflow-hidden rounded-group bg-surface">
            {ADDON_FEATURES.map((f) => (
              <label key={f} className="flex items-center gap-3 border-b border-line/80 px-4 py-2.5 last:border-0">
                <span className="flex-1">
                  <span className="block text-[14.5px]">{addonLabel(f)}</span>
                  <span className="block text-[12px] text-muted">In {addonFrom(f)} and up</span>
                </span>
                <span className="text-[14px] text-muted">₹</span>
                <input
                  className={clsx(inputCls, "!h-10 !w-24 text-right")}
                  inputMode="numeric"
                  placeholder="—"
                  value={p.addonPrices?.[f] ? String(p.addonPrices[f]) : ""}
                  onChange={(e) => {
                    const n = Number(e.target.value.replace(/\D/g, "").slice(0, 6));
                    setP((x) => {
                      const next = { ...(x.addonPrices ?? {}) };
                      if (n > 0) next[f] = n;
                      else delete next[f];
                      return { ...x, addonPrices: next };
                    });
                  }}
                  aria-label={`${addonLabel(f)} price a month`}
                />
                <span className="text-[13px] text-muted">/mo</span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}

/* ---------------- plan coupons ---------------- */
type Draft = Omit<PlanCoupon, "uses"> & { uses: number; isNew?: boolean };
const blank = (): Draft => ({ code: "", kind: "percent", value: 10, plans: [], valid_to: null, max_uses: null, uses: 0, active: true, note: null, isNew: true });
const label = (c: Pick<PlanCoupon, "kind" | "value">) => (c.kind === "percent" ? `${c.value}% off` : `${inr(c.value)} off`);
function state(c: PlanCoupon) {
  if (!c.active) return { t: "Off", tone: "muted" };
  if (c.valid_to && c.valid_to < new Date().toISOString().slice(0, 10)) return { t: "Expired", tone: "rose" };
  if (c.max_uses && c.uses >= c.max_uses) return { t: "Used up", tone: "rose" };
  return { t: "Active", tone: "jade" };
}

export function PlanCouponsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [list, setList] = useState<PlanCoupon[] | null>(null);
  const [edit, setEdit] = useState<Draft | null>(null);
  const load = useCallback(() => listPlanCoupons().then(setList).catch((e) => { toast(errText(e)); setList([]); }), [toast]);
  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const used = async (c: PlanCoupon) => {
    try {
      await savePlanCoupon({ ...c, uses: c.uses + 1 });
      void load();
    } catch (e) {
      toast(errText(e));
    }
  };

  return (
    <>
      <Sheet open={open && !edit} onClose={onClose} title="Plan coupons" wide footer={<Button size="lg" className="w-full" onClick={() => setEdit(blank())}><Plus size={18} /> New plan coupon</Button>}>
        <p className="mb-4 text-[14px] text-muted">Use a code when you add or renew a restaurant (Add restaurant, or the restaurant's Renewal): it is checked and counted by itself. Owners can also type a code when they ask to change plan; tap +1 when you turn that on by hand.</p>
        {list === null ? (
          <p className="py-8 text-center text-[14px] text-muted">Loading…</p>
        ) : list.length === 0 ? (
          <p className="py-8 text-center text-[14px] text-muted">No plan coupons yet.</p>
        ) : (
          <div className="overflow-hidden rounded-group bg-surface">
            {list.map((c) => {
              const s = state(c);
              return (
                <div key={c.code} className="flex items-center gap-3 border-b border-line/80 px-4 py-3 last:border-0">
                  <button className="min-w-0 flex-1 text-left" onClick={() => setEdit({ ...c })}>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[15px] font-bold tracking-wider">{c.code}</span>
                      <span className={clsx("rounded-full px-2 py-0.5 text-[11.5px] font-semibold", s.tone === "jade" ? "bg-jade-soft text-jade-deep" : s.tone === "rose" ? "bg-rose-soft text-rose" : "bg-sunken text-muted")}>{s.t}</span>
                    </div>
                    <div className="mt-0.5 truncate text-[13px] text-muted">
                      {label(c)} · {c.plans.length ? c.plans.map((id) => plans.find((p) => p.id === id)?.name ?? id).join(", ") : "All plans"} · used {c.uses}{c.max_uses ? `/${c.max_uses}` : ""}
                      {c.valid_to ? ` · till ${new Date(c.valid_to).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : ""}
                    </div>
                  </button>
                  <Button size="sm" variant="tinted" onClick={() => used(c)} aria-label={`Count one use of ${c.code}`}>+1</Button>
                </div>
              );
            })}
          </div>
        )}
      </Sheet>
      <PlanCouponEdit draft={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void load(); }} taken={(code) => !!list?.some((x) => x.code === code)} />
    </>
  );
}

function PlanCouponEdit({ draft, onClose, onSaved, taken }: { draft: Draft | null; onClose: () => void; onSaved: () => void; taken: (code: string) => boolean }) {
  const toast = useToast();
  const [d, setD] = useState<Draft>(blank());
  const [seen, setSeen] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  if (draft !== seen) {
    setSeen(draft);
    if (draft) setD(draft);
  }
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const err =
    !/^[A-Z0-9]{3,20}$/.test(d.code) ? "Code: 3–20 letters or numbers" : d.isNew && taken(d.code) ? "This code already exists" : !(d.value > 0) ? "Enter the discount" : d.kind === "percent" && d.value > 100 ? "Can't be more than 100%" : null;

  const run = async (fn: () => Promise<void>, msg: string) => {
    setBusy(true);
    try {
      await fn();
      toast(msg);
      onSaved();
    } catch (e) {
      toast(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const { isNew, ...row } = d;

  return (
    <Sheet
      open={!!draft}
      onClose={onClose}
      title={isNew ? "New plan coupon" : d.code}
      footer={
        <div className="flex gap-2">
          {!isNew && <Button variant="danger" disabled={busy} aria-label="Delete coupon" onClick={() => run(() => deletePlanCoupon(d.code), "Coupon deleted")}><Trash2 size={16} /></Button>}
          <Button size="lg" className="flex-1" disabled={busy || !!err} onClick={() => run(() => savePlanCoupon(row), "Coupon saved")}>{err ?? (busy ? "Saving…" : "Save coupon")}</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Code">
          <input className={clsx(inputCls, "font-mono uppercase tracking-wider")} value={d.code} disabled={!isNew} onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20) })} placeholder="LAUNCH20" />
        </Field>
        <Field label="Discount on the plan price">
          <div className="flex gap-2">
            <Segmented value={d.kind} onChange={(kind) => set({ kind })} options={[{ value: "percent", label: "% off" }, { value: "flat", label: "₹ off" }]} className="shrink-0" />
            <input className={inputCls} type="number" inputMode="numeric" min={1} value={d.value || ""} onChange={(e) => set({ value: Number(e.target.value) })} />
          </div>
        </Field>
        <Field label="Works on" hint="Pick none for all plans.">
          <div className="flex flex-wrap gap-2">
            {plans.filter((p) => p.monthly).map((p) => {
              const on = d.plans.includes(p.id);
              return (
                <button key={p.id} onClick={() => set({ plans: on ? d.plans.filter((x) => x !== p.id) : [...d.plans, p.id] })} className={clsx("rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold", on ? "bg-ink text-canvas" : "bg-surface text-ink ring-1 ring-line")}>
                  {p.name}
                </button>
              );
            })}
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Valid till (optional)">
            <input className={inputCls} type="date" value={d.valid_to ?? ""} onChange={(e) => set({ valid_to: e.target.value || null })} />
          </Field>
          <Field label="Max uses (optional)">
            <input className={inputCls} type="number" inputMode="numeric" value={d.max_uses ?? ""} onChange={(e) => set({ max_uses: e.target.value ? Math.max(1, Number(e.target.value)) : null })} placeholder="No limit" />
          </Field>
        </div>
        <Field label="Note (optional)">
          <input className={inputCls} value={d.note ?? ""} onChange={(e) => set({ note: e.target.value || null })} placeholder="Diwali offer" />
        </Field>
        <div className="flex items-center justify-between gap-3 rounded-ctl bg-surface px-4 py-3">
          <span className="text-[15px]">Coupon is on</span>
          <Toggle checked={d.active} onChange={(active) => set({ active })} label="Coupon is on" />
        </div>
      </div>
    </Sheet>
  );
}

/* ---------- plan coupon when adding or renewing a restaurant ---------- */
/** What the plan costs for these months, before any coupon (null: priced by hand, e.g. Chain).
 *  One price per restaurant: the outlets the plan allows are included. */
export function planListPrice(planId: string, months: number): number | null {
  const p = plans.find((x) => x.id === planId);
  if (!p?.monthly) return null;
  const per = months === 6 || months === 12 ? cyclePrice(p, months === 6 ? "half" : "yearly") ?? p.monthly * months : p.monthly * months;
  return per;
}
/** The add-ons' part of a renewal by hand, for these months (same deal as the plan). */
export function addonsListPrice(prices: Partial<Record<string, number>>, addons: readonly string[], months: number): number {
  return addons.reduce((s, f) => {
    const m = prices[f] ?? 0;
    return s + (months === 6 ? m * 5 : months === 12 ? m * 10 : m * months);
  }, 0);
}
export type CouponPick = { code: string; kind: "percent" | "flat"; value: number } | null;
export const couponOffFor = (c: CouponPick, list: number) => (!c ? 0 : c.kind === "percent" ? Math.round((list * Math.min(100, c.value)) / 100) : Math.min(list, c.value));

/** Type a plan coupon, check it for this plan, and see what the owner pays. */
export function PlanCouponField({ plan, list, value, onChange, onDraft, label = "Plan coupon (optional)" }: { plan: string; list: number | null; value: CouponPick; onChange: (c: CouponPick) => void; onDraft?: (typed: string) => void; label?: string }) {
  const [code, setCode] = useState(value?.code ?? "");
  useEffect(() => onDraft?.(value ? "" : code.trim()), [code, value]); // eslint-disable-line react-hooks/exhaustive-deps
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  // a different plan may not take this coupon: check again
  useEffect(() => {
    if (value) { onChange(null); setErr("Plan changed · check the coupon again"); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan]);
  const check = async () => {
    const c = code.trim().toUpperCase();
    if (!c) return;
    setBusy(true);
    setErr("");
    try {
      const ok = await checkPlanCoupon(c, plan);
      if (!ok) { onChange(null); setErr("Not valid for this plan (off, expired or used up)"); }
      else onChange({ code: ok.code, kind: ok.kind, value: Number(ok.value) });
    } catch {
      setErr("Couldn't check the code. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const off = list != null ? couponOffFor(value, list) : 0;
  return (
    <Field label={label}>
      {value ? (
        <div className="flex items-center gap-2 rounded-ctl bg-jade-soft px-3 py-2.5 text-[14px] text-jade-deep">
          <span className="font-mono font-bold tracking-wider">{value.code}</span>
          <span className="flex-1">
            {value.kind === "percent" ? `${value.value}% off` : `${inr(value.value)} off`}
            {list != null && <> · {inr(list)} − {inr(off)} = <b>{inr(list - off)}</b></>}
          </span>
          <button type="button" aria-label="Remove coupon" className="px-1 text-[13px] font-semibold underline" onClick={() => { onChange(null); setCode(""); }}>Remove</button>
        </div>
      ) : (
        <div className="flex gap-2">
          <input className={clsx(inputCls, "flex-1 font-mono uppercase placeholder:font-sans placeholder:normal-case")} placeholder="e.g. LAUNCH20" value={code} onChange={(e) => { setCode(e.target.value); setErr(""); }} onKeyDown={(e) => e.key === "Enter" && check()} />
          <Button variant="tinted" disabled={!code.trim() || busy} onClick={check}>{busy ? "Checking…" : "Check"}</Button>
        </div>
      )}
      {err && <p className="mt-1 text-[13px] font-medium text-rose">{err}</p>}
      {!value && !err && list != null && <p className="mt-1 text-[12.5px] text-muted">Plan price {inr(list)}. The use is counted on the coupon and kept with this restaurant.</p>}
    </Field>
  );
}


/* ---------- Restropi's own Razorpay for plan payments: is it on? ---------- */
function OnlinePlanPay({ open }: { open: boolean }) {
  const [c, setC] = useState<{ online: boolean; test: boolean; webhook: boolean } | null>(null);
  const toast = useToast();
  useEffect(() => {
    if (!open) return;
    fetch("/api/plan-pay", { cache: "no-store" }).then((r) => r.json()).then(setC).catch(() => setC({ online: false, test: false, webhook: false }));
  }, [open]);
  const hook = typeof window === "undefined" ? "" : `${window.location.origin}/api/plan-pay/webhook`;
  if (!c) return null;
  return (
    <div className={clsx("space-y-2 rounded-group p-4", c.online ? "bg-jade-soft" : "bg-surface")}>
      <div className="flex items-center justify-between gap-2">
        <div className="text-[15px] font-semibold">Online plan payments (Razorpay)</div>
        <span className={clsx("rounded-full px-2.5 py-1 text-[12px] font-bold", c.online ? (c.test ? "bg-saffron-soft text-saffron" : "bg-jade text-white") : "bg-sunken text-muted")}>
          {c.online ? (c.test ? "Test mode" : "On") : "Off"}
        </span>
      </div>
      {c.online ? (
        <p className="text-[13.5px] text-ink/80">
          Owners pay right in the app and the plan renews by itself. Payments show in Reports as <b>online</b>.
          {c.test && " Test keys: no real money is taken. Put the live keys in Vercel when you're ready."}
        </p>
      ) : (
        <p className="text-[13.5px] text-muted">Add <b>RAZORPAY_KEY_ID</b> and <b>RAZORPAY_KEY_SECRET</b> in Vercel → Settings → Environment Variables, then redeploy.</p>
      )}
      <div className="border-t border-line/70 pt-2 text-[13px]">
        <div className="font-semibold">Webhook {c.webhook ? "· set ✓" : "· not set yet (recommended)"}</div>
        <p className="text-muted">
          In Razorpay → Webhooks, add this URL with the events <b>payment.captured</b> and <b>order.paid</b>, and put its secret in Vercel as <b>RAZORPAY_WEBHOOK_SECRET</b>. Without it, payments are still checked when the owner comes back and once a day.
        </p>
        <button type="button" className="mt-1.5 w-full truncate rounded-ctl bg-canvas px-3 py-2 text-left font-mono text-[12.5px]" onClick={() => { void navigator.clipboard?.writeText(hook); toast("Webhook URL copied"); }}>
          {hook}
        </button>
      </div>
    </div>
  );
}

/* ---------- add-ons on a restaurant (super admin) ---------- */
/** The add-on prices (loaded once per sheet). */
export function useAddonPrices() {
  const [prices, setPrices] = useState<Partial<Record<string, number>>>({});
  useEffect(() => {
    getPlatformSettings().then((p) => setPrices(p.addonPrices ?? {})).catch(() => {});
  }, []);
  return prices;
}
/** Tick the features this restaurant gets on top of its plan. Ones the plan already has aren't shown. */
export function AddonPicker({ plan, value, onChange, prices, disabled }: { plan: string; value: readonly string[]; onChange: (next: string[]) => void; prices: Partial<Record<string, number>>; disabled?: boolean }) {
  const PLAN_RANK = ["starter", "growth", "pro", "chain"];
  const rank = (x: string) => PLAN_RANK.indexOf(x);
  const list = ADDON_FEATURES.filter((f) => rank(plan) < rank(addonFrom(f).toLowerCase()));
  if (!list.length) return <p className="text-[13.5px] text-muted">This plan already has every feature.</p>;
  return (
    <div className="overflow-hidden rounded-group bg-surface">
      {list.map((f) => {
        const on = value.includes(f);
        const price = prices[f] ?? 0;
        return (
          <div key={f} className="flex items-center justify-between gap-4 border-b border-line/80 px-4 py-2.5 last:border-0">
            <span>
              <span className="block text-[14.5px] font-medium">{addonLabel(f)}</span>
              <span className="block text-[12.5px] text-muted">{price ? `${inr(price)}/month, added to the plan price` : "No price set: free for this restaurant"} · in {addonFrom(f)} and up</span>
            </span>
            <Toggle checked={on} label={addonLabel(f)} onChange={(v) => !disabled && onChange(v ? [...value, f] : value.filter((x) => x !== f))} />
          </div>
        );
      })}
    </div>
  );
}
