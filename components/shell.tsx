"use client";

import { FESTIVE_RATIO, FESTIVE_TALL, festiveOn, festiveSrc } from "@/lib/festive-logo";
import clsx from "clsx";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, BookOpen, BarChart3, Boxes, ChefHat, ChevronsUpDown, LayoutGrid, Megaphone, MoreHorizontal, ReceiptText, Settings, Sparkles, SquarePlus, UtensilsCrossed, Users, Check, Lock, KeyRound, Plus, History, Gift, Image as ImageIcon, Store, ChevronDown, Wallet, CalendarCheck, Loader2, Printer, PanelLeftClose, PanelLeftOpen, Receipt } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useT, type Lang, type TKey, L } from "@/lib/i18n";
import { FEATURES, PLAN_NAME, featureState, hasAnyPerm, inOutlet, isOwner, onPayroll, outletKinds, routeFor } from "@/lib/access";
import { inKitchen, liveCalls, toAccept, sessionActions, useAccount, useCalls, useCurrentOutlet, useMe, useMembers, useOrders, useOutlets, useStock } from "@/lib/live";
import { cloudConfigured, cloudSignOut, useCloud } from "@/lib/cloud";
import { PosterNotices, usePosterCount } from "./poster-notices";
import { READ_ONLY_BLOCKED, setReadOnly, useReady } from "@/lib/store";
import { useToast } from "./toast";
import { ChangePassword } from "./owner-auth";
import { Avatar, Button, Pill, Sheet } from "./ui";
import { TwoStepCard, TwoStepGate } from "./two-step";
import { ClientOnly } from "./client-only";
import { FullLoader } from "./loader";
import { OrderAlerts } from "./order-alerts";
import { GatewayBooking } from "./gateway-booking";
import { WaAuto } from "./wa-auto";
import { CallAlerts, WaiterCallBar } from "./waiter-calls";
import { CleanAlerts } from "./table-cleaning";
import { TableJanitor } from "./table-janitor";
import { NoticeBell, QuietRow, SoundRow } from "./notifications";
import { HelpButton, HelpSheet } from "./help";
import { LATEST_WHATS_NEW, whatsNewSeen } from "@/lib/whats-new";

/** A new "What's new" entry this phone hasn't opened yet. */
function useNewsUnread() {
  const [unread, setUnread] = useState(false);
  useEffect(() => {
    const check = () => setUnread(!!LATEST_WHATS_NEW && whatsNewSeen() !== LATEST_WHATS_NEW);
    check();
    window.addEventListener("restropi:whatsnew", check);
    return () => window.removeEventListener("restropi:whatsnew", check);
  }, []);
  return unread;
}
import { PlanSheet, openPlanSheet, usePlatform } from "./plan-sheet";
import { inr } from "@/lib/format";
import { PrintAgent } from "./print-agent";
import { PlanNotice, RenewBanner, usePlanStatus, useRenewBadge } from "./plan-reminder";
import { dateIN } from "@/lib/plan-status";
import { useAttendance } from "@/lib/payroll";
import { useTables, withOrders } from "@/lib/tables";

type NavItem = { href: string; key: TKey; icon: typeof Activity; badge?: number };

const groups: { key: TKey; items: NavItem[] }[] = [
  {
    key: "run",
    items: [
      { href: "/app", key: "pulse", icon: Activity },
      { href: "/app/pos", key: "pos", icon: SquarePlus },
      { href: "/app/orders", key: "orders", icon: ReceiptText },
      { href: "/app/tables", key: "tables", icon: LayoutGrid },
      { href: "/app/kitchen", key: "kitchen", icon: ChefHat },
    ],
  },
  {
    key: "manage",
    items: [
      { href: "/app/menu", key: "menu", icon: UtensilsCrossed },
      { href: "/app/inventory", key: "inventory", icon: Boxes },
      { href: "/app/expenses", key: "expenses", icon: Receipt },
      { href: "/app/khata", key: "khata", icon: BookOpen },
      { href: "/app/access", key: "access", icon: KeyRound },
      { href: "/app/payroll", key: "payroll", icon: Wallet },
      { href: "/app/attendance", key: "attendance", icon: CalendarCheck },
      { href: "/app/printers", key: "printers", icon: Printer },
    ],
  },
  {
    key: "grow",
    items: [
      { href: "/app/guests", key: "customers", icon: Users },
      { href: "/app/campaigns", key: "marketing", icon: Megaphone },
      { href: "/app/posters", key: "posters", icon: ImageIcon },
      { href: "/app/insights", key: "insights", icon: Sparkles },
      { href: "/app/reports", key: "reports", icon: BarChart3 },
      { href: "/app/activity", key: "activity", icon: History },
    ],
  },
];

const tabs: NavItem[] = [
  { href: "/app", key: "pulse", icon: Activity },
  { href: "/app/orders", key: "orders", icon: ReceiptText },
  { href: "/app/pos", key: "pos", icon: SquarePlus },
  { href: "/app/tables", key: "tables", icon: LayoutGrid },
];

const isActive = (path: string, href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));

