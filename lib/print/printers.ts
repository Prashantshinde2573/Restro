"use client";

// Printers on this device: what's set up (kept in this browser), how to reach each one, and a
// queue so slips go out one at a time and in order.
//
//   Bluetooth  — Chrome on Android and computers (Web Bluetooth, BLE printers)
//   USB cable  — Chrome on Android (OTG) and computers (WebUSB)
//   Serial     — Chrome on computers: USB-serial and paired Bluetooth printers (COM ports)
//   Print dialog — any printer the device knows, through the browser's print window
//
// Nothing here runs unless someone adds a printer, so devices without one work exactly as before.
import { useSyncExternalStore } from "react";
import type { MenuItem } from "@/lib/types";
import { DOTS, type PaperWidth } from "./escpos";
import { Slip } from "./canvas-doc";
import { TextSlip } from "./text-slip";
import type { SlipBuilder } from "./slips";

type Fill = (b: SlipBuilder) => void;

export type Station = MenuItem["station"];
export type PrinterKind = "bluetooth" | "usb" | "serial" | "system";
export interface PrinterConf {
  id: string;
  name: string;
  kind: PrinterKind;
  paper: PaperWidth;
  bill: boolean;
  kot: boolean;
  /** stations this printer takes KOTs for; empty = all */
  stations: Station[];
  /** how to find it again after the page reloads */
  btId?: string;
  usb?: { vendorId: number; productId: number; serialNumber?: string };
  serial?: { usbVendorId?: number; usbProductId?: number };
}
export interface PrintSetup {
  printers: PrinterConf[];
  /** this device prints KOTs by itself when orders come in */
  autoKot: boolean;
  /** when Auto KOT was turned on: orders older than this are not printed */
  autoSince?: string;
}

const KEY = "restropi.printers.v1";
const EMPTY: PrintSetup = { printers: [], autoKot: false };
let setup: PrintSetup = EMPTY;
let loaded = false;
const subs = new Set<() => void>();
const load = () => {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) setup = { ...EMPTY, ...JSON.parse(raw) };
  } catch {}
};
let version = 0;
const emit = () => {
  version++;
  subs.forEach((f) => f());
};
export const getSetup = () => (load(), setup);
export function saveSetup(next: PrintSetup) {
  setup = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  emit();
}
export const updatePrinter = (id: string, patch: Partial<PrinterConf>) => saveSetup({ ...getSetup(), printers: getSetup().printers.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
export const removePrinter = (id: string) => {
  conns.delete(id);
  saveSetup({ ...getSetup(), printers: getSetup().printers.filter((p) => p.id !== id) });
};
export function usePrintSetup() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    getSetup,
    () => EMPTY,
  );
}
/** Re-renders when a printer connects or a slip starts waiting. */
export function usePrintVersion() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => version,
    () => 0,
  );
}

/* ---------------- what this browser can do ---------------- */
type Nav = Navigator & { bluetooth?: BtApi; usb?: UsbApi; serial?: SerialApi };
const nav = () => (typeof navigator === "undefined" ? undefined : (navigator as Nav));
export const can = () => ({
  bluetooth: !!nav()?.bluetooth,
  usb: !!nav()?.usb,
  serial: !!nav()?.serial,
});

