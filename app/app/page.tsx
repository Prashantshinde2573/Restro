"use client";

import { L, dateLocale } from "@/lib/i18n";
import clsx from "clsx";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, Banknote, BookOpen, Check, Smartphone, ChefHat, History, ShoppingBasket, LayoutGrid, Globe2, SquarePlus, ReceiptText, CalendarDays, MapPin } from "lucide-react";
import { hasPerm, hasTables, isOwner } from "@/lib/access";
import { inKitchen, toAccept, useCan, useCurrentOutlet, useFeature, useMe, useMembers, useMenu, useOrders, useOutletOrders, useOutlets } from "@/lib/live";
import { Group, Page, PageHeader, Pill, Ring, Row } from "@/components/ui";
import { BarChart, TrendChart } from "@/components/charts";
import { UserChip } from "@/components/shell";
import { DAY_MS, between, byChannel, byDay, byHour, byMethod, change, inOutlet, paid, startOfDay, topDishes, totals } from "@/lib/stats";
import { useCashFloats, useExpenses } from "@/lib/expenses";
import { useKhataEntries } from "@/lib/khata";
import { dayKey, drawerOf, openingFor, staffCashOut } from "@/lib/expenses-math";
import { usePayEntries } from "@/lib/payroll";
import { isShared, useLiveTables, useTables } from "@/lib/tables";
import { inr, minutesSince } from "@/lib/format";
import { NeedsYou } from "@/components/notifications";

/** Staff without reports see a simple start screen with only their own tools. */
function StaffHome() {
  const me = useMe();
  const activityOn = useFeature("activity") === "ok"; // Growth and up
  const outlet = useCurrentOutlet();
  // live counts on the tiles, so the start screen says what needs doing
  const live = useOutletOrders().map(inKitchen).filter((o) => o.status !== "paid" && o.status !== "cancelled");
  const ready = live.filter((o) => o.status === "ready").length;
  const cooking = live.filter((o) => o.status === "accepted" || o.status === "preparing").length;
  const tablesHere = useTables();
  const billAsks = tablesHere.reduce((n, t) => n + t.parties.filter((p) => p.status === "billing" || p.paymentPending).length, 0);
  const busy = tablesHere.filter((t) => t.parties.length).length;
  const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const links = [
    { href: "/app/pos", label: "New order", perm: "pos" as const, icon: SquarePlus },
    { href: "/app/orders", label: "Orders", perm: "orders" as const, icon: ReceiptText, note: live.length ? `${plural(live.length, "open")}${ready ? ` · ${ready} ready to serve` : ""}` : "", hot: ready > 0 },
    { href: "/app/tables", label: "Tables", perm: "tables" as const, icon: LayoutGrid, restaurantOnly: true, note: busy ? `${busy} busy${billAsks ? ` · ${plural(billAsks, "bill")} asked` : ""}` : "", hot: billAsks > 0 },
    { href: "/app/kitchen", label: "Kitchen", perm: "kitchen" as const, icon: ChefHat, note: cooking ? `${cooking} cooking` : "" },
    { href: "/app/inventory", label: "Stock", perm: "stock" as const, icon: ShoppingBasket },
    ...(activityOn ? [{ href: "/app/activity", label: "Activity", perm: "activity" as const, icon: History }] : []),
  ].filter((l) => hasPerm(me, l.perm) && !(l.restaurantOnly && !hasTables(outlet)));
  return (
    <>
      <PageHeader title={L("Hi, {0}", me?.name.split(" ")[0] ?? "")} subtitle={outlet.name} actions={<UserChip />} />
      <Page className="space-y-4">
        <NeedsYou />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="flex flex-col gap-3 rounded-group bg-surface p-5 hover:shadow-float">
              <l.icon size={24} className="text-jade" />
              <span>
                <span className="block text-[16px] font-semibold">{L(l.label)}</span>
                {"note" in l && l.note ? <span className={clsx("mt-0.5 block text-[13px] font-medium", "hot" in l && l.hot ? "text-saffron" : "text-muted")}>{L(l.note)}</span> : null}
              </span>
            </Link>
          ))}
        </div>
      </Page>
    </>
  );
}

export default function PulsePage() {
  const me = useMe();
  const canReports = useCan("reports");
  if (!isOwner(me) && !canReports) return <StaffHome />;
  return <OwnerHome />;
}

