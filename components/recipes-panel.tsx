"use client";

// Stock → Recipes: pick a dish from the menu, say what one plate takes from stock, save.
// Below: every dish with its recipe, cost and margin (dishes with no recipe first).
import { L } from "@/lib/i18n";
import clsx from "clsx";
import { ChevronRight, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Chips, DietMark, inputCls } from "@/components/ui";
import { RecipeEditor, RecipeHint } from "@/components/recipe-editor";
import { useToast } from "@/components/toast";
import { menuActions, useCategories, useMenu } from "@/lib/live";
import { recipeCost } from "@/lib/stock-forecast";
import { inr } from "@/lib/format";
import type { MenuItem, RecipeLine, StockItem } from "@/lib/types";

type Filter = "all" | "missing" | "done";
const clean = (r: RecipeLine[]) => r.filter((x) => x.stockId && x.qty > 0);

export function RecipesPanel({ stock, firstDish }: { stock: StockItem[]; firstDish?: string }) {
  const toast = useToast();
  const menu = useMenu();
  const cats = useCategories();
  const [dishId, setDishId] = useState(firstDish ?? "");
  const [draft, setDraft] = useState<RecipeLine[]>([]);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const top = useRef<HTMLDivElement>(null);
  const dish = menu.find((m) => m.id === dishId) ?? null;

  // a dish picked: start from its saved recipe
  useEffect(() => {
    setDraft(dish?.recipe ?? []);
  }, [dishId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (firstDish) setDishId(firstDish);
  }, [firstDish]);

  const has = (m: MenuItem) => clean(m.recipe ?? []).length > 0;
  const done = menu.filter(has).length;
  const catName = (id: string) => cats.find((c) => c.id === id)?.name ?? L("Other");
  // the dropdown: every dish, by category
  const groups = useMemo(() => {
    const g = new Map<string, MenuItem[]>();
    for (const m of [...menu].sort((a, b) => a.name.localeCompare(b.name))) g.set(m.categoryId, [...(g.get(m.categoryId) ?? []), m]);
    return [...g.entries()].map(([id, items]) => ({ name: catName(id), items }));
  }, [menu, cats]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return menu
      .filter((m) => (filter === "missing" ? !has(m) : filter === "done" ? has(m) : true))
      .filter((m) => !t || m.name.toLowerCase().includes(t))
      .sort((a, b) => Number(has(a)) - Number(has(b)) || a.name.localeCompare(b.name));
  }, [menu, q, filter]); // eslint-disable-line react-hooks/exhaustive-deps

  const lines = clean(draft);
  const cost = recipeCost(lines, stock);
  const changed = !!dish && JSON.stringify(lines) !== JSON.stringify(clean(dish.recipe ?? []));
  const save = () => {
    if (!dish) return;
    menuActions.update(dish.id, { recipe: lines, ...(cost > 0 ? { cost: Math.round(cost * 100) / 100 } : {}) });
    toast(L("Recipe saved · {0}", dish.name));
  };
  const pick = (id: string) => {
    setDishId(id);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  if (!menu.length) return <p className="rounded-group bg-surface px-4 py-8 text-center text-[14px] text-muted">{L("Add dishes to your menu first.")}</p>;

  return (
    <div className="space-y-6">
      {/* make a recipe: pick the dish, add what it takes */}
      <div ref={top} className="scroll-mt-24 rounded-group bg-surface p-4">
        <label className="mb-1.5 block text-[13px] font-medium text-muted" htmlFor="recipe-dish">{L("Dish")}</label>
        <div className="relative">
          <select
            id="recipe-dish"
            value={dishId}
            onChange={(e) => setDishId(e.target.value)}
            className={clsx(inputCls, "font-semibold", !dishId && "text-muted")}
          >
            <option value="">{L("Choose a dish from the menu")}</option>
            {groups.map((g) => (
              <optgroup key={g.name} label={g.name}>
                {g.items.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}{has(m) ? " ✓" : ""}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        {dish && (
          <div className="mt-4 space-y-3">
            <div className="flex items-center gap-1 text-[13px] font-medium text-muted">{L("Uses from stock (per plate)")} <RecipeHint /></div>
            {!stock.length ? (
              <p className="rounded-ctl bg-sunken/60 px-3 py-2.5 text-[13px] text-muted">{L("Add stock items in the In stock tab first (paneer, oil, milk…).")}</p>
            ) : (
              <RecipeEditor value={draft} onChange={setDraft} stock={stock} />
            )}
            <div className="flex flex-wrap items-center gap-3">
              {cost > 0 && (
                <span className="text-[14px] text-muted">
                  {L("Costs a plate")} <b className="text-ink tnum">{inr(Math.round(cost))}</b>
                  {dish.price > 0 && <> · {L("{0}% margin", Math.round(((dish.price - cost) / dish.price) * 100))}</>}
                </span>
              )}
              <Button className="ml-auto" disabled={!changed} onClick={save}>{L("Save recipe")}</Button>
            </div>
          </div>
        )}
      </div>

      {/* every dish */}
      <div>
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative block sm:w-64">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input className={clsx(inputCls, "!h-10 pl-9")} placeholder={L("Search dishes")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={L("Search dishes")} />
          </label>
          <Chips
            label={L("Show")}
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: L("All") },
              { value: "missing", label: L("No recipe yet") },
              { value: "done", label: L("With recipe") },
            ]}
          />
          <span className="text-[13px] text-muted sm:ml-auto">{L("{0} of {1} dishes have a recipe", done, menu.length)}</span>
        </div>
        {!shown.length ? (
          <p className="rounded-group bg-surface px-4 py-8 text-center text-[14px] text-muted">{L("No dishes here.")}</p>
        ) : (
          <div className="overflow-hidden rounded-group bg-surface">
            {shown.map((m) => {
              const ls = clean(m.recipe ?? []);
              const c = recipeCost(ls, stock);
              const margin = m.price > 0 && c > 0 ? Math.round(((m.price - c) / m.price) * 100) : null;
              return (
                <button key={m.id} onClick={() => pick(m.id)} className={clsx("flex w-full items-center gap-3 border-b border-line/70 px-4 py-3 text-left last:border-0 hover:bg-sunken/50", m.id === dishId && "bg-jade-soft/50")}>
                  <DietMark diet={m.diet} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-medium">{m.name}</div>
                    <div className="truncate text-[12.5px] text-muted">
                      {ls.length ? ls.map((r) => stock.find((s) => s.id === r.stockId)?.name).filter(Boolean).join(", ") : <span className="text-saffron">{L("No recipe yet")}</span>}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-[14px] font-semibold tnum">{inr(m.price)}</div>
                    {c > 0 && (
                      <div className={clsx("text-[12px] tnum", margin !== null && margin < 50 ? "text-rose" : "text-muted")}>
                        {L("Cost")} {inr(Math.round(c))}{margin !== null ? ` · ${margin}%` : ""}
                      </div>
                    )}
                  </div>
                  <ChevronRight size={16} className="shrink-0 text-faint" />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
