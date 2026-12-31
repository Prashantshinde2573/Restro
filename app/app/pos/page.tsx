"use client";

import { seatingCharge } from "@/lib/seating";
import { fromPrice, hasSizes, needsChoice, sizedName, sizesOf } from "@/lib/sizes";
import { hasCounter, hasTables } from "@/lib/access";
import clsx from "clsx";
import { ChevronDown, Mic, Minus, Plus, Search, Send, Trash2, X, Check } from "lucide-react";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Chips, DietMark, Segmented, Sheet } from "@/components/ui";
import { PhotoSlide } from "@/components/menu-bits";
import { niceName } from "@/components/guest-menu";
import { billTotals } from "@/lib/bill-totals";
import dynamic from "next/dynamic";
// the payment sheet (UPI QR, receipts) loads when it is first opened, so this page opens faster
const Checkout = dynamic(() => import("@/components/checkout").then((m) => m.Checkout), { ssr: false });
import { GuestCount } from "@/components/guest-count";
const VoiceOrder = dynamic(() => import("@/components/voice").then((m) => m.VoiceOrder), { ssr: false });
import { ItemSheet } from "@/components/item-sheet";
import { getOrders, orderActions, useCan, useOrders, useMenu, useCategories, useCurrentOutlet, useDishNumbers, useFeature, useMe } from "@/lib/live";
import { useToast } from "@/components/toast";
import { useT, L } from "@/lib/i18n";
import { capacity, getTable, isShared, joinedName, seatsFree, tableActions, tableState, useLiveTables } from "@/lib/tables";
import { closeBill, partyOpenOrders } from "@/lib/billing";
import { inr, gstLabel } from "@/lib/format";
import type { MenuItem, OrderType } from "@/lib/types";

type Line = { item: MenuItem; qty: number; note?: string; unitPrice?: number; size?: string };
const NOTES = ["Less spicy", "Extra spicy", "No onion", "Jain", "Pack separately"];

export default function PosPage() {
  return (
    <Suspense>
      <PosScreen />
    </Suspense>
  );
}

