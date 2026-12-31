"use client";

import { L } from "@/lib/i18n";
// Add, rename, resize or remove the tables of the outlet on screen.
import clsx from "clsx";
import { Minus, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button, Field, Segmented, Sheet, Toggle, inputCls } from "@/components/ui";
import { useToast } from "@/components/toast";
import { useCurrentOutlet } from "@/lib/live";
import { tableActions, useTables } from "@/lib/tables";
import type { Table } from "@/lib/types";

function Count({ value, onChange, min = 1, max = 40, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string }) {
  return (
    <div className="flex items-center gap-1 rounded-full bg-sunken p-1">
      <button type="button" aria-label={L("Fewer {0}", label)} onClick={() => onChange(Math.max(min, value - 1))} className="flex h-9 w-9 items-center justify-center rounded-full bg-surface"><Minus size={16} /></button>
      <span className="w-9 text-center text-[17px] font-semibold tnum">{value}</span>
      <button type="button" aria-label={L("More {0}", label)} onClick={() => onChange(Math.min(max, value + 1))} className="flex h-9 w-9 items-center justify-center rounded-full bg-surface"><Plus size={16} /></button>
    </div>
  );
}

type Draft = { id?: string; name: string; zone: string; seats: number; hourlyOn?: boolean; rate?: string; freeMin?: string; allInArea?: boolean };

