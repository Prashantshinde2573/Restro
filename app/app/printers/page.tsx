"use client";

// Printers on this phone or computer: add a Bluetooth / USB printer, pick 58 or 80 mm, choose
// what it prints (bills, KOTs, which stations), test it, and turn on Auto KOT for the kitchen.
import { L } from "@/lib/i18n";
import clsx from "clsx";
import { Bluetooth, Check, ChefHat, Monitor, Printer, ReceiptText, Trash2, Usb } from "lucide-react";
import { useState } from "react";
import { Button, Page, PageHeader, Segmented, Toggle } from "@/components/ui";
import { useToast } from "@/components/toast";
import {
  addPrinter, can, connectNow, getSetup, isConnected, pendingCount, printSlip, removePrinter, reportPrintError, retryPending, saveSetup, updatePrinter, usePrintSetup, usePrintVersion,
  type PrinterConf, type PrinterKind, type Station,
} from "@/lib/print/printers";
import { testSlip } from "@/lib/print/slips";
import { STATION_NAME } from "@/lib/print/kot";

const STATIONS = Object.keys(STATION_NAME) as Station[];

export default function PrintersPage() {
  const toast = useToast();
  const setup = usePrintSetup();
  usePrintVersion();
  const [adding, setAdding] = useState<PrinterKind | null>(null);
  const c = can();
  const direct = c.bluetooth || c.usb || c.serial;

  const add = async (kind: PrinterKind) => {
    setAdding(kind);
    try {
      const p = await addPrinter(kind);
      toast(L("{0} added", p.name));
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      if (!/cancel|chosen|selected/i.test(m)) toast(m ? L("Couldn't connect: {0}", m) : L("Couldn't connect. Turn the printer on and try again."));
    } finally {
      setAdding(null);
    }
  };
  const test = (p: PrinterConf) =>
    printSlip(p, (b) => testSlip(p.name, p.paper, b), { tapped: true })
      .then(() => toast(L("Test print sent to {0}", p.name)))
      .catch((e) => reportPrintError(p, e));
  const autoKot = (on: boolean) => saveSetup({ ...getSetup(), autoKot: on, ...(on ? { autoSince: new Date().toISOString() } : {}) });
  const kotCount = setup.printers.filter((p) => p.kot).length;

  return (
    <>
      <PageHeader title={L("Printers")} subtitle={L("For this phone or computer")} />
      <Page>
        <div className="mx-auto max-w-[720px] space-y-6">
          {!direct && (
            <p className="rounded-group bg-saffron-soft px-4 py-3 text-[13.5px] leading-snug">
              {L("This browser can't connect to a printer directly. Use Chrome on an Android phone or a computer. Bills still print here through the print window.")}
            </p>
          )}

          {/* add */}
          <section className="rounded-group bg-surface p-4">
            <h2 className="text-[15px] font-semibold">{L("Add a printer")}</h2>
            <p className="mt-0.5 text-[13px] text-muted">{L("Turn the printer on. Any receipt or kitchen printer works, small (58 mm) or big (80 mm).")}</p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { k: "bluetooth" as const, icon: Bluetooth, label: "Bluetooth", ok: c.bluetooth },
                { k: "usb" as const, icon: Usb, label: "USB cable", ok: c.usb },
                { k: "serial" as const, icon: Usb, label: "COM port", ok: c.serial },
                { k: "system" as const, icon: Monitor, label: "Print window", ok: true },
              ]
                .filter((x) => x.ok)
                .map((x) => (
                  <button
                    key={x.k}
                    disabled={!!adding}
                    onClick={() => add(x.k)}
                    className="flex h-[76px] flex-col items-center justify-center gap-1.5 rounded-ctl bg-sunken/70 text-[13.5px] font-semibold transition hover:bg-jade-soft hover:text-jade-deep disabled:opacity-60"
                  >
                    <x.icon size={20} className={adding === x.k ? "animate-pulse text-jade" : ""} />
                    {L(x.label)}
                  </button>
                ))}
            </div>
            {c.serial && <p className="mt-2 text-[12px] text-muted">{L("COM port: for USB-serial printers, or a Bluetooth printer paired in Windows/Mac settings.")}</p>}
          </section>

          {/* printers */}
          {setup.printers.map((p) => {
            const on = p.kind === "system" || isConnected(p.id);
            const waiting = pendingCount(p.id);
            return (
              <section key={p.id} className="rounded-group bg-surface p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-jade-soft text-jade">
                    {p.kind === "bluetooth" ? <Bluetooth size={18} /> : p.kind === "system" ? <Monitor size={18} /> : p.kind === "usb" ? <Usb size={18} /> : <Printer size={18} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <input
                      value={p.name}
                      onChange={(e) => updatePrinter(p.id, { name: e.target.value })}
                      aria-label={L("Printer name")}
                      className="w-full truncate bg-transparent text-[15.5px] font-semibold outline-none focus:underline"
                    />
                    <div className={clsx("text-[12.5px]", on ? "text-jade" : "text-muted")}>
                      {p.kind === "system" ? L("Through the print window") : on ? L("Connected") : L("Not connected")}
                      {waiting > 0 && <span className="text-saffron"> · {L("{0} waiting", waiting)}</span>}
                    </div>
                  </div>
                  {p.kind !== "system" && !on && (
                    <Button size="sm" variant="tinted" onClick={() => (waiting ? retryPending(p.id) : connectNow(p.id)).catch((e) => reportPrintError(p, e))}>
                      {waiting ? L("Print now") : L("Connect")}
                    </Button>
                  )}
                </div>

                <div className="mt-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[14px]">{L("Paper")}</span>
                    <Segmented value={String(p.paper)} onChange={(v) => updatePrinter(p.id, { paper: Number(v) as 58 | 80 })} options={[{ value: "58", label: "58 mm" }, { value: "80", label: "80 mm" }]} />
                  </div>
                  <label className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-[14px]"><ReceiptText size={16} className="text-muted" /> {L("Bills")}</span>
                    <Toggle checked={p.bill} onChange={(v) => updatePrinter(p.id, { bill: v })} label={L("Bills")} />
                  </label>
                  <label className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-[14px]"><ChefHat size={16} className="text-muted" /> {L("Kitchen tickets (KOT)")}</span>
                    <Toggle checked={p.kot} onChange={(v) => updatePrinter(p.id, { kot: v })} label={L("Kitchen tickets (KOT)")} />
                  </label>
                  {p.kot && (
                    <div>
                      <div className="mb-1.5 text-[12.5px] text-muted">{L("KOTs for")}</div>
                      <div className="flex flex-wrap gap-1.5">
                        <Chip on={!p.stations.length} onClick={() => updatePrinter(p.id, { stations: [] })}>{L("All")}</Chip>
                        {STATIONS.map((s) => (
                          <Chip
                            key={s}
                            on={p.stations.includes(s)}
                            onClick={() => updatePrinter(p.id, { stations: p.stations.includes(s) ? p.stations.filter((x) => x !== s) : [...p.stations, s] })}
                          >
                            {L(STATION_NAME[s])}
                          </Chip>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex gap-2">
                  <Button size="sm" variant="plain" className="flex-1" onClick={() => test(p)}><Printer size={15} /> {L("Test print")}</Button>
                  <Button size="sm" variant="plain" onClick={() => { removePrinter(p.id); toast(L("Printer removed")); }} aria-label={L("Remove printer")}><Trash2 size={15} /></Button>
                </div>
              </section>
            );
          })}

          {/* auto KOT */}
          {setup.printers.length > 0 && (
            <section className="rounded-group bg-surface p-4">
              <label className="flex items-center justify-between gap-3">
                <span>
                  <span className="block text-[15px] font-semibold">{L("Auto print KOT")}</span>
                  <span className="mt-0.5 block text-[13px] text-muted">{L("New orders, add-ons and cancelled dishes print by themselves on this device. Keep Restropi open here.")}</span>
                </span>
                <Toggle checked={setup.autoKot} onChange={autoKot} label={L("Auto print KOT")} />
              </label>
              {setup.autoKot && !kotCount && <p className="mt-2 text-[12.5px] text-rose">{L("Turn on Kitchen tickets for a printer above.")}</p>}
              {setup.autoKot && kotCount > 0 && <p className="mt-2 flex items-center gap-1.5 text-[12.5px] text-jade"><Check size={14} /> {L("On. Turn it on in one device only, or KOTs print twice.")}</p>}
            </section>
          )}
        </div>
      </Page>
    </>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={clsx("rounded-full px-3 py-1.5 text-[12.5px] font-semibold ring-1 transition", on ? "bg-ink text-canvas ring-ink" : "bg-surface ring-line hover:bg-sunken")}>
      {children}
    </button>
  );
}
