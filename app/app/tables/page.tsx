"use client";

import { isHourly, seatingCharge } from "@/lib/seating";
import { L } from "@/lib/i18n";
import { ClaimCheck } from "@/components/claim-check";
import { useCloud } from "@/lib/cloud";
import clsx from "clsx";
import Link from "next/link";
import { Check, Clock, LayoutGrid, Link2, LogOut, Merge, Minus, Plus, Printer, QrCode, ReceiptText, Settings2, Smartphone, SprayCan, Unlink, Users, UserPlus, ZoomIn } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, Empty, Hint, Page, PageHeader, Pill, Segmented, Sheet } from "@/components/ui";
import { ScanQr } from "@/components/qr";
import dynamic from "next/dynamic";
// the payment sheet (UPI QR, receipts) loads when it is first opened, so this page opens faster
const Checkout = dynamic(() => import("@/components/checkout").then((m) => m.Checkout), { ssr: false });
import { useToast } from "@/components/toast";
import { gstRate, inr, minutesSince, timeAgo } from "@/lib/format";
import { counterPref, getOrders, payingOnline, orderActions, paymentsText, useCan, useCanConfirm, useCurrentOutlet, useMe, useOrders } from "@/lib/live";
import { closeBill, confirmPayment, rejectPayment } from "@/lib/billing";
import { capacity, isShared, joinedName, joinedOf, oldestSince, seatsFree, seatsTaken, tableActions, tableState, tableTotal, useLiveTables } from "@/lib/tables";
import { TableManager } from "@/components/table-manager";
import { CleanCard, CleanSheet } from "@/components/table-cleaning";
import { CookingLoader } from "@/components/loader";
import { useReady } from "@/lib/store";
import type { Party, Table, TableStatus } from "@/lib/types";

const statusStyle: Record<TableStatus, { label: string; tile: string; dot: string; tone: "neutral" | "jade" | "saffron" | "sky" }> = {
  free: { label: "Free", tile: "bg-surface", dot: "bg-line", tone: "neutral" },
  seated: { label: "Seated", tile: "bg-sky-soft", dot: "bg-sky", tone: "sky" },
  ordered: { label: "Eating", tile: "bg-jade-soft", dot: "bg-jade", tone: "jade" },
  billing: { label: "Wants bill", tile: "bg-saffron-soft", dot: "bg-saffron", tone: "saffron" },
  reserved: { label: "Reserved", tile: "bg-surface", dot: "bg-faint", tone: "neutral" },
};

