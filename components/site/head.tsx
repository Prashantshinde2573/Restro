"use client";

// One look for every section heading on the website: a small label between two rules, then the title.
import clsx from "clsx";
import type { ReactNode } from "react";
import { RiseText } from "./motion";

export function Eyebrow({ children, dark = false, className }: { children: ReactNode; dark?: boolean; className?: string }) {
  // a plain editorial label: short rule + small caps, no pill, no dot
  return (
    <div data-reveal className={clsx("inline-flex items-center gap-3", className)}>
      <span aria-hidden className={clsx("h-px w-7", dark ? "bg-saffron/70" : "bg-jade/60")} />
      <span className={clsx("text-[12.5px] font-semibold uppercase tracking-[0.2em]", dark ? "text-saffron" : "text-jade-deep")}>{children}</span>
      <span aria-hidden className={clsx("h-px w-7", dark ? "bg-saffron/70" : "bg-jade/60")} />
    </div>
  );
}

/** Same size, weight and spacing everywhere. `*word*` is coloured. */
export function SectionHead({
  eyebrow,
  title,
  sub,
  dark = false,
  align = "center",
  className,
  as = "h2",
}: {
  eyebrow: string;
  title: string;
  sub?: ReactNode;
  dark?: boolean;
  align?: "center" | "left";
  className?: string;
  /** "h1" for the main heading of a page that has no hero */
  as?: "h1" | "h2";
}) {
  return (
    <div className={clsx(align === "center" ? "mx-auto max-w-3xl text-center" : "max-w-3xl", className)}>
      <Eyebrow dark={dark}>{eyebrow}</Eyebrow>
      <RiseText
        as={as}
        onScroll
        text={title}
        className={clsx(
          "mt-4 text-[32px] font-semibold leading-[1.06] tracking-[-0.04em] sm:text-[44px] lg:text-[56px]",
          align === "center" && "mx-auto",
          dark && "text-white [&_.text-jade]:text-saffron",
        )}
      />
      {sub && <p data-reveal className={clsx("mt-4 text-[16px] leading-relaxed lg:text-[17px]", align === "center" && "mx-auto max-w-xl", dark ? "text-white/65" : "text-ink/70")}>{sub}</p>}
    </div>
  );
}