function PosScreen() {
  const { t } = useT();
  const params = useSearchParams();
  const router = useRouter();
  // came from Orders / Tables ("Add more"): go back there after sending, and (counter orders) add into that order
  const backTo = (() => {
    const b = params.get("back");
    return b && /^\/app(\/[a-z-]*)?(\?[\w=&%-]*)?$/.test(b) ? b : null;
  })();
  const addToId = params.get("addTo");
  const toast = useToast();
  const me = useMe();
  const menu = useMenu();
  const cats = useCategories();
  const tables = useLiveTables();

  const [cat, setCat] = useState<string>("all");
  const [q, setQ] = useState("");
  const outlet = useCurrentOutlet();
  const cafe = !hasTables(outlet); // counter-only: no dine-in at a table
  const counterToo = hasCounter(outlet);
  const voiceOn = useFeature("voice") === "ok";
  const canCharge = useCan("charge");
  const [type, setType] = useState<OrderType>(outlet.businessType === "cafe" ? "takeaway" : "dine-in");
  const [table, setTable] = useState(params.get("table") ?? "");
  const [cust, setCust] = useState(""); // counter / delivery: guest name or phone
  // no table picked yet (or it was removed): start on the first free one
  useEffect(() => {
    if (tables.length && !tables.some((x) => x.name === table)) setTable((tables.find((x) => tableState(x) === "free") ?? tables[0]).name);
  }, [tables, table]);
  const [party, setParty] = useState<string | null>(params.get("party"));
  const [newGuests, setNewGuests] = useState<number | null>(null); // a new party: how many guests
  const [lines, setLines] = useState<Line[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [pickTable, setPickTable] = useState(false);
  const [voice, setVoice] = useState(false);
  const [pay, setPay] = useState(false);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [customize, setCustomize] = useState<MenuItem | null>(null);

  const dishNo = useDishNumbers();
  // a number typed in search ("12") finds dish number 12; words find names
  const qNo = /^\d{1,4}$/.test(q.trim()) ? Number(q.trim()) : null;
  const items = useMemo(
    () =>
      menu.filter(
        (m) => (cat === "all" || m.categoryId === cat || qNo != null) && (!q || (qNo != null ? dishNo.get(m.id) === qNo : m.name.toLowerCase().includes(q.toLowerCase()))),
      ),
    [menu, cat, q, qNo, dishNo],
  );

  const add = (item: MenuItem, qty = 1, note?: string, unitPrice?: number, size?: string) => {
    if (!item.available) return;
    setSent(false);
    setLines((ls) => {
      const i = ls.findIndex((l) => l.item.id === item.id && l.note === note && l.unitPrice === unitPrice && l.size === size);
      if (i >= 0) return ls.map((l, j) => (j === i ? { ...l, qty: l.qty + qty } : l));
      return [...ls, { item, qty, note, unitPrice, size }];
    });
  };
  const priceOf = (l: Line) => l.unitPrice ?? l.item.price;
  const change = (idx: number, d: number) =>
    setLines((ls) => ls.flatMap((l, i) => (i !== idx ? [l] : l.qty + d <= 0 ? [] : [{ ...l, qty: l.qty + d }])));

  const count = lines.reduce((s, l) => s + l.qty, 0);
  const subtotal = lines.reduce((s, l) => s + l.qty * priceOf(l), 0);
  const qtyOf = (id: string) => lines.filter((l) => l.item.id === id).reduce((s, l) => s + l.qty, 0);
  // "−" on a dish row: one less of the last line of that dish
  const lessOf = (id: string) => {
    const idx = lines.map((l) => l.item.id).lastIndexOf(id);
    if (idx >= 0) change(idx, -1);
  };
  // rows grouped by category when showing everything; one block when a category or a search is picked
  const sections = useMemo(() => {
    if (cat !== "all" || q) return [{ id: "all", name: "", list: items }];
    const out = cats.map((c) => ({ id: c.id, name: niceName(c.name), list: items.filter((m) => m.categoryId === c.id) })).filter((g) => g.list.length);
    const rest = items.filter((m) => !cats.some((c) => c.id === m.categoryId));
    return rest.length ? [...out, { id: "other", name: "Other", list: rest }] : out;
  }, [items, cats, cat, q]);
  const tb = getTable(table);
  const tbShared = tb ? isShared(tb) : false;
  const pty = tb?.parties.find((p) => p.id === party);
  const label =
    type === "dine-in" ? (pty && tbShared ? L("{0} · Party {1}", table, party) : L("Table {0}", table)) : cust.trim() ? `${type === "delivery" ? L("Delivery") : counterToo || cafe ? L("Counter") : L("Takeaway")} · ${cust.trim()}` : type === "takeaway" ? (counterToo || cafe ? L("Counter") : L("Takeaway")) : L("Delivery");
  const noTable = type === "dine-in" && !tb;
  const waitingPay = type === "dine-in" && !!pty?.paymentPending;
  // a new party at a table needs its number of guests before it's sent
  const needGuests = type === "dine-in" && !!tb && !pty && !newGuests;

  const [sentIds, setSentIds] = useState<string[]>([]); // takeaway/delivery orders sent but not paid yet
  const allOrders = useOrders();
  // "Add more" to a counter / takeaway / delivery order: the dishes go into that order (one bill)
  const addInto = addToId ? allOrders.find((o) => o.id === addToId && o.type !== "dine-in" && o.status !== "paid" && o.status !== "cancelled" && !o.payClaim && !o.payPreference) : undefined;
  useEffect(() => {
    if (!addInto) return;
    setType(addInto.type);
    setSentIds((x) => (x.includes(addInto.id) ? x : [...x, addInto.id])); // its bill is charged together
    if (addInto.customer) setCust(addInto.customer.replace(/^(Counter|Takeaway|Delivery) · /, ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addInto?.id]);
  const sentTotal = allOrders.filter((o) => sentIds.includes(o.id) && o.status !== "paid" && o.status !== "cancelled").reduce((s, o) => s + o.lines.reduce((a, l) => a + l.qty * l.price, 0), 0);
  const running = type === "dine-in" ? pty?.total ?? 0 : sentTotal;
  const chargeAmount = running + (sent ? 0 : subtotal);

  /** Make sure the order belongs to a party: a free table gets Party A. */
  const ensureParty = () => {
    if (type !== "dine-in" || !tb) return null;
    if (pty) return pty.id;
    const p = tableActions.seat(tb.id, newGuests ?? 1);
    setParty(p.id);
    setNewGuests(null);
    return p.id;
  };

  const sendKitchen = (): { id: string; pid: string | null } => {
    if (addInto && type === addInto.type) {
      const ok = orderActions.staffAddOn(
        addInto.id,
        lines.map((l) => ({ itemId: l.item.id, name: sizedName(l.item.name, l.size), qty: l.qty, price: priceOf(l), station: l.item.station, note: l.note })),
      );
      if (ok) {
        setSent(true);
        setSentIds((x) => (x.includes(addInto.id) ? x : [...x, addInto.id]));
        toast(L("Added {0} items to #{1}", count, addInto.number));
        return { id: addInto.id, pid: null };
      }
    }
    const pid = ensureParty();
    if (tb && pid) {
      const cur = getTable(tb.id)!.parties.find((p) => p.id === pid);
      tableActions.update(tb.id, pid, { status: "ordered", total: (cur?.total ?? 0) + subtotal });
    }
    setSent(true);
    const order = orderActions.add({
      type,
      channel: "pos",
      tableId: type === "dine-in" ? tb?.id : undefined,
      tableName: type === "dine-in" ? table : undefined,
      partyId: type === "dine-in" ? pid ?? undefined : undefined,
      customer: type === "dine-in" ? undefined : label,
      staff: me?.name ?? "Staff",
      ...(me ? { staffId: me.id } : {}),
      createdAt: new Date().toISOString(),
      status: "accepted",
      lines: lines.map((l) => ({ itemId: l.item.id, name: sizedName(l.item.name, l.size), qty: l.qty, price: priceOf(l), station: l.item.station, note: l.note })),
    });
    const kot = type === "dine-in" ? (tb && getTable(tb.id)!.parties.length > 1 ? `${table} · ${pid}` : table) : label;
    toast(L("KOT sent · {0} items for {1}", count, kot));
    if (type !== "dine-in") setSentIds((x) => [...x, order.id]);
    return { id: order.id, pid };
  };

  const Cart = (
    <div className="flex h-full flex-col">
      <div className="space-y-3 px-4 pt-4 lg:px-5 lg:pt-5">
        <Segmented
          className="w-full"
          value={type}
          onChange={setType}
          options={
            cafe
              ? [
                  { value: "takeaway", label: "Counter" },
                  { value: "delivery", label: "Delivery" },
                ]
              : [
                  { value: "dine-in", label: "Dine-in" },
                  { value: "takeaway", label: counterToo ? "Counter" : "Takeaway" },
                  { value: "delivery", label: "Delivery" },
                ]
          }
        />
        {type === "dine-in" && !cafe ? (
          <button onClick={() => setPickTable(true)} className="flex w-full items-center justify-between rounded-ctl bg-sunken/70 px-4 py-2.5 text-left">
            <span>
              <span className="block text-[12px] text-muted">{tbShared ? L("Shared table · separate bill") : L("Table")}</span>
              <span className="text-[16px] font-semibold">
                {table}
                {pty ? (tbShared ? L(" · Party {0}", pty.id) : "") : tb && tb.parties.length ? L(" · new party") : L(" · new guests")}
              </span>
            </span>
            <ChevronDown size={18} className="text-muted" />
          </button>
        ) : null}
        {type === "dine-in" && !cafe && tb && (
          <GuestCount
            value={pty ? pty.guests : newGuests}
            onChange={(n) => (pty ? tableActions.update(tb.id, pty.id, { guests: n }) : setNewGuests(n))}
            className="px-1"
          />
        )}
        {type === "dine-in" && !cafe ? null : (
          <input value={cust} onChange={(e) => setCust(e.target.value)} className="h-12 w-full rounded-ctl bg-sunken/70 px-4 text-[15px] outline-none placeholder:text-faint focus:ring-1 focus:ring-jade/40" placeholder={type === "delivery" ? L("Guest name, phone or address") : L("Guest name (optional, shows on the order)")} />
        )}
      </div>

      <div className="mt-3 flex-1 overflow-y-auto px-2 lg:px-3">
        {lines.length === 0 ? (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center px-6 text-center">
            <p className="text-[15px] font-medium">{L("No dishes yet")}</p>
            <p className="mt-1 text-[13.5px] text-muted">{L("Tap a dish to add it, or press the mic and say the order.")}</p>
          </div>
        ) : (
          lines.map((l, i) => (
            <div key={`${l.item.id}-${l.size ?? ""}-${l.note ?? ""}`} className="group flex items-start gap-3 rounded-ctl px-2 py-2.5 hover:bg-sunken/40">
              <div className="mt-1"><DietMark diet={l.item.diet} /></div>
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-medium leading-tight">{sizedName(l.item.name, l.size)}</div>
                <button onClick={() => setNoteFor(`${i}`)} className={clsx("mt-0.5 text-[12.5px]", l.note ? "font-medium text-saffron" : "text-faint hover:text-jade")}>
                  {l.note ?? L("Add note")}
                </button>
              </div>
              <div className="flex items-center gap-1 rounded-full bg-sunken p-0.5">
                <button aria-label={L("Remove one")} onClick={() => change(i, -1)} className="flex h-7 w-7 items-center justify-center rounded-full bg-surface">
                  {l.qty === 1 ? <Trash2 size={13} className="text-rose" /> : <Minus size={13} />}
                </button>
                <span className="w-5 text-center text-[14px] font-semibold tnum">{l.qty}</span>
                <button aria-label={L("Add one")} onClick={() => change(i, 1)} className="flex h-7 w-7 items-center justify-center rounded-full bg-surface">
                  <Plus size={13} />
                </button>
              </div>
              <div className="w-16 pt-1 text-right text-[14px] font-semibold tnum">{inr(l.qty * priceOf(l))}</div>
            </div>
          ))
        )}
      </div>

      <div className="pb-safe space-y-3 border-t border-line px-4 pt-3 [--safe-pb:16px] lg:px-5">
        <div className="flex items-baseline justify-between text-[13.5px] text-muted">
          <span>{count} {L("items · GST")} {gstLabel()} {L("added at checkout")}</span>
          {running > 0 && <span className="tnum">{L("Already on bill")} {inr(running)}</span>}
        </div>
        <div className="flex items-baseline justify-between">
          <span className="text-[15px] font-medium">{running > 0 ? L("Bill so far") : L("Total")}</span>
          <span className="text-[26px] font-semibold tracking-tight tnum">{inr(billTotals(chargeAmount).total)}</span>
        </div>
        <div className={clsx("grid gap-2", canCharge ? "grid-cols-2" : "grid-cols-1")}>
          {noTable && <p className="col-span-2 -mb-1 text-center text-[13px] font-medium text-saffron">{L("Pick a table first")}</p>}
          {needGuests && lines.length > 0 && !noTable && <p className="col-span-2 -mb-1 text-center text-[13px] font-medium text-saffron">{L("Choose how many guests")}</p>}
          {waitingPay && <p className="col-span-2 -mb-1 text-center text-[13px] font-medium text-saffron">{L("This bill is marked paid · waiting for the owner's OK")}</p>}
          <Button variant="tinted" size="lg" className="!px-3 whitespace-nowrap !text-[15px]" disabled={!lines.length || sent || noTable || needGuests} onClick={() => { sendKitchen(); if (backTo) router.push(backTo); }}>
            {sent ? <><Check size={18} /> {L("Sent")}</> : <><Send size={17} /> {t("sendKitchen")}</>}
          </Button>
          {canCharge && (
            <Button size="lg" className="!text-[15px]" disabled={chargeAmount === 0 || noTable || waitingPay || (needGuests && lines.length > 0 && !sent)} onClick={() => { setCartOpen(false); setPay(true); }}>
              {t("charge")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh lg:h-[calc(100dvh-24px)] lg:min-h-0">
      {/* Menu side */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-[60px] z-20 space-y-3 bg-canvas/90 lg:top-0 px-4 pb-3 pt-3 backdrop-blur-xl lg:static lg:bg-transparent lg:px-8 lg:pt-8">
          <div className="flex items-center justify-between gap-3">
            <h1 className="large-title">{t("pos")}</h1>
            {voiceOn && (
              <Button variant="tinted" size="sm" className="!rounded-full lg:hidden" onClick={() => setVoice(true)}>
                <Mic size={16} /> {L("Speak")}</Button>
            )}
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  // number + Enter: add that dish and clear, ready for the next number
                  if (e.key !== "Enter" || qNo == null || items.length !== 1) return;
                  const m = items[0];
                  if (!m.available) return;
                  if (needsChoice(m)) setCustomize(m);
                  else add(m);
                  setQ("");
                }}
                placeholder={L("Search, or type a dish number")}
                className="h-11 w-full rounded-ctl bg-surface pl-10 pr-9 text-[15px] outline-none placeholder:text-faint focus:ring-1 focus:ring-jade/40"
              />
              {q && (
                <button aria-label={L("Clear search")} onClick={() => setQ("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-faint">
                  <X size={15} />
                </button>
              )}
            </div>
            {voiceOn && (
              <Button variant="tinted" className="hidden lg:inline-flex" onClick={() => setVoice(true)}>
                <Mic size={17} /> {L("Speak order")}</Button>
            )}
          </div>
          <Chips
            value={cat}
            onChange={setCat}
            options={[{ value: "all", label: "All" }, ...cats.map((c) => ({ value: c.id, label: niceName(c.name) }))]}
          />
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-36 pt-1 lg:px-8 lg:pb-8">
          {/* the menu as rows, like the guest menu: name and price on the left, ADD / − n + on the right;
              grouped by category (when showing all), never squeezed (one column on narrow screens) */}
          {items.length === 0 && <p className="rounded-group bg-surface px-4 py-10 text-center text-[14.5px] text-muted">{L("No dishes match")}{q ? ` “${q}”` : ""}.</p>}
          <div className="space-y-4">
            {sections.map(({ id, name, list }) => (
              <section key={id}>
                {name && <h2 className="mb-1.5 px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">{name} <span className="font-medium text-faint">· {list.length}</span></h2>}
                <div className="grid gap-x-6 overflow-hidden rounded-group bg-surface px-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))]">
                  {list.map((m) => {
                    const n = qtyOf(m.id);
                    const hint = !m.available ? null : hasSizes(m) ? sizesOf(m).map((z) => z.name).join(" / ") : m.options?.some((g) => g.required) ? L("Choices") : m.tags?.[0] ?? null;
                    const tap = () => (needsChoice(m) ? setCustomize(m) : add(m));
                    return (
                      <div key={m.id} className={clsx("flex min-h-[60px] items-center gap-3 border-b border-line/70 py-2", !m.available && "opacity-50")}>
                        <button onClick={tap} disabled={!m.available} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                          <PhotoSlide item={m} className="h-10 w-10 shrink-0 rounded-[10px]" />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-start gap-1.5">
                              <span className="mt-[3px] flex shrink-0"><DietMark diet={m.diet} /></span>
                              <span className="line-clamp-2 text-[14px] font-semibold leading-snug">{dishNo.get(m.id) ? <span className="mr-1 text-[12px] font-semibold text-faint tnum">{dishNo.get(m.id)}.</span> : null}{niceName(m.name)}</span>
                            </span>
                            <span className="mt-0.5 flex items-center gap-1.5 pl-5 text-[12.5px]">
                              <span className="font-semibold tnum">{hasSizes(m) ? L("from {0}", inr(fromPrice(m))) : inr(m.price)}</span>
                              {!m.available ? <span className="font-semibold text-rose">{L("· Sold out")}</span> : hint ? <span className="truncate text-muted">· {hint}</span> : null}
                            </span>
                          </span>
                        </button>
                        {m.available &&
                          (n === 0 ? (
                            <button onClick={tap} aria-label={L("Add {0}", m.name)} className="flex h-8 w-[76px] shrink-0 items-center justify-center gap-1 rounded-[10px] text-[13px] font-extrabold tracking-wide text-jade-deep ring-1 ring-jade/35 active:scale-95">
                              {L("ADD")}<Plus size={13} strokeWidth={3} />
                            </button>
                          ) : (
                            <div className="flex h-8 w-[76px] shrink-0 items-center justify-between rounded-[10px] bg-jade-deep text-white">
                              <button aria-label={L("One less {0}", m.name)} onClick={() => lessOf(m.id)} className="flex h-8 w-7 items-center justify-center"><Minus size={14} strokeWidth={2.6} /></button>
                              <span className="text-[14px] font-bold tnum">{n}</span>
                              <button aria-label={L("One more {0}", m.name)} onClick={tap} className="flex h-8 w-7 items-center justify-center"><Plus size={14} strokeWidth={2.6} /></button>
                            </div>
                          ))}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>

      {/* Cart: side panel on desktop */}
      <aside className="hidden w-[360px] shrink-0 bg-surface lg:block xl:w-[400px] lg:rounded-r-[28px] lg:border-l lg:border-line">{Cart}</aside>

      {/* Cart bar on phones */}
      {(count > 0 || running > 0) && (
        <div className="fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-30 lg:hidden">
          <button onClick={() => setCartOpen(true)} className="flex w-full animate-pop items-center gap-3 rounded-[18px] bg-jade px-4 py-3.5 text-white shadow-float">
            <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-white/20 px-2 text-[13px] font-bold tnum">{count}</span>
            <span className="flex-1 text-left text-[15px] font-semibold">{L("View order ·")} {label}</span>
            <span className="text-[16px] font-semibold tnum">{inr(billTotals(chargeAmount).total)}</span>
          </button>
        </div>
      )}
      <Sheet open={cartOpen} onClose={() => setCartOpen(false)} title={label}>
        <div className="-mx-5 -mb-5 h-[70dvh]">{Cart}</div>
      </Sheet>

      {/* Table picker: a shared table lists each party separately */}
      <Sheet open={pickTable} onClose={() => setPickTable(false)} title={L("Choose table")} wide>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {tables.filter((tb) => !tb.joinedTo).map((tb) => {
            const st = tableState(tb);
            const pick = (pid: string | null) => {
              setTable(tb.name);
              setParty(pid);
              setNewGuests(null);
              setPickTable(false);
              setSent(false);
            };
            return (
              <div key={tb.id} className={clsx("rounded-[16px] p-3", table === tb.name ? "bg-jade-soft ring-2 ring-jade" : "bg-surface")}>
                <div className="flex items-baseline justify-between">
                  <span className="text-[18px] font-semibold">{joinedName(tb, tables)}</span>
                  <span className="text-[11.5px] text-muted">{st === "free" ? L("{0} seats", capacity(tb, tables)) : st === "reserved" ? "reserved" : L("{0} of {1} free", seatsFree(tb, tables), capacity(tb, tables))}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {tb.parties.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => pick(p.id)}
                      className={clsx("rounded-full px-2.5 py-1 text-[12.5px] font-semibold", table === tb.name && party === p.id ? "bg-jade text-white" : "bg-sunken")}
                    >
                      {tb.parties.length > 1 ? `${p.id} · ${p.guests}` : L("{0} guests", p.guests)}
                    </button>
                  ))}
                  <button onClick={() => pick(null)} className="rounded-full px-2.5 py-1 text-[12.5px] font-semibold text-jade hover:bg-jade-soft">
                    {tb.parties.length ? L("+ New party") : L("Seat here")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </Sheet>

      {/* Notes */}
      <Sheet open={noteFor !== null} onClose={() => setNoteFor(null)} title={L("Kitchen note")}>
        <div className="flex flex-wrap gap-2">
          {NOTES.map((n) => (
            <button
              key={n}
              onClick={() => {
                const idx = Number(noteFor);
                setLines((ls) => ls.map((l, i) => (i === idx ? { ...l, note: l.note === n ? undefined : n } : l)));
                setNoteFor(null);
              }}
              className="rounded-full bg-surface px-4 py-2.5 text-[15px] font-medium active:bg-sunken"
            >
              {n}
            </button>
          ))}
        </div>
      </Sheet>

      <ItemSheet item={customize} onClose={() => setCustomize(null)} onAdd={(l) => add(l.item, l.qty, l.options.join(" · ") || undefined, l.unitPrice, l.size)} />
      <VoiceOrder open={voice} onClose={() => setVoice(false)} onAdd={(ls) => ls.forEach((l) => add(l.item, l.qty, l.note, l.size?.price, l.size?.name))} />
      <Checkout
        open={pay}
        onClose={() => setPay(false)}
        subtotal={chargeAmount}
        label={label}
        seating={() => (type === "dine-in" && tb ? seatingCharge(tb.hourly, getOrders().filter((o) => o.tableId === tb.id && (o.partyId ?? "A") === (pty?.id ?? party ?? "A") && o.status !== "paid" && o.status !== "cancelled")) : null)}
        // a guest who ordered from the table QR gave a name and number: fill them in for the bill
        guest={(() => {
          const o = getOrders().find((x) => (type === "dine-in" ? !!tb && x.tableId === tb.id && (x.partyId ?? "A") === (pty?.id ?? party ?? "A") : sentIds.includes(x.id)) && x.status !== "paid" && x.status !== "cancelled" && x.guestPhone);
          return o ? { name: o.customer, phone: o.guestPhone } : undefined;
        })()}
        lines={[
          ...getOrders()
            .filter((o) => (type === "dine-in" ? !!tb && o.tableId === tb.id && (o.partyId ?? "A") === (pty?.id ?? party ?? "A") : sentIds.includes(o.id)) && o.status !== "paid" && o.status !== "cancelled")
            .flatMap((o) => o.lines.map((l) => ({ name: l.name, qty: l.qty, price: l.price }))),
          ...(sent ? [] : lines.map((l) => ({ name: sizedName(l.item.name, l.size), qty: l.qty, price: priceOf(l) }))),
        ]}
        onPaid={(payments, extra) => {
          // Anything still in the cart becomes an order first, so the sale is saved.
          const ids = [...sentIds];
          let pid: string | null = pty?.id ?? party;
          if (!sent && lines.length) {
            const r = sendKitchen();
            if (!ids.includes(r.id)) ids.push(r.id);
            pid = r.pid ?? pid;
          }
          const dineIn = type === "dine-in" && !!tb && !!pid;
          if (dineIn) partyOpenOrders(tb!.id, pid!).forEach((o) => ids.includes(o.id) || ids.push(o.id));
          const result = closeBill({
            ids,
            payments,
            by: me ? (me.role === "owner" ? `${me.name} (Owner)` : me.name) : "Staff",
            tableId: dineIn ? tb!.id : undefined,
            partyId: dineIn ? pid! : undefined,
            discount: extra?.discount,
            coupon: extra?.coupon,
            discounts: extra?.discounts,
            charges: extra?.charges,
          });
          setSentIds([]);
          setLines([]);
          setSent(false);
          setParty(null);
          setCust("");
          return result;
        }}
      />

    </div>
  );
}
