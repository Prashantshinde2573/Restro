"use client";

import { L } from "@/lib/i18n";
// A dish's recipe for stock: what one plate takes (paneer 0.15 kg, butter 0.02 kg…).
// Every paid plate then takes it off stock by itself.
import { Plus, X } from "lucide-react";
import type { RecipeLine, StockItem } from "@/lib/types";
import { inr } from "@/lib/format";
import { recipeCost } from "@/lib/stock-forecast";
import { Hint } from "@/components/ui";
import { useEffect, useState } from "react";
import { recipeUnitFor, recipeUnits, toRecipeUnit, toStockUnit } from "@/lib/units";

export function RecipeEditor({ value, onChange, stock, onUseCost }: { value: RecipeLine[]; onChange: (v: RecipeLine[]) => void; stock: StockItem[]; onUseCost?: (rs: number) => void }) {
  const unused = stock.filter((s) => !value.some((r) => r.stockId === s.id));
  const cost = recipeCost(value, stock);
  const set = (i: number, patch: Partial<RecipeLine>) => onChange(value.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  if (!stock.length)
    return <p className="rounded-group bg-surface px-3 py-2.5 text-[13px] text-muted">{L("Add stock items (Stock page) to link this dish to them.")}</p>;
  return (
    <div className="rounded-group bg-surface p-3">
      {value.length === 0 && <p className="px-1 pb-2 text-[13px] text-muted">{L("Nothing linked yet.")}</p>}
      <div className="space-y-1.5">
        {value.map((r, i) => {
          const it = stock.find((s) => s.id === r.stockId);
          return (
            <div key={r.stockId + i} className="flex items-center gap-2">
              <select
                aria-label={L("Stock item")}
                value={r.stockId}
                onChange={(e) => set(i, { stockId: e.target.value, unit: undefined })}
                className="h-10 min-w-0 flex-1 rounded-[10px] bg-sunken/50 px-2.5 text-[14.5px] font-medium outline-none focus:ring-1 focus:ring-jade/40"
              >
                {[...(it ? [it] : []), ...unused].map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <QtyInput line={r} stockUnit={it?.unit ?? ""} onChange={(patch) => set(i, patch)} />
              <button aria-label={L("Remove")} onClick={() => onChange(value.filter((_, j) => j !== i))} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-sunken">
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {unused.length > 0 && (
          <button type="button" onClick={() => onChange([...value, { stockId: unused[0].id, qty: 0 }])} className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-[13.5px] font-semibold text-jade ring-1 ring-jade/30">
            <Plus size={15} /> {L("Add item")}</button>
        )}
        {cost > 0 && (
          <span className="ml-auto flex items-center gap-1.5 text-[13px] text-muted">
            {L("Costs")} {inr(cost)} {L("a plate")}{onUseCost && <button type="button" onClick={() => onUseCost(cost)} className="font-semibold text-jade">{L("Use as cost")}</button>}
          </span>
        )}
      </div>
    </div>
  );
}

/** How much one plate takes, typed in g / kg (ml / L, pcs / dozen) whatever the stock item is kept in. */
function QtyInput({ line, stockUnit, onChange }: { line: RecipeLine; stockUnit: string; onChange: (patch: Partial<RecipeLine>) => void }) {
  const units = recipeUnits(stockUnit);
  const unit = recipeUnitFor(stockUnit, line.unit, line.qty);
  const shown = line.qty > 0 ? String(toRecipeUnit(line.qty, stockUnit, unit)) : "";
  // what is being typed ("0." stays while typing); follows outside changes
  const [text, setText] = useState(shown);
  useEffect(() => {
    if (Number(text.replace(",", ".")) !== toRecipeUnit(line.qty, stockUnit, unit)) setText(shown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line.qty, unit, stockUnit]);
  return (
    <div className="flex shrink-0 items-center rounded-[10px] bg-sunken/50 focus-within:ring-1 focus-within:ring-jade/40">
      <input
        aria-label={L("Per plate, {0}", unit)}
        inputMode="decimal"
        value={text}
        placeholder="0"
        onChange={(e) => {
          const v = e.target.value.replace(",", ".").replace(/[^\d.]/g, "");
          setText(v);
          onChange({ qty: Math.max(0, toStockUnit(Number(v) || 0, stockUnit, unit)), unit });
        }}
        className="h-10 w-[72px] bg-transparent pl-3 pr-1 text-right text-[14.5px] tnum outline-none"
      />
      {units.length > 1 ? (
        <select
          aria-label={L("Unit")}
          value={unit}
          onChange={(e) => {
            // same amount, other unit: 150 g ↔ 0.15 kg
            const u = e.target.value;
            onChange({ unit: u });
            setText(line.qty > 0 ? String(toRecipeUnit(line.qty, stockUnit, u)) : "");
          }}
          className="h-10 rounded-r-[10px] bg-transparent pl-1 pr-2 text-[13px] font-semibold text-jade outline-none"
        >
          {units.map((u) => <option key={u.unit} value={u.unit}>{u.unit}</option>)}
        </select>
      ) : (
        <span className="pr-3 text-[12px] text-muted">{stockUnit}</span>
      )}
    </div>
  );
}

export const RecipeHint = () => <Hint align="left">{L("How much one plate takes. Pick g or kg (ml or L) as you like: stock is kept in its own unit. Each paid plate takes this off stock by itself.")}</Hint>;
