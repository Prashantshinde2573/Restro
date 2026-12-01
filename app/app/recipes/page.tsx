"use client";

// Recipes, apart from the menu: what each plate takes from stock, what it costs and the margin.
// The owner can give a chef this page ("Recipes") without letting them change dishes or prices.
import { L } from "@/lib/i18n";
import clsx from "clsx";
import { BookOpen, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button, Chips, Page, PageHeader, Sheet, DietMark, inputCls } from "@/components/ui";
import { RecipeEditor, RecipeHint } from "@/components/recipe-editor";
import { useToast } from "@/components/toast";
import { menuActions, useCategories, useCurrentOutlet, useMenu, useStock } from "@/lib/live";
import { recipeCost } from "@/lib/stock-forecast";
import { inr } from "@/lib/format";
import type { MenuItem, RecipeLine } from "@/lib/types";

type Filter = "all" | "missing" | "done";

export default function RecipesPage() {
  const toast = useToast();
  const outlet = useCurrentOutlet();
  const menu = useMenu();
  const cats = useCategories();
  const stock = useStock().filter((s) => !s.outletId || s.outletId === outlet.id);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<MenuItem | null>(null);
  const [draft, setDraft] = useState<RecipeLine[]>([]);

  const has = (m: MenuItem) => (m.recipe ?? []).some((r) => r.stockId && r.qty > 0);
  const done = menu.filter(has).length;
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return menu
      .filter((m) => (filter === "missing" ? !has(m) : filter === "done" ? has(m) : true))
      .filter((m) => !t || m.name.toLowerCase().includes(t))
      .sort((a, b) => Number(has(a)) - Number(has(b)) || a.name.localeCompare(b.name));
  }, [menu, q, filter]); // eslint-disable-line react-hooks/exhaustive-deps
  const byCat = useMemo(() => {
    const g = new Map<string, MenuItem[]>();
    for (const m of shown) g.set(m.categoryId, [...(g.get(m.categoryId) ?? []), m]);
    return [...g.entries()].map(([id, items]) => ({ name: cats.find((c) => c.id === id)?.name ?? L("Other"), items }));
  }, [shown, cats]);

  const edit = (m: MenuItem) => {
    setOpen(m);
    setDraft(m.recipe ?? []);
  };
  const clean = draft.filter((r) => r.stockId && r.qty > 0);
  const cost = recipeCost(clean, stock);
  const save = (useCost: boolean) => {
    if (!open) return;
    menuActions.update(open.id, { recipe: clean, ...(useCost && cost > 0 ? { cost: Math.round(cost * 100) / 100 } : {}) });
    toast(L("Recipe saved · {0}", open.name));
    setOpen(null);
  };

  return (
    <>
      <PageHeader title={L("Recipes")} subtitle={menu.length ? L("{0} of {1} dishes have a recipe", done, menu.length) : outlet.name}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative block sm:w-72">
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
        </div>
      </PageHeader>
      <Page>
        {!stock.length ? (
          <div className="rounded-group bg-surface p-6 text-center">
            <BookOpen size={28} className="mx-auto text-jade" />
            <p className="mt-2 text-[15px] font-semibold">{L("Add your stock items first")}</p>
            <p className="mt-1 text-[13.5px] text-muted">{L("A recipe links a dish to what it takes from stock (paneer, oil, milk…).")}</p>
            <Link href="/app/inventory"><Button variant="tinted" size="sm" className="mt-4">{L("Open Stock")}</Button></Link>
          </div>
        ) : !shown.length ? (
          <p className="rounded-group bg-surface px-4 py-8 text-center text-[14px] text-muted">{L("No dishes here.")}</p>
        ) : (
          <div className="space-y-5">
            {byCat.map((g) => (
              <section key={g.name}>
                <h2 className="mb-1.5 px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">{g.name}</h2>
                <div className="overflow-hidden rounded-group bg-surface">
                  {g.items.map((m) => {
                    const lines = (m.recipe ?? []).filter((r) => r.stockId && r.qty > 0);
                    const c = recipeCost(lines, stock);
                    const margin = m.price > 0 && c > 0 ? Math.round(((m.price - c) / m.price) * 100) : null;
                    return (
                      <button key={m.id} onClick={() => edit(m)} className="flex w-full items-center gap-3 border-b border-line/70 px-4 py-3 text-left last:border-0 hover:bg-sunken/50">
                        <DietMark diet={m.diet} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[15px] font-medium">{m.name}</div>
                          <div className="truncate text-[12.5px] text-muted">
                            {lines.length
                              ? lines.map((r) => stock.find((s) => s.id === r.stockId)?.name).filter(Boolean).join(", ")
                              : <span className="text-saffron">{L("No recipe yet")}</span>}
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
              </section>
            ))}
          </div>
        )}
      </Page>

      <Sheet
        open={!!open}
        onClose={() => setOpen(null)}
        title={open ? open.name : ""}
        footer={
          open && (
            <div className="flex gap-2">
              <Button size="lg" variant="plain" className="flex-1" onClick={() => setOpen(null)}>{L("Close")}</Button>
              <Button size="lg" className="flex-1" onClick={() => save(true)}>{L("Save recipe")}</Button>
            </div>
          )
        }
      >
        {open && (
          <div className="space-y-3">
            <div className="flex items-center gap-1 text-[13px] font-medium text-muted">{L("Uses from stock (per plate)")} <RecipeHint /></div>
            <RecipeEditor value={draft} onChange={setDraft} stock={stock} />
            {cost > 0 && (
              <div className="flex items-baseline justify-between rounded-group bg-surface px-4 py-3">
                <span className="text-[14px] text-muted">{L("Costs a plate")}</span>
                <span className="text-[15px] font-semibold tnum">
                  {inr(Math.round(cost))}
                  {open.price > 0 && <span className="ml-1.5 text-[13px] font-medium text-muted">· {L("{0}% margin", Math.round(((open.price - cost) / open.price) * 100))}</span>}
                </span>
              </div>
            )}
            <p className="px-1 text-[12.5px] text-muted">{L("Saving also sets the dish's cost per plate, for margins in reports.")}</p>
          </div>
        )}
      </Sheet>
    </>
  );
}