export function TableManager({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const tables = useTables();
  const outlet = useCurrentOutlet();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [bulk, setBulk] = useState<{ prefix: string; from: number; to: number; zone: string; seats: number } | null>(null);
  const [confirmDel, setConfirmDel] = useState<Table | null>(null);

  const zones = Array.from(new Set(["Indoor", "Outdoor", ...tables.map((t) => t.zone)]));
  const nameTaken = (name: string, id?: string) => tables.some((t) => t.id !== id && t.name.trim().toLowerCase() === name.trim().toLowerCase());
  const nextNumber = () => {
    const nums = tables.map((t) => Number(t.name.replace(/\D/g, ""))).filter((n) => n > 0);
    return (nums.length ? Math.max(...nums) : 0) + 1;
  };

  const draftErr = draft && (!draft.name.trim() ? "Give the table a name" : nameTaken(draft.name, draft.id) ? `${draft.name.trim()} already exists` : "");
  const bulkNames = bulk ? Array.from({ length: Math.max(0, bulk.to - bulk.from + 1) }, (_, i) => `${bulk.prefix}${bulk.from + i}`) : [];
  const bulkClash = bulkNames.find((n) => nameTaken(n));
  const bulkErr = bulk && (bulk.to < bulk.from ? "The last number must be after the first" : bulkNames.length > 60 ? "Add up to 60 at a time" : bulkClash ? `${bulkClash} already exists` : "");

  const saveDraft = () => {
    if (!draft || draftErr) return;
    // hourly seating charge: on with a rate, or off (removed)
    const rate = Math.round(Number(draft.rate) || 0);
    const hourly = draft.hourlyOn && rate > 0 ? { rate, ...(Number(draft.freeMin) > 0 ? { freeMin: Math.round(Number(draft.freeMin)) } : {}) } : null;
    let id = draft.id;
    if (id) {
      tableActions.edit(id, { name: draft.name, zone: draft.zone, seats: draft.seats, hourly });
      toast(L("{0} saved", draft.name.trim()));
    } else {
      id = tableActions.add({ name: draft.name, zone: draft.zone, seats: draft.seats, outletId: outlet.id || undefined }).id;
      if (hourly) tableActions.edit(id, { hourly });
      toast(L("{0} added", draft.name.trim()));
    }
    // the same seating charge on every table in this area (this outlet)
    if (draft.allInArea) {
      const zone = draft.zone.trim() || "Indoor";
      tables.filter((t) => t.id !== id && t.zone === zone).forEach((t) => tableActions.edit(t.id, { hourly }));
    }
    setDraft(null);
  };

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={L("Tables{0}", outlet.name ? ` · ${outlet.name}` : "")}
        footer={
          <div className="grid grid-cols-2 gap-2">
            <Button variant="tinted" onClick={() => setDraft({ name: `T${nextNumber()}`, zone: zones[0], seats: 4 })}><Plus size={16} /> {L("Add a table")}</Button>
            <Button variant="plain" className="!bg-sunken" onClick={() => { const n = nextNumber(); setBulk({ prefix: "T", from: n, to: n + 9, zone: zones[0], seats: 4 }); }}>{L("Add many")}</Button>
          </div>
        }
      >
        {tables.length === 0 ? (
          <p className="rounded-group bg-surface p-4 text-[14px] text-muted">{L("No tables in this outlet yet. Add them one by one, or many at once (for example T1 to T12).")}</p>
        ) : (
          <div className="overflow-hidden rounded-group bg-surface">
            {tables.map((t) => {
              const busy = t.parties.length > 0;
              return (
                <div key={t.id} className="flex items-center gap-3 border-b border-line/80 px-4 py-3 last:border-0">
                  <span className="flex h-10 min-w-10 items-center justify-center rounded-[12px] bg-sunken px-2 text-[15px] font-semibold">{t.name}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[14.5px] font-medium">{t.zone}</div>
                    <div className="text-[12.5px] text-muted">{t.seats} {L("seats")}{busy ? L(" · guests seated now") : ""}</div>
                  </div>
                  <button aria-label={L("Edit {0}", t.name)} onClick={() => setDraft({ id: t.id, name: t.name, zone: t.zone, seats: t.seats, hourlyOn: !!t.hourly, rate: t.hourly ? String(t.hourly.rate) : "", freeMin: t.hourly?.freeMin ? String(t.hourly.freeMin) : "" })} className="flex h-9 w-9 items-center justify-center rounded-full bg-sunken text-ink"><Pencil size={15} /></button>
                  <button
                    aria-label={L("Remove {0}", t.name)}
                    disabled={busy}
                    title={busy ? L("Guests are seated here. Close their bill first.") : undefined}
                    onClick={() => setConfirmDel(t)}
                    className={clsx("flex h-9 w-9 items-center justify-center rounded-full", busy ? "bg-sunken text-faint" : "bg-rose/10 text-rose")}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
        <p className="mt-3 px-1 text-[12.5px] text-faint">{L("Renaming a table keeps its printed QR working. Removing it stops that QR.")}</p>
      </Sheet>

      {/* one table */}
      <Sheet
        open={!!draft}
        onClose={() => setDraft(null)}
        title={draft?.id ? L("Edit {0}", tables.find((t) => t.id === draft.id)?.name ?? "table") : L("Add a table")}
        footer={<Button size="lg" className="w-full" disabled={!!draftErr} onClick={saveDraft}>{draftErr || (draft?.id ? L("Save") : L("Add table"))}</Button>}
      >
        {draft && (
          <div className="space-y-4">
            <Field label={L("Table name")} hint={L("Short, as written on the table: T1, R4, Patio 2…")}>
              <input className={inputCls} value={draft.name} maxLength={12} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoFocus />
            </Field>
            <Field label={L("Area")}>
              <div className="space-y-2">
                <Segmented value={zones.includes(draft.zone) ? draft.zone : "__other"} onChange={(v) => setDraft({ ...draft, zone: v === "__other" ? "" : v })} options={[...zones.map((z) => ({ value: z, label: z })), { value: "__other", label: "Other" }]} />
                {!zones.includes(draft.zone) && <input className={inputCls} placeholder={L("e.g. Terrace, AC hall")} value={draft.zone} onChange={(e) => setDraft({ ...draft, zone: e.target.value })} />}
              </div>
            </Field>
            <div className="flex items-center justify-between rounded-group bg-surface px-4 py-3">
              <span className="text-[15px] font-medium">{L("Seats")}</span>
              <Count value={draft.seats} onChange={(n) => setDraft({ ...draft, seats: n })} label="seats" />
            </div>
            {/* hourly seating charge (indoor / couple tables): clock starts at the first order, guests pay at the counter */}
            <div className="rounded-group bg-surface px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <span>
                  <span className="block text-[15px] font-medium">{L("Hourly seating charge")}</span>
                  <span className="block text-[12.5px] text-muted">{L("Timer starts with the first order. Guests at this table pay at the counter.")}</span>
                </span>
                <Toggle checked={!!draft.hourlyOn} onChange={(v) => setDraft({ ...draft, hourlyOn: v })} label={L("Hourly seating charge")} />
              </div>
              {draft.hourlyOn && (
                <div className="mt-3 space-y-3 border-t border-line pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <Field label={L("₹ per hour")}>
                      <input className={inputCls} inputMode="numeric" placeholder="100" value={draft.rate ?? ""} onChange={(e) => setDraft({ ...draft, rate: e.target.value.replace(/\D/g, "").slice(0, 5) })} />
                    </Field>
                    <Field label={L("Free minutes")}>
                      <input className={inputCls} inputMode="numeric" placeholder="0" value={draft.freeMin ?? ""} onChange={(e) => setDraft({ ...draft, freeMin: e.target.value.replace(/\D/g, "").slice(0, 3) })} />
                    </Field>
                  </div>
                  {!(Number(draft.rate) > 0) && <p className="text-[12.5px] text-saffron">{L("Add the rate per hour to turn it on")}</p>}
                </div>
              )}
              {(draft.hourlyOn || draft.id) && (
                <label className="mt-3 flex items-center gap-2 text-[13.5px] text-muted">
                  <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--jade))]" checked={!!draft.allInArea} onChange={(e) => setDraft({ ...draft, allInArea: e.target.checked })} />
                  {L("Same for every table in {0}", draft.zone.trim() || "Indoor")}
                </label>
              )}
            </div>
          </div>
        )}
      </Sheet>

      {/* many tables */}
      <Sheet
        open={!!bulk}
        onClose={() => setBulk(null)}
        title={L("Add many tables")}
        footer={
          <Button
            size="lg"
            className="w-full"
            disabled={!!bulkErr}
            onClick={() => {
              if (!bulk || bulkErr) return;
              const n = tableActions.addMany(bulk.prefix.trim(), bulk.from, bulk.to, bulk.zone, bulk.seats, outlet.id || undefined);
              setBulk(null);
              toast(L("{0} tables added", n));
            }}
          >
            {bulkErr || L("Add {0} tables", bulkNames.length)}
          </Button>
        }
      >
        {bulk && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              <Field label={L("Starts with")}><input className={inputCls} value={bulk.prefix} maxLength={6} onChange={(e) => setBulk({ ...bulk, prefix: e.target.value })} /></Field>
              <Field label={L("From")}><input className={inputCls} inputMode="numeric" value={bulk.from} onChange={(e) => setBulk({ ...bulk, from: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></Field>
              <Field label={L("To")}><input className={inputCls} inputMode="numeric" value={bulk.to} onChange={(e) => setBulk({ ...bulk, to: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></Field>
            </div>
            <Field label={L("Area")}>
              <div className="space-y-2">
                <Segmented value={zones.includes(bulk.zone) ? bulk.zone : "__other"} onChange={(v) => setBulk({ ...bulk, zone: v === "__other" ? "" : v })} options={[...zones.map((z) => ({ value: z, label: z })), { value: "__other", label: "Other" }]} />
                {!zones.includes(bulk.zone) && <input className={inputCls} placeholder={L("e.g. Terrace")} value={bulk.zone} onChange={(e) => setBulk({ ...bulk, zone: e.target.value })} />}
              </div>
            </Field>
            <div className="flex items-center justify-between rounded-group bg-surface px-4 py-3">
              <span className="text-[15px] font-medium">{L("Seats at each")}</span>
              <Count value={bulk.seats} onChange={(n) => setBulk({ ...bulk, seats: n })} label="seats" />
            </div>
            {bulkNames.length > 0 && bulkNames.length <= 60 && (
              <p className="px-1 text-[13px] text-muted">{L("Adds")} {bulkNames.slice(0, 3).join(", ")}{bulkNames.length > 4 ? " … " : bulkNames.length === 4 ? ", " : ""}{bulkNames.length > 3 ? bulkNames[bulkNames.length - 1] : ""}</p>
            )}
          </div>
        )}
      </Sheet>

      {/* confirm remove */}
      <Sheet
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        title={L("Remove {0}?", confirmDel?.name ?? "")}
        footer={
          <div className="grid grid-cols-2 gap-2">
            <Button variant="plain" className="!bg-sunken" onClick={() => setConfirmDel(null)}>{L("Keep")}</Button>
            <Button variant="danger" onClick={() => { if (confirmDel) { tableActions.remove(confirmDel.id); toast(L("{0} removed", confirmDel.name)); } setConfirmDel(null); }}>{L("Remove")}</Button>
          </div>
        }
      >
        <p className="text-[15px] text-muted">{L("The printed QR on")} {confirmDel?.name} {L("will stop working. Past bills stay in your reports.")}</p>
      </Sheet>
    </>
  );
}