/* ---------------- minimal typings for the browser APIs ---------------- */
interface BtChar { properties: { write: boolean; writeWithoutResponse: boolean }; writeValueWithResponse?(v: BufferSource): Promise<void>; writeValueWithoutResponse?(v: BufferSource): Promise<void>; writeValue?(v: BufferSource): Promise<void> }
interface BtService { getCharacteristics(): Promise<BtChar[]> }
interface BtServer { connected: boolean; getPrimaryServices(): Promise<BtService[]> }
interface BtDevice { id: string; name?: string; gatt?: { connected: boolean; connect(): Promise<BtServer> }; addEventListener(t: string, f: () => void): void }
interface BtApi { requestDevice(o: object): Promise<BtDevice>; getDevices?(): Promise<BtDevice[]> }
interface UsbEndpoint { direction: "in" | "out"; type: string; endpointNumber: number }
interface UsbAlt { interfaceClass: number; endpoints: UsbEndpoint[] }
interface UsbIface { interfaceNumber: number; alternate: UsbAlt; claimed: boolean }
interface UsbDevice { vendorId: number; productId: number; serialNumber?: string; productName?: string; opened: boolean; configuration: { interfaces: UsbIface[] } | null; open(): Promise<void>; selectConfiguration(n: number): Promise<void>; claimInterface(n: number): Promise<void>; transferOut(ep: number, d: BufferSource): Promise<unknown> }
interface UsbApi { requestDevice(o: object): Promise<UsbDevice>; getDevices(): Promise<UsbDevice[]> }
interface SerialPort { getInfo(): { usbVendorId?: number; usbProductId?: number }; open(o: object): Promise<void>; writable: WritableStream<Uint8Array> | null; readable: unknown }
interface SerialApi { requestPort(o?: object): Promise<SerialPort>; getPorts(): Promise<SerialPort[]> }

// common services thermal printers write through (Bluetooth LE)
const BT_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "0000fff0-0000-1000-8000-00805f9b34fb",
  "0000fee7-0000-1000-8000-00805f9b34fb",
  "0000ae30-0000-1000-8000-00805f9b34fb",
  "0000ae00-0000-1000-8000-00805f9b34fb",
  "0000ff12-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "6e400001-b5a3-f393-e0a9-e50e24dcca9e",
];

/* ---------------- connections ---------------- */
type Conn = { write(b: Uint8Array): Promise<void>; alive(): boolean };
const conns = new Map<string, Conn>();
const btDevices = new Map<string, BtDevice>(); // picked in this session
const usbDevices = new Map<string, UsbDevice>();
const serialPorts = new Map<string, SerialPort>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const newId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Needs a tap on the screen first (the browser asks the person to pick the printer again). */
export class NeedsTap extends Error {}

async function btConnect(dev: BtDevice): Promise<Conn> {
  const server = await dev.gatt!.connect();
  let ch: BtChar | null = null;
  for (const s of await server.getPrimaryServices()) {
    for (const c of await s.getCharacteristics()) {
      if (c.properties.write || c.properties.writeWithoutResponse) {
        ch = c;
        break;
      }
    }
    if (ch) break;
  }
  if (!ch) throw new Error("This printer didn't offer a way to print over Bluetooth");
  const c = ch;
  const withResp = c.properties.write;
  return {
    alive: () => !!dev.gatt?.connected,
    async write(b) {
      // small pieces: cheap printers drop data that comes too fast
      const step = withResp ? 180 : 100;
      for (let i = 0; i < b.length; i += step) {
        const part = b.slice(i, i + step);
        if (withResp && c.writeValueWithResponse) await c.writeValueWithResponse(part);
        else if (c.writeValueWithoutResponse) {
          await c.writeValueWithoutResponse(part);
          await sleep(6);
        } else await c.writeValue!(part);
      }
    },
  };
}

async function usbConnect(d: UsbDevice): Promise<Conn> {
  if (!d.opened) await d.open();
  if (!d.configuration) await d.selectConfiguration(1);
  const ifaces = d.configuration!.interfaces;
  const pick = ifaces.find((i) => i.alternate.interfaceClass === 7 && i.alternate.endpoints.some((e) => e.direction === "out")) ?? ifaces.find((i) => i.alternate.endpoints.some((e) => e.direction === "out" && e.type === "bulk"));
  if (!pick) throw new Error("No printer found on this USB device");
  if (!pick.claimed) await d.claimInterface(pick.interfaceNumber);
  const ep = pick.alternate.endpoints.find((e) => e.direction === "out")!.endpointNumber;
  return {
    alive: () => d.opened,
    async write(b) {
      for (let i = 0; i < b.length; i += 4096) await d.transferOut(ep, b.slice(i, i + 4096));
    },
  };
}

