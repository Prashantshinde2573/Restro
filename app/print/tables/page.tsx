"use client";

// Printable table QR cards: each card is 4 × 6 inches (4 wide, 6 tall), one card per page,
// for 4×6 photo paper or a print shop. ?t=<tableId> opens with just that one.
import { hasCounter, hasTables } from "@/lib/access";
import clsx from "clsx";
import Link from "next/link";
import { useRouter } from "next/navigation";
import "@fontsource-variable/fraunces";
import { ChevronLeft, ChevronRight, ConciergeBell, Printer, QrCode, ScanLine, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { ScanQr } from "@/components/qr";
import { Button } from "@/components/ui";
import { useCloud } from "@/lib/cloud";
import { useAccount, useCurrentOutlet } from "@/lib/live";
import { useTables } from "@/lib/tables";

type Item = { id: string; title: string; sub: string; value: string };

export default function PrintTables() {
  const cloud = useCloud();
  const router = useRouter();
  const account = useAccount();
  const outlet = useCurrentOutlet();
  const all = useTables();
  const [only, setOnly] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  // "QR only": print just the code and the table name, no design
  const [plain, setPlain] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    setOnly(new URLSearchParams(window.location.search).get("t"));
  }, []);
  useEffect(() => {
    if (cloud.status === "signedOut") router.replace("/login");
  }, [cloud.status, router]);

  const url = (id: string) => `${origin}/order/${id}${cloud.rid ? `?r=${cloud.rid}` : ""}`;
  const counterUrl = `${origin}/order/counter?${cloud.rid ? `r=${cloud.rid}&` : ""}o=${outlet.id}`;
  const items: Item[] = [
    ...(hasCounter(outlet) ? [{ id: "counter", title: "Order here", sub: "Counter", value: counterUrl }] : []),
    ...all.map((t) => ({ id: t.id, title: t.name, sub: "Table", value: url(t.id) })),
  ];
  const shown = only ? items.filter((i) => i.id === only) : items;

  /** Print one card on its own, then come back to the full list. */
  const printOne = (id: string) => {
    setOnly(id);
    window.history.replaceState(null, "", `?t=${encodeURIComponent(id)}`);
    window.setTimeout(() => window.print(), 300);
  };
  const showAll = () => {
    setOnly(null);
    window.history.replaceState(null, "", window.location.pathname);
  };

  return (
    <div className="min-h-dvh bg-canvas print:bg-white">
      <header className="sticky top-0 z-10 border-b border-line/70 bg-canvas/90 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-5 py-3">
          <Link href="/app/tables" className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full hover:bg-sunken" aria-label="Back"><ChevronLeft size={22} /></Link>
          <div className="min-w-0 flex-1">
            <h1 className="text-[20px] font-semibold tracking-tight">{only ? "Print one QR" : "QR codes"}</h1>
            <p className="truncate text-[13px] text-muted">
              {account.name}{outlet.name ? ` · ${outlet.name}` : ""} · {only ? "1 card" : `${shown.length} cards`} · 4 × 6 inch, one per page
            </p>
          </div>
          <Button variant="tinted" onClick={() => setPlain((v) => !v)} aria-pressed={plain}>
            <QrCode size={16} /> {plain ? "Full design" : "QR only"}
          </Button>
          {only ? (
            <>
              <Button variant="tinted" onClick={showAll}>Show all</Button>
              <Button onClick={() => window.print()} disabled={!origin}><Printer size={16} /> Print this QR</Button>
            </>
          ) : (
            <Button onClick={() => window.print()} disabled={!origin || !shown.length}><Printer size={16} /> Print all ({shown.length})</Button>
          )}
        </div>
      </header>

      {!only && shown.length > 1 && (
        <p className="mx-auto max-w-5xl px-5 pt-4 text-[13.5px] text-muted print:hidden">Need just one? Tap <b className="text-ink">Print this</b> under that card.</p>
      )}

      <main className={clsx("qr-sheet mx-auto px-5 pb-12 pt-4", only ? "qr-single max-w-md" : "grid max-w-5xl grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3")}>
        {origin &&
          shown.map((i) => (
            <div key={i.id} className="qr-cell flex flex-col items-center gap-2">
              {plain ? <PlainCard item={i} /> : <Card item={i} brand={account.name} outlet={outlet.name} logo={account.logo} />}
              {!only && (
                <button onClick={() => printOne(i.id)} className="flex items-center gap-1.5 rounded-full bg-surface px-4 py-2 text-[14px] font-semibold text-jade ring-1 ring-line hover:bg-jade-soft print:hidden">
                  <Printer size={15} /> Print this
                </button>
              )}
            </div>
          ))}
        {!all.length && hasTables(outlet) && (
          <p className="col-span-full rounded-group bg-surface p-6 text-center text-muted print:hidden">No tables yet. Add them in Tables → Manage tables.</p>
        )}
      </main>

      <style>{`
        .qr-card { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        @media print {
          /* one 4 × 6 inch card per page (4 wide, 6 tall) */
          @page { size: 4in 6in; margin: 0; }
          html, body { background: #fff !important; margin: 0 !important; }
          .qr-sheet { display: block !important; padding: 0 !important; margin: 0 !important; max-width: none !important; }
          .qr-cell { display: block !important; width: 4in; height: 6in; overflow: hidden; break-after: page; page-break-after: always; break-inside: avoid; }
          .qr-cell:last-child { break-after: auto; page-break-after: auto; }
          .qr-card { width: 4in !important; height: 6in !important; max-width: none !important; border-radius: 0 !important; box-shadow: none !important; outline: none !important; }
        }
      `}</style>
    </div>
  );
}