function Stepper({ value, onChange, min = 1, max = 20 }: { value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  return (
    <div className="flex items-center gap-1 rounded-full bg-sunken p-1">
      <button aria-label={L("Fewer guests")} onClick={() => onChange(Math.max(min, value - 1))} className="flex h-9 w-9 items-center justify-center rounded-full bg-surface"><Minus size={16} /></button>
      <span className="w-8 text-center text-[17px] font-semibold tnum">{value}</span>
      <button aria-label={L("More guests")} onClick={() => onChange(Math.min(max, value + 1))} className="flex h-9 w-9 items-center justify-center rounded-full bg-surface"><Plus size={16} /></button>
    </div>
  );
}

/**
 * The dishes on a table card, one per line. As many as fit the card at its current size;
 * when some don't fit, the last line says "+N more". Re-measures when the card is resized.
 */
function DishLines({ lines, className }: { lines: { qty: number; name: string }[]; className: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(lines.length);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const row = el.firstElementChild as HTMLElement | null;
      const h = row?.offsetHeight || 1;
      const rows = Math.max(1, Math.floor(el.clientHeight / h));
      setFit(lines.length <= rows ? lines.length : Math.max(0, rows - 1));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [lines.length]);
  const more = lines.length - fit;
  return (
    <div ref={box} className={clsx("my-1 min-h-0 flex-1 overflow-hidden leading-snug text-ink/80", className)}>
      {lines.slice(0, Math.max(fit, 1)).map((l, i) => (
        <div key={i} className="flex min-w-0 gap-1">
          <span className="shrink-0 font-semibold tnum">{l.qty}×</span>
          <span className="min-w-0 truncate">{l.name}</span>
        </div>
      ))}
      {more > 0 && fit > 0 && <div className="font-semibold text-muted">{L("+{0} more", more)}</div>}
    </div>
  );
}

/** Table box size, 1 (small) to 5 (big): the zoom button next to QR codes opens a slider; kept on this device. */
const SIZE_KEY = "restropi.tableSize";
const SIZES: Record<number, { cols: string; name: string; info: string; pad: string }> = {
  1: { cols: "grid-cols-5 gap-1.5 sm:grid-cols-7 lg:grid-cols-10", name: "text-[14px] lg:text-[15px]", info: "text-[9.5px] lg:text-[10px]", pad: "rounded-[12px] p-1.5 lg:p-2" },
  2: { cols: "grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8", name: "text-[16px] lg:text-[18px]", info: "text-[10.5px] lg:text-[11.5px]", pad: "rounded-[16px] p-2 lg:p-2.5" },
  3: { cols: "grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5", name: "text-[22px] lg:text-[26px]", info: "text-[12px] lg:text-[13px]", pad: "rounded-[22px] p-3 lg:p-4" },
  4: { cols: "grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4", name: "text-[26px] lg:text-[30px]", info: "text-[13px] lg:text-[14px]", pad: "rounded-[22px] p-4 lg:p-5" },
  5: { cols: "grid-cols-2 gap-4 sm:grid-cols-2 lg:grid-cols-3", name: "text-[30px] lg:text-[34px]", info: "text-[14px] lg:text-[15px]", pad: "rounded-[24px] p-4 lg:p-6" },
};

export default function TablesPage() {
  const cloud = useCloud();
  const toast = useToast();
  const tables = useLiveTables();
  const tablesReady = useReady("tables");
  const [zone, setZone] = useState("all");
  const [size, setSize] = useState(3);
  const [sizeOpen, setSizeOpen] = useState(false);
  useEffect(() => {
    try {
      const v = localStorage.getItem(SIZE_KEY);
      const n = v === "s" ? 2 : v === "m" ? 3 : v === "l" ? 4 : Number(v);
      if (n >= 1 && n <= 5) setSize(n);
    } catch {}
  }, []);
  const changeSize = (v: number) => {
    setSize(v);
    try { localStorage.setItem(SIZE_KEY, String(v)); } catch {}
  };
  const [selId, setSelId] = useState<string | null>(null);
  // back from New order ("Add more"): open that table again, so there's no hunting for it in a rush
  useEffect(() => {
    try {
      const u = new URL(window.location.href);
      const t = u.searchParams.get("t");
      if (!t) return;
      setSelId(t);
      u.searchParams.delete("t");
      window.history.replaceState(null, "", u.pathname + u.search);
    } catch {}
  }, []);
  const [qr, setQr] = useState(false);
  const [seat, setSeat] = useState<{ tableId: string; guests: number } | null>(null);
  const [pay, setPay] = useState<{ tableId: string; party: Party; label: string } | null>(null);
  const [manage, setManage] = useState(false);
  const [joining, setJoining] = useState(false);
  const [cleanId, setCleanId] = useState<string | null>(null);
  const me = useMe();
  const outlet = useCurrentOutlet();
  const canManage = useCan("outletSettings");
  const myName = me ? (me.role === "owner" ? `${me.name} (Owner)` : me.name) : "Staff";
  const canConfirm = useCanConfirm();
  const canCharge = useCan("charge");
  useOrders(); // re-draw when orders change (payment claims)
  const qrUrl = (t: Table | null) => `${typeof window !== "undefined" ? window.location.origin : ""}/order/${t?.id ?? ""}${cloud.rid ? `?r=${cloud.rid}` : ""}`;

  const sel = tables.find((t) => t.id === selId) ?? null;
  const zones = Array.from(new Set(tables.map((t) => t.zone)));
  const shown = tables.filter((t) => zone === "all" || t.zone === zone);
  const busy = tables.filter((t) => t.parties.length).length;
  const shared = tables.filter(isShared).length;
  const cleanOn = outlet.tableCleaning !== false;
  const toClean = cleanOn ? tables.filter((t) => t.cleaning).length : 0;
  const pending = tables.flatMap((t) => t.parties.filter((p) => p.pendingApproval).map((p) => ({ t, p })));

  const partyOrders = (tableId: string, partyId: string) =>
    getOrders().filter((o) => o.tableId === tableId && (o.partyId ?? "A") === partyId && !["paid", "cancelled"].includes(o.status));
  const acceptParty = (tableId: string, _name: string, partyId: string) => {
    tableActions.update(tableId, partyId, { pendingApproval: false, server: myName });
    partyOrders(tableId, partyId).filter((o) => o.status === "new" && !payingOnline(o)).forEach((o) => orderActions.setStatus(o.id, "accepted"));
  };
  const rejectParty = (tableId: string, _name: string, partyId: string) => {
    partyOrders(tableId, partyId).forEach((o) => orderActions.setStatus(o.id, "cancelled"));
    tableActions.close(tableId, partyId);
  };
  const openSeat = (t: Table) => setSeat({ tableId: t.id, guests: Math.max(1, Math.min(2, seatsFree(t, tables) || 1)) });
  const mainOf = (t: Table) => (t.joinedTo ? tables.find((x) => x.id === t.joinedTo) : undefined);
  // tables that can be pushed up against the open one: free, not joined to anything
  const joinable = sel ? tables.filter((x) => x.id !== sel.id && !x.parties.length && !x.joinedTo && !joinedOf(x, tables).length) : [];

  const tile = (t: Table) => {
                const main = mainOf(t);
                if (main)
                  return (
                    <button
                      key={t.id}
                      onClick={() => setSelId(main.id)}
                      className={clsx("relative flex flex-col justify-between border-2 border-dashed border-line bg-sunken/60 text-left transition active:scale-[.97]", SIZES[size].pad, t.seats >= 6 ? "col-span-2 aspect-[2.1/1]" : "aspect-square")}
                    >
                      <span className={clsx("font-semibold tracking-tight text-muted", SIZES[size].name)}>{t.name}</span>
                      <span className="flex items-center gap-1 text-[12px] font-semibold leading-tight text-jade lg:text-[13px]"><Link2 size={12} /> {L("Joined with")} {main.name}</span>
                    </button>
                  );
                const joined = joinedOf(t, tables);
                const cap = capacity(t, tables);
                const st = tableState(t);
                const s = statusStyle[st];
                const since = oldestSince(t);
                const mins = since ? minutesSince(since) : 0;
                const long = t.parties.length > 0 && mins > 60;
                const total = tableTotal(t);
                const hasPending = t.parties.some((p) => p.pendingApproval);
                const toConfirm = t.parties.some((p) => p.paymentPending);
                // what's on this table right now, oldest first, one dish per line
                const onTable = t.parties.length
                  ? getOrders()
                      .filter((o) => o.tableId === t.id && o.status !== "paid" && o.status !== "cancelled")
                      .sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))
                      .flatMap((o) => o.lines)
                  : [];
                const pendingParties = t.parties.filter((p) => p.pendingApproval && partyOrders(t.id, p.id).length);
                return (
                  <div
                    key={t.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelId(t.id)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelId(t.id); } }}
                    className={clsx("cursor-pointer overflow-hidden",
                      "relative flex flex-col justify-between text-left transition active:scale-[.97]",
                      SIZES[size].pad,
                      s.tile,
                      t.seats >= 6 ? "col-span-2 aspect-[2.1/1]" : "aspect-square",
                      st === "reserved" && "outline-dashed outline-2 -outline-offset-2 outline-line",
                      (hasPending || toConfirm) && "ring-2 ring-saffron",
                    )}
                  >
                    <div className="flex shrink-0 items-start justify-between gap-1">
                      <span className={clsx("font-semibold tracking-tight", SIZES[size].name)}>
                        {t.name}
                        {joined.length > 0 && <span className="ml-1 text-[13px] font-semibold text-jade lg:text-[14px]">+{joined.map((x) => x.name).join(" +")}</span>}
                      </span>
                      {isShared(t) ? (
                        <span className="mt-1 flex gap-1">
                          {t.parties.map((p) => (
                            <span key={p.id} className={clsx("flex h-5 w-5 items-center justify-center rounded-full text-[10.5px] font-bold", p.pendingApproval ? "bg-saffron text-white" : "bg-ink text-canvas")}>{p.id}</span>
                          ))}
                        </span>
                      ) : (
                        <span className={clsx("mt-2 h-2.5 w-2.5 rounded-full", st === "free" && cleanOn && t.cleaning ? "bg-rose" : s.dot, st === "billing" && "animate-pulse")} />
                      )}
                    </div>
                    {onTable.length > 0 && size >= 2 && (
                      <DishLines lines={onTable} className={SIZES[size].info} />
                    )}
                    {pendingParties.length > 0 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          pendingParties.forEach((p) => acceptParty(t.id, t.name, p.id));
                          toast(L("{0} accepted · order went to the kitchen", t.name));
                        }}
                        className={clsx("mb-1 flex w-full shrink-0 items-center justify-center gap-1 rounded-full bg-saffron font-semibold text-white hover:brightness-95", size <= 2 ? "h-6 text-[11px]" : "h-8 text-[13px]")}
                      >
                        <Check size={size <= 2 ? 12 : 14} /> {L("Accept")}
                      </button>
                    )}
                    <div className={clsx("shrink-0 leading-tight text-muted", SIZES[size].info)}>
                      {cleanOn && t.cleaning ? (
                        <span className="flex items-center gap-1 font-semibold text-rose"><SprayCan size={12} /> <span className="truncate">{t.cleaning.toName ? L("Clean · {0}", t.cleaning.toName) : L("To clean")}</span></span>
                      ) : st === "free" && <span className="flex items-center gap-1"><Users size={12} /> {cap} {L("seats")}</span>}
                      {st === "reserved" && t.reservedAt && <span>{timeAgo(t.reservedAt)}</span>}
                      {t.parties.length > 0 && (
                        <>
                          <span className={clsx("flex items-center gap-1", long && "font-semibold text-rose")}>
                            <Clock size={12} /> {mins} {L("min ·")} {seatsTaken(t)}/{cap}
                          </span>
                          {isHourly(t) && <span className="font-semibold text-sky">{L("Seating ₹{0}/hr", t.hourly!.rate)}</span>}
                          {toConfirm ? <span className="font-semibold text-saffron">{L("Paid? Confirm")}</span> : total ? <span className="font-semibold text-ink tnum">{inr(Math.round(total * (1 + gstRate())))}{isShared(t) && <span className="font-normal text-muted"> · {t.parties.length} {L("bills")}</span>}</span> : t.parties.every((p) => p.paid) ? <span className="flex items-center gap-1 font-semibold text-jade"><Check size={12} /> {L("Paid")}</span> : <span>{L("Not ordered")}</span>}
                        </>
                      )}
                    </div>
                  </div>
                );
  };
  // tables grouped by their area (Indoor, Outdoor…), in the order the areas were made
  const groups = zone === "all" ? zones.map((z) => ({ zone: z, list: tables.filter((t) => t.zone === z) })) : [{ zone, list: shown }];

  return (
    <>
      <PageHeader
        title={L("Tables")}
        subtitle={tables.length ? L("{0}{1} busy · {2} free{3}{4}", outlet.name ? `${outlet.name} · ` : "", busy, tables.filter((t) => tableState(t) === "free").length, shared ? ` · ${shared} shared` : "", toClean ? ` · ${toClean} to clean` : "") : outlet.name}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {tables.length > 0 && (
              <div className="relative">
                <button
                  onClick={() => setSizeOpen((v) => !v)}
                  title={L("Table size")}
                  aria-label={L("Table size")}
                  aria-expanded={sizeOpen}
                  className={clsx("flex h-9 w-9 items-center justify-center rounded-full ring-1 ring-line transition", sizeOpen ? "bg-jade text-white ring-jade" : "bg-surface text-ink hover:bg-sunken")}
                >
                  <ZoomIn size={17} />
                </button>
                {sizeOpen && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setSizeOpen(false)} />
                    <div className="absolute left-0 top-11 z-40 flex items-center gap-2 rounded-full bg-surface px-3 py-2 text-muted shadow-float ring-1 ring-line sm:left-auto sm:right-0">
                      <LayoutGrid size={13} />
                      <input
                        type="range"
                        min={1}
                        max={5}
                        step={1}
                        value={size}
                        onChange={(e) => changeSize(Number(e.target.value))}
                        aria-label={L("Table size")}
                        className="w-32 cursor-pointer accent-jade"
                        autoFocus
                      />
                      <LayoutGrid size={18} />
                    </div>
                  </>
                )}
              </div>
            )}
            {tables.length > 0 && (me?.role === "owner" || me?.role === "subadmin") && <Link href="/print/tables"><Button variant="plain" size="sm"><Printer size={16} /> {L("QR codes")}</Button></Link>}
            {canManage && <Button variant="tinted" size="sm" onClick={() => setManage(true)}><Settings2 size={16} /> {L("Manage tables")}</Button>}
          </div>
        }
      >
        {zones.length > 1 && <Segmented value={zone} onChange={setZone} options={[{ value: "all", label: "All" }, ...zones.map((z) => ({ value: z, label: z }))]} />}
      </PageHeader>
      <Page>
        {pending.length > 0 && (
          <div className="mb-5 space-y-2">
            {pending.map(({ t, p }) => (
              <div key={t.id + p.id} className="flex animate-pop flex-col gap-3 rounded-group bg-saffron-soft p-4 sm:flex-row sm:items-center">
                <div className="flex flex-1 items-start gap-3">
                  <Smartphone size={18} className="mt-0.5 shrink-0 text-saffron" />
                  <p className="text-[14px]"><b>{L("New group at")} {t.name}</b> {L("ordered from the QR. Check they are seated, then accept — their order goes to the kitchen.")}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:flex">
                  <Button size="sm" variant="plain" onClick={() => { rejectParty(t.id, t.name, p.id); toast(L("Rejected")); }}>{L("Reject")}</Button>
                  <Button size="sm" onClick={() => { acceptParty(t.id, t.name, p.id); toast(L("{0} · Group {1} accepted · KOT sent", t.name, p.id)); }}>{L("Accept")}</Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tables.length === 0 && !tablesReady ? (
          <div className="flex justify-center py-20"><CookingLoader size={56} label={L("Loading tables")} /></div>
        ) : tables.length === 0 ? (
          <Empty
            icon={<LayoutGrid size={26} />}
            title={L("No tables yet")}
            body={canManage ? L("Add your tables once. Each one gets its own QR code for ordering.") : L("Ask the owner or manager to add tables.")}
            action={canManage ? <Button onClick={() => setManage(true)}><Plus size={16} /> {L("Add tables")}</Button> : undefined}
          />
        ) : (
          <div>
            {groups.map((g) => (
              <section key={g.zone || "_"} className="mb-6 last:mb-0">
                {groups.length > 1 && (
                  <h2 className="mb-2.5 flex items-baseline gap-2 px-1 text-[15px] font-semibold">
                    {g.zone || L("Other")}
                    <span className="text-[12.5px] font-normal text-muted tnum">{g.list.filter((t) => tableState(t) === "free" && !t.joinedTo).length}/{g.list.length} {L("free")}</span>
                  </h2>
                )}
                <div className={clsx("grid", SIZES[size].cols)}>
                  {g.list.map(tile)}
                </div>
              </section>
            ))}
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 px-1 text-[12.5px] text-muted">
              {(Object.keys(statusStyle) as TableStatus[]).map((k) => (
                <span key={k} className="flex items-center gap-1.5"><span className={clsx("h-2 w-2 rounded-full", statusStyle[k].dot)} />{L(statusStyle[k].label)}</span>
              ))}
              {cleanOn && <span className="flex items-center gap-1.5"><SprayCan size={12} className="text-rose" />{L("To clean")}</span>}
              <span className="flex items-center gap-1.5"><span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-ink text-[8px] font-bold text-canvas">A</span>{L("Shared table, one bill per party")}</span>
            </div>
          </div>

        )}
      </Page>

      {/* ---------- Table detail ---------- */}
      <Sheet open={!!sel} onClose={() => setSelId(null)} title={sel ? L("Table {0}", joinedName(sel, tables)) : ""} wide>
        {sel && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-[13.5px] text-muted">
              <Pill tone={statusStyle[tableState(sel)].tone}>{L(statusStyle[tableState(sel)].label)}</Pill>
              <span className="inline-flex items-center gap-1 tnum"><Users size={14} /> {seatsTaken(sel)}/{capacity(sel, tables)}</span>
              {sel.zone && <span>· {sel.zone}</span>}
              {isShared(sel) && <Pill tone="neutral">{sel.parties.length} {L("bills")}</Pill>}
            </div>

            {cleanOn && <CleanCard table={sel} onChange={() => setCleanId(sel.id)} />}

            {sel.parties.length === 0 && (
              <Button size="lg" className="w-full" onClick={() => openSeat(sel)}><Users size={18} /> {L("Seat guests")}</Button>
            )}

            {/* tables joined to this one (big group) */}
            {joinedOf(sel, tables).length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <Link2 size={16} className="text-jade" />
                {joinedOf(sel, tables).map((x) => (
                  <span key={x.id} className="flex items-center gap-2 rounded-full bg-jade-soft py-1 pl-3 pr-1 text-[13.5px] font-semibold text-jade-deep">
                    + {x.name} · {x.seats}
                    <button onClick={() => { tableActions.separate(x.id); toast(L("{0} is a separate table again", x.name)); }} title={L("Make it a separate table again")} className="flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[12px]" aria-label={L("Separate {0}", x.name)}><Unlink size={12} /> {L("Separate")}</button>
                  </span>
                ))}
              </div>
            )}

            {sel.parties.map((p) => {
              const label = isShared(sel) ? L("Party {0}", p.id) : L("Guests");
              const others = sel.parties.filter((x) => x.id !== p.id);
              const claim = partyOrders(sel.id, p.id).find((o) => o.payClaim)?.payClaim;
              return (
                <div key={p.id} className={clsx("overflow-hidden rounded-group bg-surface", p.pendingApproval && "ring-2 ring-saffron")}>
                  <div className="flex items-start gap-3 p-4">
                    {isShared(sel) && <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-[15px] font-bold text-canvas">{p.id}</span>}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[16px] font-semibold">{label} · {p.guests} {p.guests > 1 ? "guests" : "guest"}</span>
                        <Pill tone={p.status === "billing" ? "saffron" : p.status === "ordered" ? "jade" : "sky"}>{p.status === "billing" ? L("Wants bill") : p.status === "ordered" ? L("Eating") : L("Seated")}</Pill>
                        {p.paid && <Pill tone="jade"><Check size={12} /> {L("Paid")}</Pill>}
                        {p.pendingApproval && <Pill tone="saffron">{L("Ordered from QR · accept?")}</Pill>}
                        {(() => {
                          const code = partyOrders(sel.id, p.id).find((o) => o.wantsCoupon)?.wantsCoupon;
                          return code ? <Pill tone="jade">{L("Guest coupon")} {code}</Pill> : null;
                        })()}
                        {partyOrders(sel.id, p.id).some((o) => o.wantsReward) && <Pill tone="jade">{L("Stamp reward")}</Pill>}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted">
                        <span className="tnum">{minutesSince(p.since)}m</span>
                        {p.server && <span>· {p.server}</span>}
                        {p.source === "qr" && <span title={L("Opened from the table QR")}><QrCode size={12} /></span>}
                        {p.phoneClaimed && <span title={L("Guest's phone is linked")}><Smartphone size={12} /></span>}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[18px] font-semibold tnum" title={p.total ? L("Including GST") : p.paid ? L("Bill paid") : L("No order yet")}>{p.total ? inr(Math.round(p.total * (1 + gstRate()))) : p.paid ? <Check size={20} className="ml-auto text-jade" /> : "—"}</div>
                    </div>
                  </div>
                  {claim && (
                    <div className="border-t border-line/80 bg-saffron-soft/60 px-4 py-3 text-[13.5px]">
                      <div className="flex items-center gap-1">
                        <span><b>{claim.by}</b> {L("paid ·")} {paymentsText(claim.payments)} · {minutesSince(claim.at)}m</span>
                        <Hint align="right">{canConfirm ? L("Check the money reached your account, then confirm.") : L("Waiting for the owner to confirm.")}</Hint>
                      </div>
                      <ClaimCheck claimId={claim.id} />
                      {canConfirm && (
                        <div className="mt-2 flex gap-2">
                          <Button size="sm" onClick={() => { confirmPayment(claim.id); toast(L("Payment confirmed · {0} closed", label)); }}><Check size={15} /> {L("Money received")}</Button>
                          <Button size="sm" variant="plain" onClick={() => { rejectPayment(claim.id); toast(L("Marked not received · the bill is open again")); }}>{L("Not received")}</Button>
                        </div>
                      )}
                    </div>
                  )}
                  {(() => {
                    // what this table ordered, round by round: no need to open Orders in a rush
                    const lines = partyOrders(sel.id, p.id)
                      .sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))
                      .flatMap((o) => o.lines.map((l) => ({ l, o })));
                    if (!lines.length) return null;
                    return (
                      <div className="border-t border-line/80 px-4 py-2.5">
                        {lines.map(({ l, o }, i) => (
                          <div key={i} className="flex items-center gap-2 py-1 text-[14px]">
                            <b className="tnum w-7 shrink-0">{l.qty}×</b>
                            <span className="min-w-0 flex-1 truncate">{l.name}{l.note && <span className="text-[12px] text-saffron"> · {L(l.note)}</span>}</span>
                            {(l.addOn || (l.round ?? 1) > 1) && <span className="shrink-0 text-[11.5px] font-medium text-sky">{L("Added")}</span>}
                            <span className="shrink-0 text-[12px] text-muted">
                              {l.servedAt ? L("Served") : l.done || o.status === "ready" ? L("Ready") : o.status === "new" ? L("New") : o.status === "preparing" ? L("Cooking") : o.status === "served" ? L("Served") : L("In kitchen")}
                            </span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                  <div className="flex flex-wrap gap-2 border-t border-line/80 bg-sunken/30 p-3">
                    {p.pendingApproval && partyOrders(sel.id, p.id).length ? (
                      <Button size="sm" onClick={() => { acceptParty(sel.id, sel.name, p.id); toast(L("Party {0} accepted · their order went to the kitchen", p.id)); }}><Check size={15} /> {L("Accept order")}</Button>
                    ) : (
                      <Link href={`/app/pos?table=${encodeURIComponent(sel.name)}&party=${p.id}&back=${encodeURIComponent(`/app/tables?t=${sel.id}`)}`}><Button size="sm"><Plus size={15} /> {partyOrders(sel.id, p.id).length ? L("Add more") : L("Add to order")}</Button></Link>
                    )}
                    {p.total && !claim && canCharge ? (
                      <Button size="sm" variant="tinted" onClick={() => setPay({ tableId: sel.id, party: p, label: isShared(sel) ? `${sel.name} · Party ${p.id}` : `Table ${sel.name}` })}><ReceiptText size={15} /> {L("Charge")} {inr(Math.round(p.total * (1 + gstRate())))}</Button>
                    ) : null}
                    {!partyOrders(sel.id, p.id).length && !claim && (p.paid ? (
                      <Button size="sm" variant="plain" onClick={() => { tableActions.close(sel.id, p.id, "guests left", { paid: true }); toast(isShared(sel) ? (cleanOn ? L("Party {0} left · table to clean", p.id) : L("Party {0} left", p.id)) : cleanOn ? L("{0} · to clean", sel.name) : L("{0} is free", sel.name)); if (sel.parties.length <= 1) setSelId(null); }}>
                        <LogOut size={15} /> {L("Guests left")}</Button>
                    ) : (
                      <Button size="sm" variant="plain" onClick={() => { tableActions.close(sel.id, p.id, "freed, no order"); toast(isShared(sel) ? `Party ${p.id} removed · no order` : `${sel.name} is free`); if (sel.parties.length <= 1) setSelId(null); }}>
                        <LogOut size={15} /> {L("Free table")}</Button>
                    ))}
                    {others.map((o) => (
                      <Button key={o.id} size="sm" variant="plain" onClick={() => { tableActions.merge(sel.id, p.id, o.id); orderActions.moveParty(sel.id, p.id, { tableId: sel.id, tableName: sel.name, partyId: o.id }); toast(L("Party {0} joined Party {1} · one bill now", p.id, o.id)); }}>
                        <Merge size={15} /> {L("Merge with")} {o.id}
                      </Button>
                    ))}
                  </div>
                </div>
              );
            })}

            {/* more: seat another party · join a table · QR — small, out of the way */}
            <div className="flex flex-wrap gap-2">
              {sel.parties.length > 0 && (
                <Button size="sm" variant="plain" onClick={() => openSeat(sel)} title={seatsFree(sel, tables) > 0 ? L("{0} seats free · they get their own bill", seatsFree(sel, tables)) : L("Table is full")}>
                  <UserPlus size={15} /> {L("Seat another party")}</Button>
              )}
              {joinable.length > 0 && (
                <Button size="sm" variant="plain" onClick={() => setJoining(true)} title={L("Big group: join a free table to {0}. It separates by itself when they leave.", sel.name)}>
                  <Link2 size={15} /> {L("Join a table")}</Button>
              )}
              {cleanOn && !sel.cleaning && (
                <Button size="sm" variant="plain" onClick={() => setCleanId(sel.id)} title={L("Send someone to clean this table")}>
                  <SprayCan size={15} /> {L("Clean table")}</Button>
              )}
              <Button size="sm" variant="plain" onClick={() => setQr(true)}><QrCode size={15} /> {L("Table QR")}</Button>
            </div>
          </div>
        )}
      </Sheet>

      {/* ---------- Seat a party ---------- */}
      <Sheet
        open={!!seat}
        onClose={() => setSeat(null)}
        title={seat && tables.find((t) => t.id === seat.tableId)?.parties.length ? L("Seat another party") : L("Seat guests")}
        footer={
          seat && (
            <Button
              size="lg"
              className="w-full"
              onClick={() => {
                const t = tables.find((x) => x.id === seat.tableId)!;
                const p = tableActions.seat(t.id, seat.guests, { server: myName });
                setSeat(null);
                toast(t.parties.length ? `Party ${p.id} seated at ${t.name} · separate bill` : `${seat.guests} guests seated at ${t.name}`);
              }}
            >
              {L("Seat")} {seat.guests} {seat.guests > 1 ? "guests" : "guest"}
            </Button>
          )
        }
      >
        {seat && (() => {
          const t = tables.find((x) => x.id === seat.tableId)!;
          return (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-group bg-surface px-4 py-3">
                <span className="text-[15px] font-medium">{L("How many guests?")}</span>
                <Stepper value={seat.guests} onChange={(n) => setSeat({ ...seat, guests: n })} max={40} />
              </div>
              {t.parties.length > 0 && (
                <div className="rounded-group bg-surface p-4 text-[14px] leading-relaxed text-muted">
                  {L("They become")} <b className="text-ink">{L("Party")} {String.fromCharCode(65 + t.parties.length)}</b> {L("at")} {t.name}{L(". Their dishes print on KOTs as")}<b className="text-ink"> {t.name} · {String.fromCharCode(65 + t.parties.length)}</b>{L(", and their bill stays separate from the others. When they scan the table QR and pick “I'm on my own”, their phone links to this party automatically.")}</div>
              )}
              {seatsTaken(t) + seat.guests > capacity(t, tables) && <p className="text-[13px] font-medium text-saffron">{L("That's more guests than seats at")} {joinedName(t, tables)}{L(". Join a table for them from the table screen.")}</p>}
            </div>
          );
        })()}
      </Sheet>

      <Sheet open={joining && !!sel} onClose={() => setJoining(false)} title={L("Join a table to {0}", sel?.name ?? "")}>
        <p className="mb-3 text-[14px] text-muted">{L("Pick the free table you pushed up against")} {sel?.name}{L(". Guests order and pay on")} {sel?.name}{L("'s QR; the joined table's QR sends them there.")}</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {joinable.map((x) => (
            <button
              key={x.id}
              onClick={() => { if (sel && tableActions.join(sel.id, x.id)) toast(L("{0} joined with {1} · {2} seats", x.name, sel.name, capacity(sel, tables) + x.seats)); setJoining(false); }}
              className="flex aspect-square flex-col items-center justify-center rounded-[18px] bg-surface ring-1 ring-line hover:ring-jade"
            >
              <span className="text-[20px] font-semibold">{x.name}</span>
              <span className="text-[12.5px] text-muted">{x.seats} {L("seats ·")} {x.zone}</span>
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={qr} onClose={() => setQr(false)} title={L("Table {0} QR", sel?.name ?? "")}>
        <div className="flex flex-col items-center rounded-group bg-surface p-6 text-center">
          <ScanQr value={qrUrl(sel)} size={220} label={L("Table {0} ordering QR", sel?.name ?? "")} />
          <div className="mt-4 text-[17px] font-semibold">{L("Scan to see the menu and order")}</div>
          <p className="mt-1 max-w-xs text-[14px] text-muted">
            {L("Print once — it never changes.")}</p>
          <div className="mt-5 grid w-full grid-cols-2 gap-2">
            <Link href={`/print/tables?t=${sel?.id ?? ""}`}><Button variant="tinted" className="w-full"><Printer size={16} /> {L("Print this QR")}</Button></Link>
            <Link href="/print/tables"><Button variant="plain" className="w-full !bg-sunken">{L("Print all tables")}</Button></Link>
          </div>
          <a href={qrUrl(sel)} target="_blank" rel="noreferrer" className="mt-4 text-[14px] font-semibold text-jade">{L("Preview what guests see")}</a>
        </div>
      </Sheet>

      <CleanSheet table={tables.find((t) => t.id === cleanId) ?? null} onClose={() => setCleanId(null)} />

      <TableManager open={manage} onClose={() => setManage(false)} />

      <Checkout
        open={!!pay}
        onClose={() => setPay(null)}
        subtotal={pay?.party.total ?? 0}
        label={pay?.label ?? ""}
        preferred={pay ? counterPref(partyOrders(pay.tableId, pay.party.id)) : undefined}
        prepaid={pay ? partyOrders(pay.tableId, pay.party.id).flatMap((o) => o.prepaid ?? []) : undefined}
        lines={pay ? partyOrders(pay.tableId, pay.party.id).flatMap((o) => o.lines.map((l) => ({ name: l.name, qty: l.qty, price: l.price }))) : undefined}
        billNo={pay ? partyOrders(pay.tableId, pay.party.id)[0]?.number : undefined}
        couponCode={pay ? partyOrders(pay.tableId, pay.party.id).find((o) => o.wantsCoupon)?.wantsCoupon : undefined}
        onCoupon={(code) => { if (pay) orderActions.askCoupon(partyOrders(pay.tableId, pay.party.id).map((o) => o.id), code); }}
        seating={() => (pay ? seatingCharge(tables.find((x) => x.id === pay.tableId)?.hourly, partyOrders(pay.tableId, pay.party.id)) : null)}
        guest={(() => {
          const o = pay ? partyOrders(pay.tableId, pay.party.id).find((x) => x.guestPhone) : undefined;
          return o ? { name: o.customer, phone: o.guestPhone } : undefined;
        })()}
        onPaid={(payments, extra) => {
          if (!pay) return;
          const ids = partyOrders(pay.tableId, pay.party.id).map((o) => o.id);
          return closeBill({ ids, payments, by: myName, tableId: pay.tableId, partyId: pay.party.id, discount: extra?.discount, coupon: extra?.coupon, discounts: extra?.discounts, charges: extra?.charges });
        }}
      />
    </>
  );
}
