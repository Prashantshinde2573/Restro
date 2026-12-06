"use client";

import { L, dateLocale } from "@/lib/i18n";
// Renew, change or restart a plan. When Restropi's Razorpay is set up the owner pays right here and
// the plan renews by itself (the server confirms with Razorpay). Otherwise, or if they prefer, they
// pay by UPI and send it on WhatsApp; the super admin then turns the plan on in /admin.
import clsx from "clsx";
import { Check, CheckCircle2, Lock, MessageCircle, Ticket, X } from "lucide-react";
import { useEffect, useState } from "react";
import { checkPlanCoupon, getPlatformSettings, useCloud, type PlatformSettings } from "@/lib/cloud";
import { createStore } from "@/lib/store";
import { useAccount, useOutlets } from "@/lib/live";
import { CYCLES, cyclePrice, plans, type Cycle, PLAN_GST_RATE } from "@/lib/plans";
import { FEATURES, PLAN_NAME, type Feature } from "@/lib/access";
import { addonsBeyond, addonsCycleTotal, buyable, monthsLeft, type AddonPrices } from "@/lib/addons";
import { inr } from "@/lib/format";
import { Button, Sheet, inputCls } from "./ui";
import { payPlan, planPayConfig, type PlanPayConfig, type PlanPayResult } from "@/lib/plan-pay";
import { UpiPayCard, isValidUpi } from "./upi";

type PlanId = (typeof plans)[number]["id"];
const sheet = createStore<{ open: boolean; plan?: PlanId; addon?: Feature }>({ open: false });
/** Open the plan sheet from anywhere (renew banner, locked screens, settings). `addon`: offer just this feature. */
export const openPlanSheet = (plan?: PlanId, addon?: Feature) => sheet.set({ open: true, plan, addon });