function OwnerHome() {
  const me = useMe();
  const outlet = useCurrentOutlet();
  const cafe = !hasTables(outlet); // counter only
  const pulseOn = useFeature("pulse") === "ok";
  const tables = useLiveTables();
  const menu = useMenu();
  const members = useMembers();
  const orders = inOutlet(useOrders(), outlet.id);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const today0 = startOfDay(now);
  const lastWeek0 = today0 - 7 * DAY_MS;
  const today = totals(between(orders, today0, today0 + DAY_MS));
  // today's money: how it came in, what went out, and what should be in the drawer
  const todayKey = dayKey(now);
  const money = byMethod(paid(between(orders, today0, today0 + DAY_MS)));
  const canSpend = useCan("expenses");
  const khataFeature = useFeature("khata");
  const canCharge = useCan("charge");
  const showKhata = khataFeature === "ok" && canCharge;
  const spendsToday = useExpenses().filter((e) => e.kind === "daily" && e.outletId === outlet.id && e.date === todayKey);
  const spentToday = spendsToday.reduce((a, e) => a + e.amount, 0);
  const spentCashToday = spendsToday.filter((e) => e.mode === "cash").reduce((a, e) => a + e.amount, 0);
  const openingToday = openingFor(useCashFloats(), outlet.id, todayKey);
  const khataToday = useKhataEntries().filter((e) => e.outletId === outlet.id && e.date === todayKey);
  const khataCashToday = khataToday.filter((e) => e.kind === "payment" && e.mode === "cash").reduce((a, e) => a + e.amount, 0);
  const khataPaidToday = khataToday.filter((e) => e.kind === "payment").reduce((a, e) => a + e.amount, 0);
  const payrollFeature = useFeature("payroll");
  const canPayroll = useCan("payroll");
  const payEntries = usePayEntries();
  const teamAll = useMembers();
  const outletCount = useOutlets().length;
  const paidOutToday = payrollFeature === "ok" && canPayroll ? staffCashOut(payEntries, teamAll, outlet.id, outletCount, todayKey) : 0;
  const drawerToday = drawerOf({ opening: openingToday, cashSales: money.cash, otherIn: khataCashToday, cashExpenses: spentCashToday, paidOut: paidOutToday });
  // same weekday last week, up to the same time of day
  const before = totals(between(orders, lastWeek0, lastWeek0 + (now - today0)));
  const dayName = new Date(lastWeek0).toLocaleDateString(dateLocale(), { weekday: "short" });
  const hourly = byHour(orders, today0, lastWeek0);
  const week = byDay(orders, 7, now);
  const top = topDishes(between(orders, today0 - 6 * DAY_MS, today0 + DAY_MS));
  const channels = byChannel(between(orders, today0 - 6 * DAY_MS, today0 + DAY_MS));

  const busy = tables.filter((t) => t.parties.length > 0).length;
  const billing = tables.filter((t) => t.parties.some((p) => p.status === "billing")).length;
  const shared = tables.filter(isShared).length;
  const kitchenQueue = orders.map(inKitchen).filter((o) => ["new", "accepted", "preparing"].includes(o.status));
  const oldest = kitchenQueue.reduce((m, o) => Math.max(m, minutesSince(o.createdAt)), 0);
  const waiting = orders.filter(toAccept).length;
  const qrOpen = orders.filter((o) => o.channel !== "pos" && o.status !== "paid" && o.status !== "cancelled");
  const hour = new Date(now).getHours();
  const greeting = hour < 12 ? L("Good morning") : hour < 17 ? L("Good afternoon") : L("Good evening");

  const steps = [
    { id: "upi", done: !!outlet.upi, text: "Add your UPI ID for payment QRs", href: "/app/settings" },
    { id: "menu", done: menu.length > 0, text: "Add your menu", href: "/app/menu" },
    ...(cafe ? [] : [{ id: "tables", done: tables.length > 0, text: "Set up your tables", href: "/app/tables" }]),
    { id: "staff", done: members.some((m) => m.role !== "owner"), text: "Add your staff and their PINs", href: "/app/access" },
    { id: "order", done: orders.length > 0, text: "Take your first order", href: "/app/pos" },
  ];
  const doneSteps = steps.filter((s) => s.done).length;
  // steps the owner chose to skip for now (kept on this device, per outlet)
  const skipKey = `restropi.setupSkip.${outlet.id || "main"}`;
  const [skipped, setSkipped] = useState<string[]>([]);
  useEffect(() => {
    try { setSkipped(JSON.parse(localStorage.getItem(skipKey) || "[]")); } catch { setSkipped([]); }
  }, [skipKey]);
  const setSkip = (ids: string[]) => {
    setSkipped(ids);
    try { localStorage.setItem(skipKey, JSON.stringify(ids)); } catch {}
  };
  const pending = steps.filter((s) => !s.done && !skipped.includes(s.id));
  const vs = (a: number, b: number) => {
    const c = change(a, b);
    // nothing to compare with (no sales last week): say nothing rather than "—"
    return c === null ? { note: "", up: true } : { note: L("{0}% vs last {1}", `${c >= 0 ? "+" : ""}${c}`, dayName), up: c >= 0 };
  };
  // one short line, in the chosen language (each piece is a whole sentence so it translates well)
  const salesChange = change(today.sales, before.sales);
  const pulse =
    today.orders === 0
      ? L("No orders yet today.") + (before.orders ? " " + L("Last {0} had {1} by this time.", dayName, before.orders) : "")
      : L(today.paidOrders === 1 ? "{0} collected from {1} paid bill so far" : "{0} collected from {1} paid bills so far", inr(today.sales), today.paidOrders) +
        (salesChange !== null ? ", " + L(today.sales >= before.sales ? "{0}% more than last {1}." : "{0}% less than last {1}.", Math.abs(salesChange), dayName) : ".") +
        (kitchenQueue.length ? " " + L(kitchenQueue.length === 1 ? "{0} ticket in the kitchen." : "{0} tickets in the kitchen.", kitchenQueue.length) : "") +
        (today.open ? " " + L("{0} still to be paid.", inr(today.open)) : "");

  return (
    <>
      <PageHeader
        title={`${greeting}, ${me?.name.split(" ")[0] ?? ""}`}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5"><CalendarDays size={16} strokeWidth={1.8} className="text-faint" />{new Date(now).toLocaleDateString(dateLocale(), { weekday: "long", day: "numeric", month: "long" })}</span>
            {outlet.name && (
              <>
                <span aria-hidden className="h-1 w-1 rounded-full bg-faint" />
                <span className="inline-flex items-center gap-1.5"><MapPin size={16} strokeWidth={1.8} className="text-faint" />{outlet.name}</span>
              </>
            )}
          </span>
        }
        actions={<UserChip />}
      />
      <Page className="space-y-6">
        <NeedsYou />
        {pending.length > 0 && (
          <section className="rounded-[24px] bg-surface p-5 lg:p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[19px] font-semibold tracking-tight">{L("Get your restaurant ready")}</h2>
                <p className="text-[14px] text-muted">
                  {doneSteps} {L("of")} {steps.length} {L("done")}<button onClick={() => setSkip(steps.filter((x) => !x.done).map((x) => x.id))} className="ml-2 font-semibold text-ink/60 underline-offset-4 hover:text-ink hover:underline">{L("Skip all for now")}</button>
                </p>
              </div>
              <Ring value={doneSteps / steps.length} size={48} stroke={6} />
            </div>
            <div className="mt-4 space-y-2">
              {steps.map((s) => {
                const skip = !s.done && skipped.includes(s.id);
                return (
                  <div key={s.id} className="flex items-center gap-2 rounded-[14px] bg-canvas pr-2 hover:bg-sunken">
                    <Link href={s.href} className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3 text-[15px]">
                      <span className={s.done ? "flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-jade text-white" : skip ? "h-6 w-6 shrink-0 rounded-full border-2 border-dashed border-line" : "h-6 w-6 shrink-0 rounded-full ring-2 ring-line"}>
                        {s.done && <Check size={14} strokeWidth={3} />}
                      </span>
                      <span className={s.done ? "min-w-0 flex-1 text-muted line-through" : skip ? "min-w-0 flex-1 text-muted" : "min-w-0 flex-1 font-medium"}>
                        {s.text}
                        {skip && <span className="ml-2 rounded-full bg-sunken px-2 py-0.5 text-[11.5px] font-semibold text-muted">{L("Skipped")}</span>}
                      </span>
                      {!s.done && !skip && <ArrowUpRight size={16} className="shrink-0 text-faint" />}
                    </Link>
                    {!s.done && (
                      <button
                        onClick={() => setSkip(skip ? skipped.filter((x) => x !== s.id) : [...skipped, s.id])}
                        className="h-8 shrink-0 rounded-full px-3 text-[13px] font-semibold text-muted ring-1 ring-line hover:text-ink"
                      >
                        {skip ? L("Undo") : L("Skip")}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {pulseOn && orders.length > 0 && (
          <section className="relative overflow-hidden rounded-[24px] bg-ink p-5 text-canvas lg:p-8">
            <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-saffron/25 blur-3xl" />
            <div className="relative flex items-center gap-2 text-[13px] font-semibold text-saffron">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-pulse-ring rounded-full bg-saffron" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-saffron" />
              </span>
              {L("Restropi Pulse · live")}</div>
            <p className="relative mt-3 max-w-3xl text-[19px] font-medium leading-[1.35] tracking-tight lg:text-[26px] lg:leading-[1.3]">{pulse}</p>
          </section>
        )}

        {/* Today's numbers */}
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-group bg-line/70 lg:grid-cols-4">
          {[
            { label: "Sales today", value: inr(today.sales), ...vs(today.sales, before.sales) },
            { label: "Orders", value: String(today.orders), ...vs(today.orders, before.orders) },
            today.avgBill
              ? { label: "Average bill", value: inr(today.avgBill), ...vs(today.avgBill, before.avgBill) }
              : { label: "Paid bills", value: String(today.paidOrders ?? 0), note: "first bill shows the average", up: true },
            { label: "Not paid yet", value: inr(today.open), note: "open bills today", up: true },
          ].map((s) => (
            <div key={s.label} className="bg-surface p-4 lg:p-5">
              <div className="text-[13px] text-muted">{L(s.label)}</div>
              <div className="mt-1 text-[26px] font-semibold tracking-tight tnum lg:text-[30px]">{s.value}</div>
              {s.note && <div className={s.up ? "text-[12.5px] font-medium text-muted" : "text-[12.5px] font-medium text-rose"}>{L(s.note)}</div>}
            </div>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Group
            title={L("Orders by hour")}
            action={
              <span className="flex items-center gap-3 text-[12px] text-muted">
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-jade" />{L("Today")}</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-sunken ring-1 ring-line" />{L("Last")} {dayName}</span>
              </span>
            }
          >
            <BarChart data={hourly} height={190} format={(n) => `${n} order${n === 1 ? "" : "s"}`} />
          </Group>

          <div className="space-y-6">
          <Group title={L("Right now")} flush>
            {!cafe && (
              <Row
                href="/app/tables"
                leading={<div className="relative"><Ring value={tables.length ? busy / tables.length : 0} size={44} stroke={5} /><LayoutGrid size={16} className="absolute inset-0 m-auto text-jade" /></div>}
                title={tables.length ? L("{0} of {1} tables busy", busy, tables.length) : L("No tables yet")}
                subtitle={[billing ? `${billing} asked for the bill` : "", shared ? `${shared} shared` : ""].filter(Boolean).join(" · ") || (tables.length ? L("All calm") : L("Add tables to start"))}
                trailing={billing ? <Pill tone="saffron">{billing} {L("bill")}</Pill> : undefined}
              />
            )}
            <Row
              href="/app/kitchen"
              leading={<div className="flex h-11 w-11 items-center justify-center rounded-full bg-jade-soft"><ChefHat size={19} className="text-jade" /></div>}
              title={L("{0} ticket{1} in the kitchen", kitchenQueue.length, kitchenQueue.length === 1 ? "" : "s")}
              subtitle={kitchenQueue.length ? L("Oldest waiting {0} min", oldest) : L("Nothing cooking")}
              trailing={oldest >= 20 ? <Pill tone="rose">{L("Late")}</Pill> : undefined}
            />
            <Row
              href="/app/orders"
              leading={<div className="flex h-11 w-11 items-center justify-center rounded-full bg-sky-soft"><Globe2 size={19} className="text-sky" /></div>}
              title={L("{0} QR order{1} open", qrOpen.length, qrOpen.length === 1 ? "" : "s")}
              subtitle={waiting ? L("{0} waiting to be accepted", waiting) : L("From guests' phones")}
              trailing={waiting ? <Pill tone="sky">{waiting} {L("new")}</Pill> : undefined}
            />
          </Group>
          {canSpend || showKhata || isOwner(me) ? (
            <Group title={L("Money today")} flush>
              {[
                { show: true, icon: Smartphone, bg: "bg-jade-soft", fg: "text-jade", label: "UPI received", value: inr(money.upi), note: money.card ? L("+ card {0}", inr(money.card)) : L("today"), href: "/app/orders" },
                { show: canSpend, icon: Banknote, bg: "bg-jade-soft", fg: "text-jade", label: "Cash in drawer", value: inr(drawerToday), note: openingToday ? L("incl. morning change {0}", inr(openingToday)) : L("Add the morning's change"), href: "/app/expenses", tone: drawerToday < 0 ? "bad" : "good" },
                { show: !canSpend, icon: Banknote, bg: "bg-jade-soft", fg: "text-jade", label: "Cash received", value: inr(money.cash), note: L("today"), href: "/app/orders" },
                { show: showKhata, icon: BookOpen, bg: "bg-sunken", fg: "text-ink/70", label: "On khata today", value: inr(money.khata), note: khataPaidToday ? L("{0} paid in today", inr(khataPaidToday)) : L("to be paid later"), href: "/app/khata" },
                { show: canSpend, icon: ReceiptText, bg: "bg-saffron-soft", fg: "text-saffron", label: "Expenses today", value: inr(spentToday), note: spendsToday.length ? L("{0} entries", spendsToday.length) : L("none yet"), href: "/app/expenses", tone: spentToday > 0 ? "bad" : undefined },
              ]
                .filter((x) => x.show)
                .map((s) => (
                  <Row
                    key={s.label}
                    href={s.href}
                    leading={<div className={clsx("flex h-11 w-11 items-center justify-center rounded-full", s.bg)}><s.icon size={19} className={s.fg} /></div>}
                    title={L(s.label)}
                    subtitle={s.note}
                    trailing={<span className={clsx("text-[16px] font-semibold tracking-tight tnum", s.tone === "good" && "text-jade-deep", s.tone === "bad" && "text-rose")}>{s.value}</span>}
                  />
                ))}
            </Group>
          ) : null}
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Group title={L("Last 7 days")}>
            <TrendChart data={week} height={170} format={(n) => inr(n)} />
            <div className="mt-4 flex items-baseline justify-between">
              <span className="text-[13px] text-muted">{L("7-day sales")}</span>
              <span className="text-[17px] font-semibold tnum">{inr(week.reduce((s, w) => s + w.value, 0))}</span>
            </div>
          </Group>

          <Group title={L("Bestsellers · 7 days")} flush>
            {top.length ? (
              top.map((m, i) => (
                <Row
                  key={m.id}
                  leading={<span className="w-5 text-center text-[13px] font-semibold text-faint tnum">{i + 1}</span>}
                  title={m.name}
                  subtitle={inr(m.sales)}
                  trailing={<span className="text-[14px] font-semibold tnum">{m.qty}</span>}
                />
              ))
            ) : (
              <p className="px-4 py-6 text-center text-[14px] text-muted">{L("Your top dishes show up after the first orders.")}</p>
            )}
          </Group>

          <Group title={L("Where orders came from · 7 days")}>
            {channels.length ? (
              <>
                <div className="flex h-3 overflow-hidden rounded-full bg-sunken">
                  {channels.map((c, i) => (
                    <div key={c.key} className={TONES[i % TONES.length]} style={{ width: `${c.pct}%` }} />
                  ))}
                </div>
                <div className="mt-4 space-y-2.5">
                  {channels.map((c, i) => (
                    <div key={c.key} className="flex items-center gap-2.5 text-[14px]">
                      <span className={`h-2.5 w-2.5 rounded-full ${TONES[i % TONES.length]}`} />
                      <span className="flex-1">{L(c.label)}</span>
                      <span className="font-semibold tnum">{c.pct}%</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="py-4 text-center text-[14px] text-muted">{L("No orders in the last 7 days.")}</p>
            )}
          </Group>
        </div>
      </Page>
    </>
  );
}

const TONES = ["bg-jade", "bg-sky", "bg-saffron", "bg-[#25D366]", "bg-rose", "bg-ink"];
