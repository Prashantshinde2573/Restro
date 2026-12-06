"use client";

// At billing: pick the regular guest whose khata this bill goes on (or add a new one).
import clsx from "clsx";
import { Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { L } from "@/lib/i18n";
import { inr } from "@/lib/format";
import { cleanPhone, khataActions, useKhataAccounts, useKhataEntries } from "@/lib/khata";
import { balances } from "@/lib/khata-math";
import { Button, inputCls } from "./ui";
import type { KhataAccount } from "@/lib/types";

export function KhataPicker({ outletId, by, value, onChange }: { outletId: string; by: string; value: KhataAccount | null; onChange: (a: KhataAccount | null) => void }) {
  const accounts = useKhataAccounts();
  const entries = useKhataEntries();
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const bal = useMemo(() => balances(entries), [entries]);
  const mine = accounts.filter((a) => a.outletId === outletId && !a.closed);
  const term = q.trim().toLowerCase();
  const list = mine
    .filter((a) => !term || a.name.toLowerCase().includes(term) || a.phone.includes(term.replace(/\D/g, "") || "~"))
    .sort((a, b) => (bal.get(b.id)?.lastAt ?? b.createdAt).localeCompare(bal.get(a.id)?.lastAt ?? a.createdAt))
    .slice(0, 8);
  const phoneOk = cleanPhone(phone).length === 10;
  const dupe = phoneOk && mine.find((a) => a.phone === cleanPhone(phone));

  if (value) {
    const b = bal.get(value.id);
    return (
      <div className="flex items-center gap-3 rounded-group bg-surface p-4">
        <div className="flex-1">
          <div className="text-[16px] font-semibold">{value.name}</div>
          <div className="text-[13px] text-muted">{value.phone || L("No number")} · {L("Due now")} {inr(b?.due ?? 0)}</div>
        </div>
        <button className="text-[14px] font-semibold text-jade" onClick={() => onChange(null)}>{L("Change")}</button>
      </div>
    );
  }
  if (adding) {
    return (
      <div className="space-y-3 rounded-group bg-surface p-4">
        <div className="text-[15px] font-semibold">{L("New khata")}</div>
        <input className={inputCls} autoFocus placeholder={L("Guest's name")} value={name} onChange={(e) => setName(e.target.value)} />
        <input className={inputCls} inputMode="tel" placeholder={L("WhatsApp number (10 digits)")} value={phone} onChange={(e) => setPhone(e.target.value)} />
        {phone && !phoneOk && <p className="text-[13px] text-rose">{L("Enter a 10-digit mobile number.")}</p>}
        {dupe && <p className="text-[13px] text-rose">{L("{0} already has a khata with this number.", dupe.name)}</p>}
        <div className="flex gap-2">
          <Button variant="tinted" className="flex-1" onClick={() => setAdding(false)}>{L("Back")}</Button>
          <Button
            className="flex-1"
            disabled={name.trim().length < 2 || !phoneOk || !!dupe}
            onClick={() => {
              const a = khataActions.add({ name, phone, outletId, by });
              setAdding(false);
              setName("");
              setPhone("");
              onChange(a);
            }}
          >
            {L("Add and use")}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-group bg-surface">
      <div className="flex items-center gap-2 border-b border-line/80 px-4 py-2.5">
        <Search size={16} className="text-muted" />
        <input className="h-9 flex-1 bg-transparent text-[15px] outline-none" placeholder={L("Search name or number")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={L("Search khata")} />
      </div>
      {list.map((a) => {
        const due = bal.get(a.id)?.due ?? 0;
        return (
          <button key={a.id} onClick={() => onChange(a)} className="flex w-full items-center gap-3 border-b border-line/70 px-4 py-3 text-left last:border-0 hover:bg-sunken/40">
            <span className="flex-1">
              <span className="block text-[15px] font-medium">{a.name}</span>
              <span className="block text-[12.5px] text-muted">{a.phone}</span>
            </span>
            <span className={clsx("text-[14px] font-semibold tnum", due > 0 ? "text-rose" : "text-muted")}>{due > 0 ? inr(due) : L("Nothing due")}</span>
          </button>
        );
      })}
      {!list.length && <p className="px-4 py-3 text-[14px] text-muted">{mine.length ? L("No khata matches.") : L("No khata yet. Add the first one.")}</p>}
      <button onClick={() => { setAdding(true); if (/^\d+$/.test(q.trim())) setPhone(q.trim()); else setName(q.trim()); }} className="flex w-full items-center gap-2 px-4 py-3 text-[14.5px] font-semibold text-jade hover:bg-sunken/40">
        <Plus size={16} /> {L("New khata")}
      </button>
    </div>
  );
}