/** WhatsApp link to the Restropi team with a ready-made message. */
export function teamWhatsApp(number: string, text: string) {
  return `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

/** Restropi team's WhatsApp number (loaded once). */
export function usePlatform() {
  const [p, setP] = useState<PlatformSettings | null>(null);
  useEffect(() => {
    let on = true;
    getPlatformSettings().then((x) => on && setP(x)).catch(() => on && setP({ whatsapp: "", upi: "", payee: "" }));
    return () => {
      on = false;
    };
  }, []);
  return p;
}

export function PlanSheet() {
  const { open, plan: wanted, addon: wantedAddon } = sheet.use();
  const account = useAccount();
  const outlets = useOutlets();
  const cloud = useCloud();
  const platform = usePlatform();
  const [plan, setPlan] = useState<PlanId>(account.plan);
  const [cycle, setCycle] = useState<Cycle>("monthly");
  const cyc = CYCLES.find((c) => c.id === cycle)!;
  const [code, setCode] = useState("");
  const [coupon, setCoupon] = useState<{ code: string; kind: "percent" | "flat"; value: number } | null>(null);
  const [codeMsg, setCodeMsg] = useState("");
  const [checking, setChecking] = useState(false);
  const [pay, setPay] = useState<PlanPayConfig | null>(null);
  const [paying, setPaying] = useState(false);
  const [result, setResult] = useState<PlanPayResult | null>(null);
  const [payErr, setPayErr] = useState("");
  const [otherWay, setOtherWay] = useState(false);
  /** add-ons ticked for this plan payment */
  const [picked, setPicked] = useState<Feature[]>([]);
  /** "only": buy just the add-on for the rest of the running plan */
  const [mode, setMode] = useState<"plan" | "only">("plan");
  useEffect(() => { if (open) planPayConfig().then(setPay); }, [open]);

  useEffect(() => {
    if (open) {
      setPlan(wanted ?? account.plan);
      setCoupon(null);
      setCode("");
      setCodeMsg("");
      setResult(null);
      setPayErr("");
      setOtherWay(false);
      setPicked([...new Set([...(account.addons ?? []), ...(wantedAddon ? [wantedAddon] : [])])].filter((f): f is Feature => f in FEATURES));
      setMode(wantedAddon ? "only" : "plan");
    }
  }, [open, wanted, wantedAddon, account.plan]); // eslint-disable-line react-hooks/exhaustive-deps
  // a coupon may only be good for some plans: check again when the plan changes
  useEffect(() => setCoupon(null), [plan]);

  const p = plans.find((x) => x.id === plan)!;
  const count = Math.max(1, outlets.length);
  const each = cyclePrice(p, cycle);
  const prices: AddonPrices = platform?.addonPrices ?? {};
  const mine = account.addons ?? [];
  // add-ons that make sense on the chosen plan: ones it can buy, and ones it already has
  const offer = [...new Set([...buyable(plan, prices), ...addonsBeyond(plan, mine)])];
  const keep = addonsBeyond(plan, picked).filter((f) => offer.includes(f));
  const paidAddons = keep.filter((f) => (prices[f] ?? 0) > 0);
  const addonsPart = addonsCycleTotal(prices, paidAddons, cycle);
  // just one add-on, for the rest of a running paid plan
  const left = monthsLeft(account.renewsAt);
  const onTrial = !!account.trialUntil && new Date(account.trialUntil).getTime() > Date.now();
  const onlyOk = !!wantedAddon && (prices[wantedAddon] ?? 0) > 0 && left > 0 && !onTrial && !mine.includes(wantedAddon) && account.status !== "suspended";
  const only = mode === "only" && onlyOk;
  const onlyPrice = only ? (prices[wantedAddon!] ?? 0) * left : 0;
  const base = only ? onlyPrice : (each ?? 0) + addonsPart; // one price for the restaurant: its outlets are included
  const off = coupon && !only ? Math.min(base, Math.round(coupon.kind === "percent" ? (base * coupon.value) / 100 : coupon.value)) : 0;
  const gst = Math.round((base - off) * PLAN_GST_RATE);
  const total = base - off + gst;
  const custom = !p.monthly;
  const renewing = plan === account.plan;
  const ended = new Date(account.renewsAt).getTime() < Date.now();
  const action = account.status === "suspended" ? "Restart" : renewing ? (ended ? "Restart" : "Renew") : "Change to";
  const online = !!pay?.online && !custom && account.status !== "suspended" && cloud.role === "owner";
  // when the new period ends: a running plan continues from its end date, an ended one starts today
  const startAt = ended ? Date.now() : new Date(account.renewsAt).getTime();
  const runsTill = (() => { const d = new Date(startAt); d.setMonth(d.getMonth() + cyc.months); return d; })();
  const dateText = (d: Date | string) => new Date(d).toLocaleDateString(dateLocale(), { day: "numeric", month: "short", year: "numeric" });
  const payNow = async () => {
    setPaying(true);
    setPayErr("");
    try {
      const r = only
        ? await payPlan({ plan: account.plan, cycle, addon: wantedAddon, description: `Add-on: ${FEATURES[wantedAddon!].label}` })
        : await payPlan({ plan, cycle, coupon: coupon?.code ?? null, addons: keep, description: `${p.name} plan · ${cyc.short}${paidAddons.length ? " + add-ons" : ""}` });
      if (r.status === "cancelled") return;
      if (r.status === "failed") setPayErr(r.message || "The payment didn't go through. No money was taken.");
      else setResult(r);
    } catch (e) {
      setPayErr((e as Error).message);
    } finally {
      setPaying(false);
    }
  };

  const message = [
    only ? `Hi Restropi team, I want the ${FEATURES[wantedAddon!].label} add-on for the rest of my plan (${left} month${left === 1 ? "" : "s"}).` : `Hi Restropi team, I want to ${action.toLowerCase()} ${renewing ? "my" : "the"} ${p.name} plan.`,
    "",
    `Restaurant: ${account.name || "-"}`,
    `Restaurant ID: ${cloud.rid ?? "-"}`,
    `Login: ${cloud.email ?? "-"}`,
    `Current plan: ${PLAN_NAME[account.plan]} (runs until ${new Date(account.renewsAt).toLocaleDateString(dateLocale(), { day: "numeric", month: "short", year: "numeric" })})`,
    `New plan: ${p.name}${custom ? "" : `, ${cyc.short}`}, ${count} outlet${count === 1 ? "" : "s"}`,
    ...(!only && keep.length ? [`Add-ons: ${keep.map((f) => FEATURES[f].label).join(", ")}`] : []),
    ...(coupon ? [`Coupon: ${coupon.code} (−${inr(off)})`] : []),
    ...(custom ? ["Please share the price."] : [`Amount: ${inr(total)}${PLAN_GST_RATE ? " incl. GST" : ""}`, platform?.upi ? "I have paid by UPI. Screenshot attached." : "Please share how to pay."]),
  ].join("\n");

  const apply = async () => {
    if (!code.trim()) return;
    setChecking(true);
    try {
      const c = await checkPlanCoupon(code, plan);
      if (c) {
        setCoupon(c);
        setCodeMsg("");
      } else setCodeMsg(`This code doesn't work for the ${p.name} plan.`);
    } catch {
      setCodeMsg("Could not check the code right now.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={() => sheet.set({ open: false })}
      title={L("{0} plan", action === "Change to" ? "Change" : action)}
      wide
      footer={
        result ? (
          <Button size="lg" className="w-full" onClick={() => window.location.reload()}>{L("Done")}</Button>
        ) : online && !otherWay ? (
          <div className="space-y-2">
            <Button size="lg" className="w-full" disabled={paying} onClick={payNow}>
              <Lock size={16} /> {paying ? L("Opening secure payment…") : L("Pay {0} now", inr(total))}
            </Button>
            {platform?.whatsapp && (
              <button type="button" className="block w-full text-center text-[13px] font-semibold text-muted underline" onClick={() => setOtherWay(true)}>
                {platform.upi ? L("Or pay by UPI and send it on WhatsApp") : L("Or send a request on WhatsApp")}
              </button>
            )}
          </div>
        ) : platform?.whatsapp ? (
          <a href={teamWhatsApp(platform.whatsapp, message)} target="_blank" rel="noreferrer" className="block">
            <Button size="lg" className="w-full !bg-[#25D366] hover:!bg-[#1fb757]">
              <MessageCircle size={18} /> {custom ? L("Ask for a price on WhatsApp") : platform.upi ? L("Paid? Send it on WhatsApp") : L("Send request on WhatsApp")}
            </Button>
          </a>
        ) : (
          <p className="py-1 text-center text-[13.5px] text-muted">
            {platform ? L("The Restropi team hasn't added their WhatsApp number yet. Please call your Restropi contact.") : L("Loading…")}
          </p>
        )
      }
    >
      {result ? (
        <div className="flex flex-col items-center py-8 text-center">
          <CheckCircle2 size={56} className={result.status === "paid" ? "text-jade" : "text-saffron"} />
          <h3 className="mt-3 text-[22px] font-semibold tracking-tight">{result.status === "paid" ? L("Payment received") : L("Payment is being confirmed")}</h3>
          <p className="mt-2 max-w-sm text-[15px] text-muted">
            {result.status === "paid"
              ? <>{L("Your")} {p.name} {L("plan now runs till")} <b className="text-ink">{result.renewsTo ? dateText(result.renewsTo) : dateText(runsTill)}</b>{L(". A receipt is on its way to your email.")}</>
              : result.message || L("Your plan updates by itself as soon as the bank confirms. You can close this.")}
          </p>
        </div>
      ) : (
      <div className="space-y-5">
        {/* 0. just one feature (from a locked screen) or the whole plan */}
        {wantedAddon && (prices[wantedAddon] ?? 0) > 0 && (
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              onClick={() => onlyOk && setMode("only")}
              disabled={!onlyOk}
              className={clsx("rounded-group bg-surface p-3.5 text-left ring-2 transition disabled:opacity-60", only ? "ring-jade" : "ring-transparent hover:ring-line")}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[15px] font-semibold">{L("Only {0}", L(FEATURES[wantedAddon].label))}</span>
                <span className="shrink-0 text-[13.5px] font-semibold tnum">+{L("{0}/mo", inr(prices[wantedAddon] ?? 0))}</span>
              </div>
              <div className="mt-0.5 text-[12.5px] text-muted">
                {onlyOk ? L("Keep your {0} plan, add just this", PLAN_NAME[account.plan]) : onTrial ? L("On a free trial: pick a plan below and tick it there") : L("Renew your plan below and tick it there")}
              </div>
            </button>
            <button onClick={() => setMode("plan")} className={clsx("rounded-group bg-surface p-3.5 text-left ring-2 transition", !only ? "ring-jade" : "ring-transparent hover:ring-line")}>
              <div className="text-[15px] font-semibold">{L("Change or renew the plan")}</div>
              <div className="mt-0.5 text-[12.5px] text-muted">{L("Everything in {0}, or keep this as an add-on", PLAN_NAME[FEATURES[wantedAddon].plan])}</div>
            </button>
          </div>
        )}

        {only ? (
          <>
          <dl className="space-y-1.5 rounded-group bg-surface p-4 text-[14px]">
            <div className="flex justify-between gap-3"><dt className="text-muted">{L(FEATURES[wantedAddon!].label)} · {inr(prices[wantedAddon!] ?? 0)} × {left} {left === 1 ? L("month") : L("months")}</dt><dd className="tnum">{inr(onlyPrice)}</dd></div>
            {PLAN_GST_RATE > 0 && <div className="flex justify-between"><dt className="text-muted">{L("GST")} {Math.round(PLAN_GST_RATE * 100)}%</dt><dd className="tnum">{inr(gst)}</dd></div>}
            <div className="flex justify-between border-t border-line pt-2 text-[17px] font-semibold"><dt>{L("To pay")}</dt><dd className="tnum">{inr(total)}</dd></div>
            <p className="pt-1 text-[12.5px] text-muted">{L("Works till your plan ends on {0}. After that it renews with your plan.", dateText(account.renewsAt))}</p>
          </dl>
          {payErr && <p className="rounded-ctl bg-rose-soft px-3.5 py-2.5 text-[13.5px] font-medium text-rose">{payErr}</p>}
          {(!online || otherWay) && platform?.upi && isValidUpi(platform.upi) && (
            <div className="rounded-group bg-surface p-5">
              <UpiPayCard upi={platform.upi} payee={platform.payee || "Restropi"} amount={total} note={L("Restropi add-on")} size={180} />
            </div>
          )}
          </>
        ) : (
        <>
        {/* 1. plan */}
        <div className="grid gap-2 sm:grid-cols-2">
          {plans.map((x) => (
            <button
              key={x.id}
              onClick={() => setPlan(x.id)}
              className={clsx("rounded-group bg-surface p-3.5 text-left ring-2 transition", plan === x.id ? "ring-jade" : "ring-transparent hover:ring-line")}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[16px] font-semibold">{x.name}</span>
                <span className="text-[13.5px] font-semibold tnum">{x.monthly ? L("{0}/mo", inr(x.monthly)) : L("Custom")}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted">
                {x.outlets}
                {x.id === account.plan && <span className="rounded-full bg-jade-soft px-2 py-0.5 text-[11px] font-semibold text-jade-deep">{L("Current")}</span>}
              </div>
            </button>
          ))}
        </div>

        {!custom && (
          <>
            {/* 2. how long */}
            <div className="grid grid-cols-3 gap-2">
              {CYCLES.map(({ id: c, short }) => (
                <button
                  key={c}
                  onClick={() => setCycle(c)}
                  className={clsx("rounded-ctl px-1 py-3 text-[13px] font-semibold leading-tight", cycle === c ? "bg-ink text-canvas" : "bg-surface text-ink")}
                >
                  {short}
                </button>
              ))}
            </div>

            {/* 2b. add-ons */}
            {offer.length > 0 && (
              <div className="overflow-hidden rounded-group bg-surface">
                <div className="px-4 pt-3 text-[12.5px] font-semibold uppercase tracking-wide text-muted">{L("Add-ons")}</div>
                {offer.map((f) => {
                  const price = prices[f] ?? 0;
                  const free = !price && mine.includes(f);
                  return (
                    <label key={f} className="flex cursor-pointer items-center gap-3 border-b border-line/70 px-4 py-3 last:border-0">
                      <input type="checkbox" className="h-[18px] w-[18px] accent-[#0e7a5f]" disabled={free} checked={free || picked.includes(f)} onChange={(e) => setPicked((x) => (e.target.checked ? [...x, f] : x.filter((y) => y !== f)))} />
                      <span className="flex-1 text-[14.5px]">{L(FEATURES[f].label)}</span>
                      <span className="text-[13.5px] font-semibold tnum text-muted">{free ? L("Free") : `+${L("{0}/mo", inr(price))}`}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {/* 3. coupon */}
            {coupon ? (
              <div className="flex items-center gap-2 rounded-ctl bg-jade-soft px-3 py-2.5 text-[14px] text-jade-deep">
                <Ticket size={16} />
                <span className="flex-1"><b>{coupon.code}</b> · {coupon.kind === "percent" ? L("{0}% off", coupon.value) : L("{0} off", inr(coupon.value))}</span>
                <button aria-label={L("Remove coupon")} onClick={() => setCoupon(null)} className="p-1"><X size={15} /></button>
              </div>
            ) : (
              <div>
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void apply(); }}>
                  <input className={clsx(inputCls, "uppercase placeholder:normal-case")} placeholder={L("Have a coupon code?")} value={code} onChange={(e) => { setCode(e.target.value); setCodeMsg(""); }} aria-label={L("Coupon code")} />
                  <Button type="submit" variant="tinted" className="!h-12 shrink-0" disabled={!code.trim() || checking}>{checking ? "…" : L("Apply")}</Button>
                </form>
                {codeMsg && <p className="mt-1.5 text-[12.5px] text-rose">{codeMsg}</p>}
              </div>
            )}

            {/* 4. total */}
            <dl className="space-y-1.5 rounded-group bg-surface p-4 text-[14px]">
              <div className="flex justify-between"><dt className="text-muted">{p.name} · {cyc.short} · {p.outlets}</dt><dd className="tnum">{inr(each ?? 0)}</dd></div>
              {addonsPart > 0 && <div className="flex justify-between"><dt className="text-muted">{L("Add-ons")} · {paidAddons.map((f) => L(FEATURES[f].label)).join(", ")}</dt><dd className="tnum">{inr(addonsPart)}</dd></div>}
              {off > 0 && <div className="flex justify-between text-jade"><dt>{L("Coupon")} {coupon?.code}</dt><dd className="tnum">−{inr(off)}</dd></div>}
              {PLAN_GST_RATE > 0 && <div className="flex justify-between"><dt className="text-muted">{L("GST")} {Math.round(PLAN_GST_RATE * 100)}%</dt><dd className="tnum">{inr(gst)}</dd></div>}
              <div className="flex justify-between border-t border-line pt-2 text-[17px] font-semibold"><dt>{L("To pay")}</dt><dd className="tnum">{inr(total)}</dd></div>
            </dl>

            {online && (
              <p className="-mt-2 rounded-ctl bg-surface px-3.5 py-2.5 text-[13.5px] text-muted">
                {ended ? L("Starts today") : L("Continues after {0}", dateText(account.renewsAt))} {L("· runs till")} <b className="text-ink">{dateText(runsTill)}</b>
              </p>
            )}
            {payErr && <p className="rounded-ctl bg-rose-soft px-3.5 py-2.5 text-[13.5px] font-medium text-rose">{payErr}</p>}
            {pay?.test && online && !otherWay && <p className="text-center text-[12.5px] font-semibold text-saffron">{L("Test mode: no real money is taken.")}</p>}

            {/* 5. pay (by UPI + WhatsApp, when not paying online) */}
            {(!online || otherWay) && platform?.upi && isValidUpi(platform.upi) ? (
              <div className="rounded-group bg-surface p-5">
                <UpiPayCard upi={platform.upi} payee={platform.payee || "Restropi"} amount={total} note={L("Restropi {0} {1}", p.name, cyc.short)} size={180} />
              </div>
            ) : null}
          </>
        )}
        </>
        )}

        <ol className="space-y-2 text-[13.5px] text-muted">
          {(online && !otherWay
            ? ["Pay securely with UPI, card or netbanking (Razorpay).", "Your plan renews right away — no need to message anyone.", "You get a receipt by email."]
            : custom
            ? ["Send the request on WhatsApp.", "The Restropi team shares the price for your outlets.", "Your plan is turned on as soon as it's paid."]
            : platform?.upi
              ? ["Pay the exact amount with any UPI app.", "Tap the green button and send the payment screenshot on WhatsApp.", "The Restropi team checks it and turns on your plan, usually within the hour."]
              : ["Send the request on WhatsApp.", "The Restropi team shares how to pay.", "Your plan is turned on as soon as it's paid."]
          ).map((t, i) => (
            <li key={t} className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-jade-soft text-[11px] font-bold text-jade-deep">{i + 1}</span>
              {t}
            </li>
          ))}
        </ol>
        <p className="flex items-center gap-1.5 text-[12.5px] text-faint"><Check size={13} /> {L("Your data and settings stay as they are.")}</p>
      </div>
      )}
    </Sheet>
  );
}
