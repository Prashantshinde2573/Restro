"use client";

// The brochure as a book: pages turn with a real page curl (page-flip), two pages side by side
// on a wide screen and one on a phone. Pages are images of the PDF (public/site/brochure/<lang>/);
// they load only when the section comes near the screen. Download gives the PDF.
import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import { SectionHead } from "./head";

const PAGES = 13;
const LANGS = {
  en: { label: "English", pdf: "/site/brochure/Restropi-brochure.pdf" },
  mr: { label: "मराठी", pdf: "/site/brochure/Restropi-brochure-marathi.pdf" },
} as const;
type Lang = keyof typeof LANGS;
const page = (lang: Lang, n: number) => `/site/brochure/${lang}/${String(n).padStart(2, "0")}.webp`;

interface Flip {
  on(ev: "flip", cb: (e: { data: number }) => void): void;
  on(ev: "changeOrientation", cb: (e: { data: "portrait" | "landscape" }) => void): void;
  loadFromHTML(items: NodeListOf<HTMLElement> | HTMLElement[]): void;
  flipNext(corner?: "top" | "bottom"): void;
  flipPrev(corner?: "top" | "bottom"): void;
  getCurrentPageIndex(): number;
  getOrientation(): "portrait" | "landscape";
  destroy(): void;
}

export function BrochureBook() {
  const section = useRef<HTMLElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const flip = useRef<Flip | null>(null);
  const [near, setNear] = useState(false);
  const [lang, setLang] = useState<Lang>("en");
  const [at, setAt] = useState(0);
  const [wide, setWide] = useState(true);
  const [ready, setReady] = useState(false);

  // load the book only when the section is close to the screen
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && (setNear(true), io.disconnect()), { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!near || !holder.current) return;
    let gone = false;
    setReady(false);
    setAt(0);
    // page-flip owns this element and removes it on destroy, so React never holds it
    const book = document.createElement("div");
    holder.current.appendChild(book);
    for (let n = 1; n <= PAGES; n++) {
      const p = document.createElement("div");
      p.className = "brochure-page";
      if (n === 1 || n === PAGES) p.dataset.density = "hard";
      const img = document.createElement("img");
      img.src = page(lang, n);
      img.alt = `Restropi brochure, page ${n}`;
      img.draggable = false;
      img.loading = n <= 3 ? "eager" : "lazy";
      p.appendChild(img);
      book.appendChild(p);
    }
    import("page-flip").then(({ PageFlip }) => {
      if (gone) return;
      const f = new PageFlip(book, {
        width: 550,
        height: 778,
        size: "stretch",
        minWidth: 260,
        maxWidth: 620,
        minHeight: 368,
        maxHeight: 878,
        showCover: true,
        usePortrait: true,
        drawShadow: true,
        maxShadowOpacity: 0.45,
        flippingTime: 900,
        mobileScrollSupport: true,
        autoSize: true,
      }) as unknown as Flip;
      f.loadFromHTML(book.querySelectorAll<HTMLElement>(".brochure-page"));
      f.on("flip", (e) => setAt(e.data));
      f.on("changeOrientation", (e) => setWide(e.data === "landscape"));
      setWide(f.getOrientation() === "landscape");
      flip.current = f;
      setReady(true);
    });
    return () => {
      gone = true;
      try {
        flip.current?.destroy();
      } catch {}
      flip.current = null;
      book.remove();
    };
  }, [near, lang]);

  // the page numbers showing now ("1", "2–3", … "13")
  const shown = !wide || at === 0 || at === PAGES - 1 ? `${at + 1}` : `${at + 1}–${Math.min(at + 2, PAGES)}`;

  return (
    <section ref={section} id="features" className="relative isolate scroll-mt-20 overflow-hidden bg-[#f4f5f3] py-14 lg:py-28">
      <span id="brochure" className="absolute -top-20" aria-hidden />
      <div className="relative mx-auto max-w-[1240px] px-5 lg:px-8">
        <SectionHead eyebrow="Brochure" title="Flip through *Restropi.*" sub="Every feature and plan, page by page. Keep a copy or send it to your partner." />

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3 lg:mt-8">
          <div role="group" aria-label="Brochure language" className="flex rounded-full bg-white p-1 ring-1 ring-black/[.06]">
            {(Object.keys(LANGS) as Lang[]).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                aria-pressed={lang === l}
                className={clsx("h-10 rounded-full px-5 text-[14.5px] font-semibold transition", lang === l ? "bg-ink text-white" : "text-ink/70 hover:text-ink")}
              >
                {LANGS[l].label}
              </button>
            ))}
          </div>
          <a
            href={LANGS[lang].pdf}
            download
            className="inline-flex h-12 items-center gap-2.5 rounded-full bg-jade pl-5 pr-6 text-[15px] font-semibold text-white transition hover:bg-jade-deep"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
            </svg>
            Download brochure (PDF)
          </a>
        </div>

        <div className="relative mx-auto mt-8 max-w-[1240px] lg:mt-12" style={ready ? undefined : { minHeight: "clamp(380px, 62vw, 880px)" }}>
          {/* a soft shadow under the book, like a book on a table */}
          <div aria-hidden className="pointer-events-none absolute inset-x-[8%] bottom-[-18px] h-10 rounded-[50%] bg-black/25 blur-2xl" />
          {/* closed book: the cover sits alone on the right, so slide it to the middle; it slides back as it opens */}
          <div
            ref={holder}
            className={clsx("brochure-book relative mx-auto transition-[opacity,transform] duration-700 ease-out", ready ? "opacity-100" : "opacity-0")}
            style={{ transform: wide && at === 0 ? "translateX(-25%)" : undefined }}
          />
          {!ready && (
            <div className="absolute inset-0 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={page(lang, 1)} alt="Restropi brochure cover" className="w-[min(78vw,420px)] rounded-[6px] shadow-[0_30px_60px_-30px_rgb(0_0_0/.5)]" />
            </div>
          )}
        </div>

        <div className="mt-8 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => flip.current?.flipPrev()}
            disabled={!ready || at === 0}
            aria-label="Previous page"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-ink ring-1 ring-black/[.08] transition hover:bg-jade-soft disabled:opacity-40"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 18-6-6 6-6" /></svg>
          </button>
          <span className="min-w-[110px] text-center text-[14.5px] font-medium text-ink/70 tnum" aria-live="polite">
            Page {shown} of {PAGES}
          </span>
          <button
            type="button"
            onClick={() => flip.current?.flipNext()}
            disabled={!ready || at >= PAGES - (wide ? 2 : 1)}
            aria-label="Next page"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-ink ring-1 ring-black/[.08] transition hover:bg-jade-soft disabled:opacity-40"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 18 6-6-6-6" /></svg>
          </button>
        </div>
        <p className="mt-3 text-center text-[13px] text-ink/55">Drag a page corner or tap the arrows to turn pages.</p>
      </div>
    </section>
  );
}