const GREEN = "#123F31";
const GOLD = "#B8955A";
const CREAM = "#F7F2E8";
const serif = { fontFamily: '"Fraunces Variable", Georgia, serif' };

/** One table card: dark green band with the café's name, TABLE + name, QR in a frame, three steps, footer band. */
function Card({ item, brand, outlet, logo }: { item: Item; brand: string; outlet?: string; logo?: string }) {
  return (
    <div className="qr-card relative flex w-full max-w-[340px] flex-col overflow-hidden rounded-[22px] text-center shadow-[0_14px_40px_-14px_rgba(18,63,49,.45)] ring-1 ring-black/5 print:aspect-auto print:max-w-none print:rounded-none" style={{ background: CREAM }}>
      {/* top band with a wave edge */}
      <div className="relative shrink-0 px-6 pb-7 pt-4 text-white" style={{ background: GREEN }}>
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" className="mx-auto mb-1.5 h-9 w-9 rounded-full bg-white object-contain p-0.5" />
        ) : (
          <svg viewBox="0 0 24 24" className="mx-auto mb-1 h-6 w-6" fill="none" stroke={GOLD} strokeWidth="1.4" strokeLinecap="round" aria-hidden><path d="M5 19C9 15 13 9 19 5M8 15c-2-1-3-3-2-6 3 0 5 1 6 3M12 11c0-3 1-5 4-6 1 3 0 5-2 7" /></svg>
        )}
        <div className="truncate text-[27px] font-medium leading-tight" style={serif}>{brand || "Your restaurant"}</div>
        {outlet && <div className="mt-1 truncate text-[10.5px] font-semibold uppercase tracking-[0.28em]" style={{ color: GOLD }}>{outlet}</div>}
        <svg viewBox="0 0 340 24" preserveAspectRatio="none" className="absolute inset-x-0 -bottom-px h-6 w-full" aria-hidden>
          <path d="M0 24V10C90 -4 200 26 340 8V24Z" fill={CREAM} />
          <path d="M0 10C90 -4 200 26 340 8" fill="none" stroke={GOLD} strokeWidth="1.5" />
        </svg>
      </div>

      <div className="flex flex-1 flex-col items-center justify-evenly gap-2 px-6 py-3">
        {/* TABLE / name */}
        <div className="w-full">
          <div className="flex items-center justify-center gap-3 text-[11px] font-semibold uppercase tracking-[0.35em]" style={{ color: "#8A7552" }}>
            <span className="h-px w-10" style={{ background: GOLD }} />{item.sub}<span className="h-px w-10" style={{ background: GOLD }} />
          </div>
          <div className="mt-0.5 max-w-full truncate text-[44px] font-semibold leading-none" style={{ ...serif, color: GREEN }}>{item.title}</div>
        </div>

        {/* QR in a white box with corner marks */}
        <div className="relative p-2">
          {(["left-0 top-0 border-l-2 border-t-2 rounded-tl-[14px]", "right-0 top-0 border-r-2 border-t-2 rounded-tr-[14px]", "bottom-0 left-0 border-b-2 border-l-2 rounded-bl-[14px]", "bottom-0 right-0 border-b-2 border-r-2 rounded-br-[14px]"] as const).map((c) => (
            <span key={c} className={clsx("absolute h-7 w-7", c)} style={{ borderColor: GREEN }} />
          ))}
          <div className="rounded-[14px] bg-white p-2.5 shadow-[0_6px_18px_-8px_rgba(0,0,0,.25)]">
            <ScanQr value={item.value} size={140} label={`${item.sub} ${item.title} QR`} className="block h-auto w-[140px] print:w-[2.1in]" />
          </div>
        </div>

        <div className="text-[17px] font-medium leading-snug print:text-[19px]" style={{ ...serif, color: "#1E2A25" }}>Scan to see the menu &amp; order</div>

        {/* three steps */}
        <div className="flex w-full items-start justify-center gap-1">
          {([[ScanLine, "Scan"], [ConciergeBell, "Order"], [Smartphone, "Pay by UPI"]] as const).map(([Icon, label], i) => (
            <div key={label} className="flex items-start gap-1">
              {i > 0 && <ChevronRight size={14} className="mt-3.5 shrink-0" style={{ color: "#9AA39E" }} />}
              <div className="flex w-[70px] flex-col items-center gap-1">
                <span className="flex h-10 w-10 items-center justify-center rounded-full" style={{ background: "#E8ECE4" }}><Icon size={18} style={{ color: GREEN }} /></span>
                <span className="whitespace-nowrap text-[11.5px] font-semibold" style={{ color: "#1E2A25" }}>{label}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* bottom band */}
      <div className="relative shrink-0 px-5 pb-3 pt-5 text-[10.5px] text-white/80" style={{ background: GREEN }}>
        <svg viewBox="0 0 340 20" preserveAspectRatio="none" className="absolute inset-x-0 -top-px h-5 w-full" aria-hidden>
          <path d="M0 0H340V8C230 22 110 -2 0 14Z" fill={CREAM} />
          <path d="M340 8C230 22 110 -2 0 14" fill="none" stroke={GOLD} strokeWidth="1.5" />
        </svg>
        <div className="flex items-center justify-center gap-2">
          <QrCode size={11} /> No app needed <span className="opacity-50">|</span> Powered by
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/restropi-logo-light.png" alt="Restropi" className="h-3.5 w-auto" />
        </div>
      </div>
    </div>
  );
}

/** QR only: the code and the table name, nothing else. */
function PlainCard({ item }: { item: Item }) {
  return (
    <div className="qr-card flex aspect-[2/3] w-full max-w-[340px] flex-col items-center justify-center gap-4 rounded-[22px] bg-white ring-1 ring-black/5 print:aspect-auto print:max-w-none print:rounded-none print:ring-0">
      <ScanQr value={item.value} size={240} label={`${item.sub} ${item.title} QR`} className="block h-auto w-[240px] print:w-[3.2in]" />
      <div className="text-[22px] font-semibold text-[#14201C]">{item.sub === "Table" ? `Table ${item.title}` : item.title}</div>
    </div>
  );
}
