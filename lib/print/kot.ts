"use client";

// Kitchen tickets on paper: which lines go to which printer, and what's new since the last print.
import type { Order, OrderLine } from "@/lib/types";
import { kotPrinters, printSlip, reportPrintError, type PrinterConf, type Station } from "./printers";
import { kotSlip, type KotData, type KotKind } from "./slips";

export const STATION_NAME: Record<Station, string> = { kitchen: "Kitchen", tandoor: "Tandoor", bar: "Bar", dessert: "Dessert" };
const TYPE: Record<string, string> = { "dine-in": "Dine-in", takeaway: "Takeaway", delivery: "Delivery" };

type Line = Pick<OrderLine, "qty" | "name" | "note" | "station">;

/**
 * Print `lines` of an order as KOTs: each printer gets the lines of its stations
 * (a printer for all stations gets them all). Returns how many slips went out.
 */
export async function printKot(o: Order, where: string, lines: Line[], kind: KotKind, opts: { tapped?: boolean; reason?: string } = {}) {
  if (!lines.length) return 0;
  let sent = 0;
  for (const p of kotPrinters()) {
    const mine = p.stations.length ? lines.filter((l) => p.stations.includes(l.station)) : lines;
    if (!mine.length) continue;
    const data: KotData = {
      kind,
      where,
      number: o.number,
      typeLabel: o.channel === "qr" ? "QR order" : TYPE[o.type],
      staff: o.staff,
      at: new Date(),
      station: p.stations.length === 1 ? STATION_NAME[p.stations[0]] : undefined,
      lines: mine.map((l) => ({ qty: l.qty, name: l.name, note: l.note })),
      reason: opts.reason,
    };
    try {
      await printSlip(p, (b) => kotSlip(data, b), { tapped: opts.tapped });
      sent++;
    } catch (e) {
      reportPrintError(p as PrinterConf, e);
    }
  }
  return sent;
}
