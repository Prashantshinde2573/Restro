// One look for every report table: a title, an optional header row, label rows with the amount on the
// right, and a bold total at the end. Used on Reports (and matches the PDF and the email).
import clsx from "clsx";
import type { ReactNode } from "react";
import { Hint } from "./ui";

export type RRow = { cells: ReactNode[]; strong?: boolean; tone?: "good" | "bad" | "muted" };

export function ReportTable({ title, hint, head, rows, empty, className, action }: { title: ReactNode; hint?: string; head?: string[]; rows: RRow[]; empty?: string; className?: string; action?: ReactNode }) {
  const cols = head?.length ?? Math.max(2, ...rows.map((r) => r.cells.length));
  return (
    <section className={clsx("min-w-0 overflow-hidden rounded-group bg-surface ring-1 ring-line/60", className)}>
      <div className="flex items-center justify-between gap-2 border-b border-line/80 px-4 py-2.5 lg:px-5">
        <h2 className="flex items-center gap-1 text-[14.5px] font-semibold text-jade-deep">
          {title}
          {hint && <Hint align="left">{hint}</Hint>}
        </h2>
        {action}
      </div>
      {rows.length === 0 && empty ? (
        <p className="px-4 py-5 text-center text-[14px] text-muted lg:px-5">{empty}</p>
      ) : (
        <table className="w-full border-collapse text-[14px]">
          {head && (
            <thead>
              <tr className="bg-sunken/60">
                {head.map((h, i) => (
                  <th key={i} className={clsx("px-4 py-2 text-[11.5px] font-semibold uppercase tracking-wide text-muted lg:px-5", i === 0 ? "text-left" : "text-right")}>{h}</th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {rows.map((r, k) => (
              <tr key={k} className={clsx("border-t border-line/70 first:border-t-0", r.strong && "bg-sunken/40")}>
                {Array.from({ length: cols }, (_, i) => (
                  <td
                    key={i}
                    className={clsx(
                      "px-4 py-2.5 align-top lg:px-5",
                      i === 0 ? "text-left" : "text-right tnum whitespace-nowrap",
                      r.strong ? "font-semibold text-ink" : i === 0 ? "text-muted" : "text-ink",
                      i === cols - 1 && r.tone === "good" && "!text-jade-deep",
                      i === cols - 1 && r.tone === "bad" && "!text-rose",
                    )}
                  >
                    {r.cells[i] ?? ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** Big headline numbers above the tables. */
export function ReportTiles({ items }: { items: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: "good" | "bad" }[] }) {
  return (
    <div className={clsx("grid grid-cols-2 gap-2.5", items.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
      {items.map((t, i) => (
        <div key={i} className="rounded-group bg-jade-soft/70 px-4 py-3.5">
          <div className="text-[12.5px] font-medium text-jade-deep/80">{t.label}</div>
          <div className={clsx("mt-0.5 text-[24px] font-semibold tracking-tight tnum", t.tone === "bad" ? "text-rose" : "text-jade-deep")}>{t.value}</div>
          {t.sub && <div className="mt-0.5 text-[12px] text-jade-deep/70">{t.sub}</div>}
        </div>
      ))}
    </div>
  );
}