async function serialConnect(p: SerialPort): Promise<Conn> {
  if (!p.writable) await p.open({ baudRate: 9600 });
  return {
    alive: () => !!p.writable,
    async write(b) {
      const w = p.writable!.getWriter();
      try {
        for (let i = 0; i < b.length; i += 2048) await w.write(b.slice(i, i + 2048));
      } finally {
        w.releaseLock();
      }
    },
  };
}

/** Pick a new printer (opens the browser's chooser; must follow a tap). */
export async function addPrinter(kind: PrinterKind): Promise<PrinterConf> {
  const id = newId();
  const base = { id, kind, paper: 58 as PaperWidth, bill: true, kot: true, stations: [] as Station[] };
  let conf: PrinterConf;
  if (kind === "bluetooth") {
    const dev = await nav()!.bluetooth!.requestDevice({ acceptAllDevices: true, optionalServices: BT_SERVICES });
    btDevices.set(id, dev);
    conf = { ...base, name: dev.name || "Bluetooth printer", btId: dev.id };
    conns.set(id, await btConnect(dev));
  } else if (kind === "usb") {
    const dev = await nav()!.usb!.requestDevice({ filters: [{ classCode: 7 }, { classCode: 0xff }] });
    usbDevices.set(id, dev);
    conf = { ...base, name: dev.productName || "USB printer", usb: { vendorId: dev.vendorId, productId: dev.productId, serialNumber: dev.serialNumber } };
    conns.set(id, await usbConnect(dev));
  } else if (kind === "serial") {
    const port = await nav()!.serial!.requestPort();
    serialPorts.set(id, port);
    conf = { ...base, name: "Printer (COM port)", serial: port.getInfo() };
    conns.set(id, await serialConnect(port));
  } else {
    conf = { ...base, paper: 80, name: "Print window" };
  }
  saveSetup({ ...getSetup(), printers: [...getSetup().printers, conf] });
  return conf;
}

/** Reach a saved printer: reuse the link, find it again quietly, or (after a tap) ask the browser. */
async function connect(p: PrinterConf, tapped: boolean): Promise<Conn> {
  const have = conns.get(p.id);
  if (have?.alive()) return have;
  let c: Conn | null = null;
  if (p.kind === "bluetooth") {
    let dev = btDevices.get(p.id);
    if (!dev && nav()?.bluetooth?.getDevices) dev = (await nav()!.bluetooth!.getDevices!()).find((d) => d.id === p.btId);
    if (!dev) {
      if (!tapped) throw new NeedsTap();
      dev = await nav()!.bluetooth!.requestDevice({ acceptAllDevices: true, optionalServices: BT_SERVICES });
      updatePrinter(p.id, { btId: dev.id });
    }
    btDevices.set(p.id, dev);
    c = await btConnect(dev);
  } else if (p.kind === "usb") {
    let dev = usbDevices.get(p.id) ?? (await nav()?.usb?.getDevices())?.find((d) => d.vendorId === p.usb?.vendorId && d.productId === p.usb?.productId && (!p.usb?.serialNumber || d.serialNumber === p.usb.serialNumber));
    if (!dev) {
      if (!tapped) throw new NeedsTap();
      dev = await nav()!.usb!.requestDevice({ filters: [{ classCode: 7 }, { classCode: 0xff }] });
    }
    usbDevices.set(p.id, dev);
    c = await usbConnect(dev);
  } else if (p.kind === "serial") {
    const ports = (await nav()?.serial?.getPorts()) ?? [];
    let port = serialPorts.get(p.id) ?? ports.find((x) => x.getInfo().usbVendorId === p.serial?.usbVendorId && x.getInfo().usbProductId === p.serial?.usbProductId) ?? (ports.length === 1 ? ports[0] : undefined);
    if (!port) {
      if (!tapped) throw new NeedsTap();
      port = await nav()!.serial!.requestPort();
    }
    serialPorts.set(p.id, port);
    c = await serialConnect(port);
  }
  if (!c) throw new Error("Not a direct printer");
  conns.set(p.id, c);
  emit();
  return c;
}
export const isConnected = (id: string) => !!conns.get(id)?.alive();