/** Restropi logo for the app. `light` = white letters, for dark backgrounds. Size it with a height class. */
export function Wordmark({ className, light = false, festive = false }: { className?: string; light?: boolean; festive?: boolean }) {
  if (festive && festiveOn())
    return (
      // logo's own box keeps its size; the hat pokes out above it
      <span className={clsx("relative block h-7 select-none", className)} style={{ aspectRatio: FESTIVE_RATIO }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={festiveSrc(light)} alt={L("Restropi")} draggable={false} className="absolute bottom-0 left-0 max-w-none" style={{ height: `${FESTIVE_TALL * 100}%`, width: "auto" }} />
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={light ? "/brand/restropi-logo-light.png" : "/brand/restropi-logo-dark.png"}
      alt={L("Restropi")}
      width={597}
      height={180}
      className={clsx("block h-7 w-auto select-none", className)}
      draggable={false}
    />
  );
}

const langs: { v: Lang; label: string }[] = [
  { v: "en", label: "English" },
  { v: "mr", label: "मराठी" },
  { v: "hi", label: "हिंदी" },
];

type NavState = "ok" | "locked";

/** Which nav items this person sees: outlet type + plan + their own access. */
function useNav() {
  const me = useMe();
  const outlet = useCurrentOutlet();
  const { plan, addons } = useAccount();
  const owner = isOwner(me);
  const ended = usePlanStatus().locked; // plan ended (or paused): old data shows; New order is locked
  const state = (href: string): NavState | null => {
    const v = stateOf(href);
    return v && ended && href === "/app/pos" ? "locked" : v;
  };
  const stateOf = (href: string): NavState | null => {
    const r = routeFor(href);
    if (!r) return "ok"; // home
    if (href === "/app/attendance" && !onPayroll(me)) return null; // the owner, and sub admins the owner doesn't pay through the app
    if (href === "/app/posters") return owner && cloudConfigured ? "ok" : null; // festival posters: the owner only
    if (r.feature) {
      const f = featureState(r.feature, plan, outletKinds(outlet), addons);
      if (f === "type") return null; // not used in this kind of outlet — hidden
      if (f === "plan") return owner ? "locked" : null; // owners see what an upgrade adds
    }
    if (r.perm && r.perm !== "ownerOrSettings" && !owner && !(hasAnyPerm(me, r.perm) && inOutlet(me, outlet.id))) return null;
    return "ok";
  };
  // number bubbles: things waiting for someone in this outlet
  const here = (o?: string) => !o || o === outlet.id;
  const orders = useOrders().filter((o) => here(o.outletId));
  const waiting = orders.filter(toAccept).length; // to accept
  const cooking = orders.map(inKitchen).filter((o) => o.status === "accepted" || o.status === "preparing").length; // in the kitchen (paid ones too)
  const tables = withOrders(useTables(), orders).filter((t) => here(t.outletId));
  const calls = liveCalls(useCalls()).filter((c) => c.status === "open" && here(c.outletId)).length;
  const tableAsks = tables.reduce((n, t) => n + t.parties.filter((p) => p.pendingApproval || p.status === "billing" || p.paymentPending).length, 0);
  const lowStock = useStock().filter((x) => here(x.outletId) && x.par > 0 && x.stock < x.par).length;
  const outletPeople = new Set(useMembers().filter((m) => onPayroll(m) && m.outletIds.includes(outlet.id)).map((m) => m.id));
  const posters = usePosterCount();
  const asks = useAttendance().filter((a) => a.status === "pending" && a.memberId !== me?.id && outletPeople.has(a.memberId)).length;
  const counts: Record<string, number> = {
    "/app/orders": waiting,
    "/app/kitchen": cooking,
    "/app/tables": calls + tableAsks,
    "/app/inventory": lowStock,
    "/app/payroll": asks,
    "/app/posters": posters,
  };
  const badgeOf = (href: string) => counts[href] || undefined;
  const navGroups = groups
    .map((g) => ({ ...g, items: g.items.flatMap((it) => (state(it.href) ? [{ ...it, state: state(it.href)!, badge: badgeOf(it.href) }] : [])) }))
    .filter((g) => g.items.length);
  return { navGroups, state, badgeOf };
}

/** A small red number on an icon (tab bar, More). */
function Bubble({ n, className }: { n: number; className?: string }) {
  return (
    <span className={clsx("absolute", className)}>
      <Count n={n} />
    </span>
  );
}
/** The round red number: the same look everywhere (side menu, tabs, More, Settings). */
function Count({ n }: { n: number }) {
  return (
    <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose px-1 text-[11px] font-bold leading-none text-white tnum" aria-label={L("{0} waiting", n)}>
      {n > 99 ? "99+" : n}
    </span>
  );
}

/** Days left on the plan (or grace period) on a reminder day, for the owner's badge; else null. */
const useRenewDays = useRenewBadge;

function Badge({ n }: { n: number }) {
  return (
    <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose px-1 text-[11px] font-bold text-white tnum" aria-label={L("{0} days left on your plan", n)}>
      {n > 0 ? n : "!"}
    </span>
  );
}

function OutletSwitcher({ compact }: { compact?: boolean }) {
  const account = useAccount();
  const me = useMe();
  const outlets = useOutlets().filter((o) => inOutlet(me, o.id));
  const current = useCurrentOutlet();
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  // another outlet has something waiting (a new order, a payment to confirm, a waiter call): a dot, no sound
  const orders = useOrders();
  const calls = liveCalls(useCalls());
  const waitingIn = (oid: string) =>
    orders.some((o) => o.outletId === oid && (toAccept(o) || (!!o.payClaim && o.status !== "paid"))) ||
    calls.some((c) => c.outletId === oid && c.status === "open");
  const elsewhere = outlets.some((o) => o.id !== current.id && waitingIn(o.id));
  const initials = account.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const [logoBad, setLogoBad] = useState(false);
  const showLogo = !!account.logo && !logoBad;
  return (
    <>
      {compact ? (
        <button
          onClick={() => setOpen(true)}
          disabled={outlets.length < 2 && !isOwner(me)}
          aria-label={L("Outlet: {0}", current.name)}
          className="flex h-[38px] max-w-[160px] items-center gap-2 rounded-full px-3.5 text-[14.5px] font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/10 disabled:hover:bg-transparent"
        >
          <span className="relative shrink-0">
            <Store size={17} strokeWidth={1.9} />
            {elsewhere && <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-saffron ring-2 ring-ink" aria-label={L("Something waiting in another outlet")} />}
          </span>
          <span className="min-w-0 truncate">{current.name || account.name}</span>
          {(outlets.length > 1 || isOwner(me)) && <ChevronDown size={15} className="shrink-0 text-white/80" />}
        </button>
      ) : (
      <button onClick={() => setOpen(true)} disabled={outlets.length < 2 && !isOwner(me)} className="flex w-full items-center gap-3 rounded-ctl px-2 py-2 text-left hover:bg-surface/60 disabled:hover:bg-transparent">
        <span className={clsx("relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[13px] font-bold", showLogo ? "bg-white ring-1 ring-line" : "bg-ink text-canvas")}>
          {showLogo ? (
            // the brand's logo, set by the Restropi team; the initials if there's none or it doesn't load
            // eslint-disable-next-line @next/next/no-img-element
            <img src={account.logo} alt="" className="h-full w-full rounded-[10px] object-contain p-0.5" onError={() => setLogoBad(true)} />
          ) : (
            initials
          )}
          {elsewhere && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-saffron ring-2 ring-canvas" aria-label={L("Something waiting in another outlet")} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold">{account.name}</span>
          <span className="block truncate text-[12px] text-muted">{current.name} · {current.businessType === "cafe" ? L("Café") : L("Restaurant")}</span>
        </span>
        {(outlets.length > 1 || isOwner(me)) && <ChevronsUpDown size={15} className="text-faint" />}
      </button>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title={L("Outlet")}>
        <div className="overflow-hidden rounded-group bg-surface">
          {outlets.map((o) => (
            <button
              key={o.id}
              onClick={() => {
                sessionActions.setOutlet(o.id);
                setOpen(false);
              }}
              className="flex w-full items-center justify-between gap-3 border-b border-line/80 px-4 py-3.5 text-left last:border-0"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium">{o.name}</span>
                <span className="block text-[12.5px] text-muted">{o.businessType === "cafe" ? L("Café") : L("Restaurant")}</span>
              </span>
              {o.id !== current.id && waitingIn(o.id) && <span className="rounded-full bg-saffron-soft px-2 py-0.5 text-[12px] font-semibold text-saffron">{L("Waiting")}</span>}
              {o.id === current.id && <Check size={18} className="text-jade" />}
            </button>
          ))}
        </div>
        {isOwner(me) && (
          <Link href="/app/access" className="mt-3 flex items-center gap-2 px-1 text-[14px] font-semibold text-jade">
            <Plus size={16} /> {L("Add or edit outlets")}</Link>
        )}
      </Sheet>
    </>
  );
}

/** Signed-in person: profile, change password, sign out. */
function MeButton({ compact }: { compact?: boolean }) {
  const me = useMe();
  const { lang, setLang } = useT();
  const cloud = useCloud();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState(false);
  if (!me) return null;
  return (
    <>
      <button onClick={() => setOpen(true)} className={clsx("flex items-center gap-2.5 rounded-[10px] text-left", compact ? "" : "w-full px-2 py-1.5 hover:bg-surface/60")} aria-label={L("Signed in as")}>
        <Avatar name={me.name} hue={me.hue} photo={me.photo} size={compact ? 32 : 30} />
        {!compact && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-semibold">{me.name}</span>
            <span className="block truncate text-[12px] text-muted">{me.role === "owner" ? L("Owner · admin") : me.role === "subadmin" ? L("Sub admin · {0}", me.title) : me.title}</span>
          </span>
        )}
      </button>
      <Sheet open={open} onClose={() => { setOpen(false); setPw(false); }} title={pw ? L("Change password") : L("Signed in as")}>
        {pw ? (
          <ChangePassword title="" onDone={() => { setPw(false); setOpen(false); }} />
        ) : (
          <>
            <div className="flex items-center gap-3 rounded-group bg-surface p-4">
              <Avatar name={me.name} hue={me.hue} photo={me.photo} size={40} />
              <div className="min-w-0">
                <div className="text-[15px] font-semibold">{me.name}</div>
                <div className="truncate text-[13px] text-muted">{me.role === "owner" ? L("Owner · {0}", cloud.email ?? "") : me.title}</div>
              </div>
            </div>
            <div className="mt-3 flex gap-1 rounded-ctl bg-sunken p-1" role="radiogroup" aria-label={L("Language")}>
              {langs.map((l) => (
                <button key={l.v} role="radio" aria-checked={lang === l.v} onClick={() => setLang(l.v)} className={clsx("flex-1 rounded-[9px] py-2 text-[14px] font-semibold", lang === l.v ? "bg-surface shadow-float" : "text-muted")}>
                  {L(l.label)}
                </button>
              ))}
            </div>
            <div className="mt-3"><QuietRow /><SoundRow /></div>
            {cloud.role === "owner" && (
              <button onClick={() => setPw(true)} className="mt-3 flex w-full items-center gap-2 rounded-group bg-surface px-4 py-3 text-left text-[15px] font-medium">
                <KeyRound size={17} className="text-jade" /> {L("Change password")}</button>
            )}
            {cloud.role === "owner" && <div className="mt-3"><TwoStepCard /></div>}
            <button
              onClick={async () => {
                setOpen(false);
                await cloudSignOut();
                window.location.href = "/login";
              }}
              className="mt-4 block w-full text-center text-[14px] font-semibold text-rose"
            >
              {L("Sign out")}</button>
          </>
        )}
      </Sheet>
    </>
  );
}

const SIDEBAR_KEY = "restropi.sidebar";
/** Desktop sidebar: full, or folded to icons (the choice is kept on this computer). */
function Sidebar() {
  const path = usePathname();
  const [folded, setFolded] = useState(false);
  useEffect(() => {
    try { setFolded(localStorage.getItem(SIDEBAR_KEY) === "folded"); } catch {}
  }, []);
  const fold = (v: boolean) => {
    setFolded(v);
    try { localStorage.setItem(SIDEBAR_KEY, v ? "folded" : "open"); } catch {}
  };
  const router = useRouter();
  const { t } = useT();
  const newsUnread = useNewsUnread();
  const { navGroups } = useNav();
  // Load every page in the menu ahead of time (the lower ones are out of view, so Next.js
  // didn't fetch them), and show at once that a tap was taken while a page opens.
  const hrefs = navGroups.flatMap((g) => g.items.map((i) => i.href)).join("|");
  useEffect(() => {
    const id = window.setTimeout(() => hrefs.split("|").forEach((h) => h && router.prefetch(h)), 1200);
    return () => window.clearTimeout(id);
  }, [hrefs, router]);
  const [opening, setOpening] = useState<string | null>(null);
  useEffect(() => setOpening(null), [path]);
  const navRef = useRef<HTMLElement>(null);
  const [more, setMore] = useState(false);
  const checkMore = () => {
    const el = navRef.current;
    setMore(!!el && el.scrollHeight - el.scrollTop - el.clientHeight > 8);
  };
  useEffect(() => {
    checkMore();
    window.addEventListener("resize", checkMore);
    return () => window.removeEventListener("resize", checkMore);
  }, [hrefs]); // eslint-disable-line react-hooks/exhaustive-deps
  const renew = useRenewDays();
  // the browser tab shows how many orders and waiter calls are waiting: "(2) Restropi"
  const urgent = navGroups.flatMap((g) => g.items).filter((i) => i.state === "ok" && (i.href === "/app/orders" || i.href === "/app/tables")).reduce((n, i) => n + (i.badge ?? 0), 0);
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\+?\)\s*/, "");
    document.title = urgent ? `(${urgent > 99 ? "99+" : urgent}) ${base}` : base;
  }, [urgent, path]);
  return (
    <aside className={clsx("sticky top-0 hidden h-dvh shrink-0 flex-col py-5 transition-[width] duration-200 lg:flex", folded ? "w-[68px] px-2" : "w-[244px] px-3")}>
      {folded ? (
        <div className="flex flex-col items-center gap-2 pb-4">
          <button onClick={() => fold(false)} title={L("Open sidebar")} aria-label={L("Open sidebar")} className="flex h-9 w-9 items-center justify-center rounded-[10px] text-muted hover:bg-surface/60 hover:text-ink"><PanelLeftOpen size={19} /></button>
          <NoticeBell />
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between pb-4 pl-2">
            <Link href="/app">
              <Wordmark festive className="h-[26px]" />
            </Link>
            <div className="flex items-center gap-1">
              <HelpButton />
              <NoticeBell />
              <button onClick={() => fold(true)} title={L("Close sidebar")} aria-label={L("Close sidebar")} className="flex h-8 w-7 items-center justify-center rounded-full text-muted hover:bg-surface/60 hover:text-ink"><PanelLeftClose size={17} /></button>
            </div>
          </div>
          <OutletSwitcher />
        </>
      )}
      <div className="relative mt-3 flex min-h-0 flex-1 flex-col">
      <nav ref={navRef} onScroll={checkMore} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto [scrollbar-width:thin]">
        {navGroups.map((g) => (
          <div key={g.key}>
            {folded ? <div className="mx-3 mb-1 border-t border-line/70" /> : <div className="px-3 pb-1 text-[12px] font-medium text-faint">{t(g.key)}</div>}
            {g.items.map((it) => {
              const active = isActive(path, it.href);
              const Icon = it.icon;
              return (
                <Link
                  key={it.href}
                  href={it.href}
                  onClick={() => { if (!active) setOpening(it.href); }}
                  title={folded ? t(it.key) : undefined}
                  className={clsx(
                    "relative flex items-center gap-3 rounded-[10px] py-[6px] text-[14.5px] font-medium transition-colors",
                    folded ? "justify-center px-0 py-2" : "px-3",
                    active ? "bg-surface text-ink shadow-float" : "text-muted hover:bg-surface/60 hover:text-ink",
                    it.state === "locked" && "opacity-60",
                  )}
                >
                  <Icon size={18} strokeWidth={active ? 2.2 : 1.8} className={active ? "text-jade" : undefined} />
                  {folded ? (
                    it.badge && it.state !== "locked" ? <span className="absolute right-2 top-1 h-2 w-2 rounded-full bg-rose" /> : null
                  ) : (
                  <>
                  <span className="flex-1">{t(it.key)}</span>
                  {opening === it.href ? <Loader2 size={15} className="animate-spin text-jade" /> : it.state === "locked" ? <Lock size={13} className="text-faint" /> : it.badge ? <Count n={it.badge} /> : null}
                  </>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      {/* more items below on a short laptop screen: a fade and a hint, never a half-cut row */}
      {more && !folded && (
        <button
          type="button"
          onClick={() => navRef.current?.scrollBy({ top: 200, behavior: "smooth" })}
          className="pointer-events-auto absolute inset-x-0 bottom-0 flex h-10 items-end justify-center bg-gradient-to-t from-sunken via-sunken/90 to-transparent pb-1 text-[12px] font-semibold text-muted"
        >
          {L("More ↓")}</button>
      )}
      </div>
      <div className="mt-3 space-y-1 border-t border-line pt-3">
        <Link
          href="/app/whats-new"
          title={folded ? t("whatsNew") : undefined}
          className={clsx(
            "relative flex items-center gap-3 rounded-[10px] py-2 text-[14.5px] font-medium", folded ? "justify-center px-0" : "px-3",
            path.startsWith("/app/whats-new") ? "bg-surface shadow-float" : "text-muted hover:bg-surface/60 hover:text-ink",
          )}
        >
          <Gift size={18} strokeWidth={1.8} />
          {!folded && <span className="flex-1">{t("whatsNew")}</span>}
          {newsUnread && <span className={clsx("h-2 w-2 rounded-full bg-rose", folded && "absolute right-2 top-1.5")} aria-label={L("New")} />}
        </Link>
        <Link
          href="/app/settings"
          title={folded ? t("settings") : undefined}
          className={clsx(
            "relative flex items-center gap-3 rounded-[10px] py-2 text-[14.5px] font-medium", folded ? "justify-center px-0" : "px-3",
            path.startsWith("/app/settings") ? "bg-surface shadow-float" : "text-muted hover:bg-surface/60 hover:text-ink",
          )}
        >
          <Settings size={18} strokeWidth={1.8} />
          {!folded && <span className="flex-1">{t("settings")}</span>}
          {renew !== null && !folded && <Badge n={renew} />}
        </Link>
        {!folded && <MeButton />}
      </div>
    </aside>
  );
}

function TabBar() {
  const path = usePathname();
  const { t, lang, setLang } = useT();
  const newsUnread = useNewsUnread();
  const [more, setMore] = useState(false);
  const { navGroups, state, badgeOf } = useNav();
  const renew = useRenewDays();
  // The bottom bar shows what this person actually uses: the usual four first (Pulse, Orders,
  // New order, Tables); places they can't open make room for the next important one they can
  // (a chef with only the kitchen gets Kitchen here, not hidden under More).
  const allItems = groups.flatMap((g) => g.items);
  const backups = ["/app/kitchen", "/app/attendance", "/app/menu", "/app/inventory", "/app/guests", "/app/payroll", "/app/reports"]
    .map((h) => allItems.find((i) => i.href === h))
    .filter((i): i is NavItem => !!i);
  const planEnded = usePlanStatus().locked;
  const myTabs = [...tabs, ...backups].filter((tb) => state(tb.href) === "ok" || (planEnded && state(tb.href) === "locked")).slice(0, 4);
  const moreItems = [...navGroups.flatMap((g) => g.items), { href: "/app/settings", key: "settings" as TKey, icon: Settings, state: "ok" as NavState }, { href: "/app/whats-new", key: "whatsNew" as TKey, icon: Gift, state: "ok" as NavState }].filter(
    (i) => !myTabs.some((tb) => tb.href === i.href),
  );
  const moreActive = moreItems.some((i) => isActive(path, i.href));
  const moreCount = moreItems.reduce((n, i) => n + (i.state === "ok" ? badgeOf(i.href) ?? 0 : 0), 0);
  // a link in "More" was tapped: close it once the new page is showing
  useEffect(() => setMore(false), [path]);
  // the kitchen screen is dark: the tab bar goes dark with it (no bright strip under the tickets)
  const dark = path.startsWith("/app/kitchen");
  return (
    <>
      <nav className={clsx("pb-safe fixed inset-x-0 bottom-0 z-40 border-t backdrop-blur-xl lg:hidden", dark ? "border-white/10 bg-[#0a0a0a]/90" : "border-line/70 bg-canvas/85")}>
        <div className="mx-auto flex max-w-lg">
          {myTabs.map((it) => {
            const active = isActive(path, it.href);
            const Icon = it.icon;
            return (
              <Link key={it.href} href={it.href} className="relative flex flex-1 flex-col items-center gap-0.5 pb-1.5 pt-2">
                <Icon size={23} strokeWidth={active ? 2.2 : 1.7} className={active ? "text-jade" : dark ? "text-white/55" : "text-faint"} />
                {planEnded && it.href === "/app/pos" ? <Lock size={11} className="absolute right-[calc(50%-18px)] top-1.5 text-faint" /> : !!badgeOf(it.href) && <Bubble n={badgeOf(it.href)!} className="right-[calc(50%-20px)] top-1" />}
                <span className={clsx("text-[10.5px] font-medium", active ? "text-jade" : dark ? "text-white/55" : "text-faint")}>{t(it.key)}</span>
              </Link>
            );
          })}
          <button onClick={() => setMore(true)} className="relative flex flex-1 flex-col items-center gap-0.5 pb-1.5 pt-2">
            <MoreHorizontal size={23} strokeWidth={moreActive ? 2.2 : 1.7} className={moreActive ? "text-jade" : dark ? "text-white/55" : "text-faint"} />
            <span className={clsx("text-[10.5px] font-medium", moreActive ? "text-jade" : dark ? "text-white/55" : "text-faint")}>{t("more")}</span>
            {renew !== null ? (
              <span className="absolute right-[calc(50%-20px)] top-1"><Badge n={renew} /></span>
            ) : moreCount > 0 ? (
              <Bubble n={moreCount} className="right-[calc(50%-20px)] top-1" />
            ) : newsUnread ? (
              <span className="absolute right-[calc(50%-14px)] top-1.5 h-2 w-2 rounded-full bg-rose" aria-label={L("New")} />
            ) : null}
          </button>
        </div>
      </nav>
      <Sheet open={more} onClose={() => setMore(false)} title={t("more")}>
        <div className="mb-4 space-y-1">
          <OutletSwitcher />
          <MeButton />
        </div>
        <div className="grid grid-cols-3 gap-2">
          {moreItems.map((it) => {
            const Icon = it.icon;
            return (
              <Link
                key={it.href}
                href={it.href}
                onClick={() => { if (isActive(path, it.href)) setMore(false); }}
                className={clsx("relative flex flex-col items-center gap-2 rounded-group bg-surface px-2 py-4 active:scale-[.97]", it.state === "locked" && "opacity-60")}
              >
                <Icon size={22} className="text-jade" />
                <span className="text-center text-[13px] font-medium">{t(it.key)}</span>
                {it.state === "locked" && <Lock size={12} className="absolute right-2.5 top-2.5 text-faint" />}
                {it.href === "/app/settings" && renew !== null && <span className="absolute right-2 top-2"><Badge n={renew} /></span>}
                {it.state === "ok" && !!badgeOf(it.href) && <Bubble n={badgeOf(it.href)!} className="right-2 top-2" />}
                {it.href === "/app/whats-new" && newsUnread && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-rose" aria-label={L("New")} />}
              </Link>
            );
          })}
        </div>
        <div className="mt-5 flex gap-1 rounded-ctl bg-sunken p-1">
          {langs.map((l) => (
            <button
              key={l.v}
              onClick={() => setLang(l.v)}
              className={clsx("flex-1 rounded-[9px] py-2 text-[14px] font-semibold", lang === l.v ? "bg-surface shadow-float" : "text-muted")}
            >
              {L(l.label)}
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}

/** Blocks a screen the plan, outlet type or person's access doesn't allow. */
function RouteGate({ children }: { children: ReactNode }) {
  const path = usePathname();
  const me = useMe();
  const outlet = useCurrentOutlet();
  const { plan, addons } = useAccount();
  const r = routeFor(path);
  const membersReady = useReady("members");
  const ended = usePlanStatus();
  const account = useAccount();
  const platform = usePlatform();
  // the plan ended (or was paused): old data still shows; a new order can't be taken
  if (ended.locked && path.startsWith("/app/pos")) {
    const paused = account.status === "suspended";
    return (
      <div className="flex min-h-[70dvh] flex-col items-center justify-center px-6 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-soft text-rose"><Lock size={24} /></span>
        <h1 className="mt-4 text-[22px] font-semibold">{paused ? L("Your account is paused") : L("Your plan has ended")}</h1>
        <p className="mt-1 max-w-sm text-[15px] text-muted">{L("New orders are off until the plan is renewed. Your old data is safe and you can still see it.")}</p>
        {isOwner(me) ? <Button className="mt-5" onClick={() => openPlanSheet()}>{L("Renew plan")}</Button> : <Pill tone="neutral" className="mt-4">{L("Please ask the owner to renew.")}</Pill>}
      </div>
    );
  }
  if (!r) return <>{children}</>;
  // who you are isn't known for a moment after opening: wait, don't say "No access"
  if (!me && !membersReady) return <FullLoader />;
  const f = r.feature ? featureState(r.feature, plan, outletKinds(outlet), addons) : "ok";
  const allowed = isOwner(me) || (r.perm && r.perm !== "ownerOrSettings" ? hasAnyPerm(me, r.perm) && inOutlet(me, outlet.id) : true);
  if (f === "ok" && allowed) return <>{children}</>;
  const need = r.feature ? FEATURES[r.feature] : null;
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center px-6 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-sunken text-muted"><Lock size={24} /></span>
      {f === "type" ? (
        <>
          <h1 className="mt-4 text-[22px] font-semibold">{outlet.businessType === "cafe" ? L("Not on for counter service") : L("Not on for table service")}</h1>
          <p className="mt-1 max-w-sm text-[15px] text-muted">
            {outlet.name} {L("is set up for")} {outlet.businessType === "cafe" ? L("counter orders only") : L("table service only")}{L(", so")} {need?.label.toLowerCase()} {L("is off here.")}{isOwner(me) && <> {L("To use both, turn on")} <Link href="/app/settings" className="font-semibold text-jade">{outlet.businessType === "cafe" ? L("“Also serve at tables”") : L("“Also take counter orders”")}</Link> {L("in Settings → Ordering.")}</>}
          </p>
        </>
      ) : !allowed ? (
        <>
          <h1 className="mt-4 text-[22px] font-semibold">{L("No access")}</h1>
          <p className="mt-1 max-w-sm text-[15px] text-muted">{L("Ask your admin to give you access to this.")}</p>
        </>
      ) : (
        <>
          <h1 className="mt-4 text-[22px] font-semibold">{L(need?.label)}</h1>
          <p className="mt-1 max-w-sm text-[15px] text-muted">{L("Part of the")} {PLAN_NAME[need!.plan]} {L("plan. You're on")} {PLAN_NAME[plan]}.</p>
          {isOwner(me) && (
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Button onClick={() => openPlanSheet(need!.plan)}>{L("Upgrade to")} {PLAN_NAME[need!.plan]}</Button>
              {r.feature && (platform?.addonPrices?.[r.feature] ?? 0) > 0 && (
                <Button variant="tinted" onClick={() => openPlanSheet(undefined, r.feature)}>{L("Only this · {0}/mo", inr(platform!.addonPrices![r.feature]!))}</Button>
              )}
            </div>
          )}
          {!isOwner(me) && <Pill tone="neutral" className="mt-4">{L("Ask your owner to upgrade")}</Pill>}
        </>
      )}
    </div>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-6 text-center">
      <Wordmark className="mb-8 h-8" />
      <div className="max-w-sm">{children}</div>
    </div>
  );
}

export function Spinner() {
  return (
    <FullLoader />
  );
}

const signOutAndLeave = async () => {
  await cloudSignOut();
  window.location.href = "/login";
};

/** Only signed-in owner/staff get past here (an ended plan still opens: every screen shows a lock). */
function AuthGate({ children }: { children: ReactNode }) {
  const cloud = useCloud();
  const me = useMe();
  const router = useRouter();
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setWaited(true), 8000);
    return () => window.clearTimeout(id);
  }, []);
  useEffect(() => {
    if (cloud.status === "signedOut" || (cloud.status === "ready" && cloud.role === "guest")) router.replace("/login");
    else if (cloud.status === "ready" && cloud.role === "superadmin") router.replace("/admin");
    else if (cloud.status === "ready" && cloud.mustChangePassword) router.replace("/login");
  }, [cloud, router]);

  if (cloud.status === "off") {
    return (
      <Centered>
        <h1 className="text-[22px] font-semibold">{L("Setup needed")}</h1>
        <p className="mt-2 text-[15px] text-muted">{L("Add the Supabase URL and publishable key to")} <code>{L(".env.local")}</code>{L(", then restart the app.")}</p>
      </Centered>
    );
  }
  if (cloud.status === "needsMfa") return <TwoStepGate mode={cloud.mfa ?? "verify"} email={cloud.email} who={cloud.role === "superadmin" ? "superadmin" : "owner"} />;
  if (cloud.status === "needsOnboarding") {
    return (
      <Centered>
        <h1 className="text-[22px] font-semibold">{L("No restaurant on this login")}</h1>
        <p className="mt-2 text-[15px] text-muted">{cloud.email} {L("isn't linked to a restaurant. Ask Restropi support to set up your restaurant.")}</p>
        <Button variant="plain" className="mt-6 !bg-sunken" onClick={signOutAndLeave}>{L("Sign out")}</Button>
      </Centered>
    );
  }
  if (cloud.status !== "ready" || (cloud.role !== "owner" && cloud.role !== "staff") || cloud.mustChangePassword || !me) {
    // signed in but the person record isn't there (removed from the team)
    if (cloud.status === "ready" && cloud.role === "staff" && waited && !me) {
      return (
        <Centered>
          <h1 className="text-[22px] font-semibold">{L("No access")}</h1>
          <p className="mt-2 text-[15px] text-muted">{L("Your access was turned off. Ask your manager.")}</p>
          <Button variant="plain" className="mt-6 !bg-sunken" onClick={signOutAndLeave}>{L("Sign out")}</Button>
        </Centered>
      );
    }
    return <Spinner />;
  }
  return <>{children}</>;
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <ClientOnly fallback={null}>
      <AuthGate>
        <AppFrame>{children}</AppFrame>
      </AuthGate>
    </ClientOnly>
  );
}

/** Phone only: app name in the middle (like Instagram), outlet on the left, you on the right. */
function MobileTopBar() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <div className={clsx("pt-safe sticky top-0 z-30 bg-[#0a0a0a] transition-shadow lg:hidden", scrolled && "shadow-[0_10px_24px_-12px_rgb(0_0_0/.55)]")}>
      {/* dark bar, edge to edge: logo on the left; outlet, alerts and you on the right */}
      <div className="flex h-[54px] items-center gap-2 pl-4 pr-2 text-white">
        <Link href="/app" aria-label={L("Restropi home")} className="mr-auto shrink-0">
          <Wordmark light festive className="h-[26px]" />
        </Link>
        <OutletSwitcher compact />
        <NoticeBell dark />
        <MeButton compact />
      </div>
    </div>
  );
}

/** Festival posters: the bell note and the number, for the owner only. */
function OwnerPosterNotices() {
  return <PosterNotices on={isOwner(useMe())} />;
}

function AppFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh lg:bg-sunken">
      <ClientOnly fallback={<div className="hidden w-[244px] shrink-0 lg:block" />}>
        <Sidebar />
      </ClientOnly>
      <main className="min-w-0 flex-1 lg:py-3 lg:pr-3">
        <div className="min-h-dvh lg:min-h-[calc(100dvh-24px)] lg:rounded-[28px] lg:bg-canvas">
          <ClientOnly>
            <MobileTopBar />
            <div aria-hidden className="h-3 lg:hidden" />
            <PlanEndedBar />
            <RenewBanner />
            <PlanNotice />
            <RouteGate>{children}</RouteGate>
            <PlanSheet />
            <HelpSheet />
            <LiveHelpers />
          </ClientOnly>
        </div>
      </main>
      <ClientOnly fallback={null}>
        <TabBar />
      </ClientOnly>
    </div>
  );
}

/** Order alerts, printing, WhatsApp and table helpers: only while the plan is on. */
function LiveHelpers() {
  if (usePlanStatus().locked) return null;
  return (
    <>
      <OrderAlerts />
      <PrintAgent />
      <GatewayBooking />
      <WaAuto />
      <CallAlerts />
      <CleanAlerts />
      <TableJanitor />
      <WaiterCallBar />
      <OwnerPosterNotices />
    </>
  );
}

/** Top of every screen when the plan has ended (or the account is paused). */
function PlanEndedBar() {
  const st = usePlanStatus();
  const account = useAccount();
  const me = useMe();
  const toast = useToast();
  // nothing new is saved while the plan is off; say so when someone tries
  setReadOnly(st.locked);
  useEffect(() => {
    setReadOnly(st.locked);
    if (!st.locked) return;
    let last = 0;
    const f = () => {
      if (Date.now() - last < 2500) return;
      last = Date.now();
      // after the screen's own message ("Saved"…), so this one is what stays on screen
      window.setTimeout(() => toast(L("Plan ended · renew to make changes")), 60);
    };
    window.addEventListener(READ_ONLY_BLOCKED, f);
    return () => window.removeEventListener(READ_ONLY_BLOCKED, f);
  }, [st.locked, toast]);
  if (!st.locked) return null;
  const paused = account.status === "suspended";
  return (
    <div role="alert" className="mx-3 mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-group bg-rose px-4 py-3 text-white lg:mx-6 lg:mt-3">
      <Lock size={17} className="shrink-0" />
      <p className="min-w-0 flex-1 text-[14px] leading-snug">
        <b>{paused ? L("Your account is paused.") : L("Your plan has ended.")}</b>{" "}
        {!paused && <span className="text-white/85">{L("Ended on {0}.", dateIN(account.graceUntil && new Date(account.graceUntil) > new Date(account.renewsAt) ? account.graceUntil : account.renewsAt))} </span>}
        <span className="text-white/85">{L("You can see your old data. New orders and changes are off until it's renewed.")}</span>
      </p>
      {isOwner(me) ? (
        <button onClick={() => openPlanSheet()} className="h-9 shrink-0 rounded-full bg-white px-4 text-[13.5px] font-semibold text-rose">{L("Renew plan")}</button>
      ) : (
        <span className="text-[13px] text-white/85">{L("Ask the owner to renew.")}</span>
      )}
    </div>
  );
}

/** Kept for old imports: the phone top bar now shows who is signed in. */
export function UserChip() {
  return null;
}