/* ---------------- printing ---------------- */
const queues = new Map<string, Promise<unknown>>();

/**
 * Print a slip on a printer (one job at a time per printer). A direct printer gets plain English
 * text in its own font (works on every model); the print window gets the same lines as a picture.
 */
export function printSlip(p: PrinterConf, fill: Fill, opts: { tapped?: boolean; copies?: number } = {}): Promise<void> {
  const run = async () => {
    if (p.kind === "system") {
      const pic = new Slip(DOTS[p.paper]);
      fill(pic);
      return printViaDialog(pic.render(), p.paper);
    }
    const t = new TextSlip(p.paper);
    fill(t);
    const bytes = t.bytes();
    const c = await connect(p, !!opts.tapped);
    for (let i = 0; i < Math.max(1, opts.copies ?? 1); i++) await c.write(bytes);
  };
  const prev = queues.get(p.id) ?? Promise.resolve();
  const job = prev.catch(() => {}).then(run);
  queues.set(p.id, job);
  return job.catch((e) => {
    conns.delete(p.id); // reconnect next time
    // keep the slip: it prints when the printer is back (a tap on "Connect")
    pending.push({ id: p.id, fill, copies: opts.copies });
    emit();
    throw e;
  });
}

/* ---------------- slips waiting for a printer ---------------- */
const pending: { id: string; fill: Fill; copies?: number }[] = [];
export const pendingCount = (id?: string) => pending.filter((j) => !id || j.id === id).length;
/** After a tap: connect the printer and print what waited for it, oldest first. */
export async function retryPending(id: string) {
  const p = getSetup().printers.find((x) => x.id === id);
  const jobs = pending.filter((j) => j.id === id);
  if (!p) {
    pending.splice(0, pending.length, ...pending.filter((j) => j.id !== id));
    return emit();
  }
  pending.splice(0, pending.length, ...pending.filter((j) => j.id !== id));
  emit();
  if (!jobs.length) return void (await connect(p, true));
  for (const j of jobs) await printSlip(p, j.fill, { tapped: true, copies: j.copies });
}
export const dropPending = (id: string) => {
  pending.splice(0, pending.length, ...pending.filter((j) => j.id !== id));
  emit();
};
/** Connect now (after a tap), e.g. from the Printers screen. */
export const connectNow = (id: string) => {
  const p = getSetup().printers.find((x) => x.id === id);
  return p ? connect(p, true).then(() => emit()) : Promise.resolve();
};

/** The browser's print window, through a hidden frame (no pop-up): the slip as one picture. */
function printViaDialog(cv: HTMLCanvasElement, paper: PaperWidth) {
  return new Promise<void>((resolve) => {
    const f = document.createElement("iframe");
    f.setAttribute("aria-hidden", "true");
    f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
    document.body.appendChild(f);
    const doc = f.contentDocument!;
    doc.open();
    doc.write(`<!doctype html><html><head><style>@page{size:${paper}mm auto;margin:2mm}body{margin:0}img{width:100%;display:block}</style></head><body><img src="${cv.toDataURL("image/png")}"></body></html>`);
    doc.close();
    const img = doc.querySelector("img")!;
    const go = () => {
      f.contentWindow!.focus();
      f.contentWindow!.print();
      setTimeout(() => {
        f.remove();
        resolve();
      }, 1000);
    };
    if (img.complete) go();
    else img.onload = go;
  });
}

/** Printers for bills / for KOTs of a station on this device. */
export const billPrinters = () => getSetup().printers.filter((p) => p.bill);
export const kotPrinters = (station?: Station) => getSetup().printers.filter((p) => p.kot && (!station || !p.stations.length || p.stations.includes(station)));

/** Problems are shown by the app (a toast with a way to reconnect). */
export const PRINT_ERROR = "restropi:print-error";
export function reportPrintError(p: PrinterConf, e: unknown) {
  const msg = e instanceof NeedsTap ? "tap" : e instanceof Error ? e.message : String(e);
  window.dispatchEvent(new CustomEvent(PRINT_ERROR, { detail: { id: p.id, name: p.name, msg } }));
}
