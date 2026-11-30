"use client";

// The brochure as a book: pages turn with a real page curl (page-flip), two pages side by side
// on a wide screen and one on a phone. Pages are images of the PDF (public/site/brochure/<lang>/);
// they load only when the section comes near the screen. The book fits the screen's height, turns
// a page every 3 seconds while nobody is pointing at it, and shows arrows at its sides on hover.
import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import { SectionHead } from "./head";

const PAGES = 13;
const AUTO_MS = 3000;
const RATIO = 1557 / 1100; // page height / width
const LANGS = {
  en: { label: "English", pdf: "/site/brochure/Restropi-brochure.pdf" },
  mr: { label: "मराठी", pdf: "/site/brochure/Restropi-brochure-marathi.pdf" },
} as const;
type Lang = keyof typeof LANGS;
const page = (lang: Lang, n: number) => `/site/brochure/${lang}/${String(n).padStart(2, "0")}.webp`;

interface Flip {
  on(ev: "flip", cb: (e: { data: number }) => void): void;
  on(ev: "changeOrientation", cb: (e: { data: "portrait" | "landscape" }) => void): void;
  on(ev: "changeState", cb: (e: { data: string }) => void): void;
  loadFromHTML(items: NodeListOf<HTMLElement> | HTMLElement[]): void;
  flipNext(corner?: "top" | "bottom"): void;
  flipPrev(corner?: "top" | "bottom"): void;
  flip(page: number, corner?: "top" | "bottom"): void;
  getCurrentPageIndex(): number;
  getOrientation(): "portrait" | "landscape";
  destroy(): void;
}

export function BrochureBook() {
  const section = useRef<HTMLElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const flip = useRef<Flip | null>(null);
  const [near, setNear] = useState(false);
  const [inView, setInView] = useState(false);
  const [lang, setLang] = useState<Lang>("en");
  const [at, setAt] = useState(0);
  const [wide, setWide] = useState(true);
  const [ready, setReady] = useState(false);
  const [hover, setHover] = useState(false);
  const [busy, setBusy] = useState(false); // a page is being turned or dragged
  const [pageW, setPageW] = useState(0); // one page's width at its largest
  const held = useRef(0); // a touch pauses the turning for a while

  // load the book only when the section is close to the screen; turn pages only while it's on it
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const near = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && (setNear(true), near.disconnect()), { rootMargin: "600px 0px" });
    const seen = new IntersectionObserver((es) => setInView(es.some((e) => e.isIntersecting)), { threshold: 0.35 });
    near.observe(el);
    seen.observe(el);
    return () => (near.disconnect(), seen.disconnect());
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
    // fit the screen: the page is never taller than about 72% of the window
    const maxH = Math.max(420, Math.min(860, Math.round(window.innerHeight * 0.72)));
    const maxW = Math.round(maxH / RATIO);
    setPageW(maxW);
    import("page-flip").then(({ PageFlip }) => {
      if (gone) return;
      const f = new PageFlip(book, {
        width: maxW,
        height: maxH,
        size: "stretch",
        minWidth: 240,
        maxWidth: maxW,
        minHeight: Math.round(240 * RATIO),
        maxHeight: maxH,
        showCover: true,
        usePortrait: true,
        drawShadow: true,
        maxShadowOpacity: 0.5,
        flippingTime: 900,
        mobileScrollSupport: true,
        autoSize: true,
      }) as unknown as Flip;
      f.loadFromHTML(book.querySelectorAll<HTMLElement>(".brochure-page"));
      f.on("flip", (e) => setAt(e.data));
      f.on("changeOrientation", (e) => setWide(e.data === "landscape"));
      f.on("changeState", (e) => setBusy(e.data !== "read"));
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

  const last = PAGES - (wide ? 2 : 1); // the last page the book can open to

  // every 3 seconds turn a page; after the last one go back to the cover. Not while someone is
  // pointing at the book, touching it, turning a page, or when the section is off the screen.
  useEffect(() => {
    if (!ready || !inView || hover || busy) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setTimeout(() => {
      if (Date.now() < held.current) return;
      const f = flip.current;
      if (!f) return;
      if (f.getCurrentPageIndex() >= last) f.flip(0);
      else f.flipNext();
    }, AUTO_MS);
    return () => window.clearTimeout(t);
  }, [ready, inView, hover, busy, at, last]);

  const shown = !wide || at === 0 || at === PAGES - 1 ? `${at + 1}` : `${at + 1}–${Math.min(at + 2, PAGES)}`;
  const arrow =
    "absolute top-1/2 z-20 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink shadow-[0_10px_30px_-10px_rgb(0_0_0/.6)] backdrop-blur transition-opacity duration-300 hover:bg-white disabled:!opacity-0 lg:h-14 lg:w-14";

  return (
    <section ref={section} id="features" className="relative isolate scroll-mt-20 overflow-hidden bg-[#0d1512] py-14 text-white lg:py-24">
      <span id="brochure" className="absolute -top-20" aria-hidden />
      {/* a soft glow behind the book */}
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-[55%] -z-10 h-[70%] w-[80%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-jade/20 blur-[120px]" />
      <div className="relative mx-auto max-w-[1240px] px-5 lg:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <SectionHead dark align="left" eyebrow="Brochure" title="Flip through *Restropi.*" sub="Every feature and plan, page by page. Keep a copy or send it to your partner." />
          <div className="flex flex-wrap items-center gap-3 lg:shrink-0 lg:pb-1">
            <div role="group" aria-label="Brochure language" className="flex rounded-full bg-white/[.07] p-1 ring-1 ring-white/10">
              {(Object.keys(LANGS) as Lang[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  aria-pressed={lang === l}
                  className={clsx("h-10 rounded-full px-5 text-[14.5px] font-semibold transition", lang === l ? "bg-white text-ink" : "text-white/70 hover:text-white")}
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
        </div>

        <div
          className="group relative mx-auto mt-10 lg:mt-14"
          style={ready ? undefined : { minHeight: "clamp(360px, 60vw, 72vh)" }}
          onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
          onPointerLeave={(e) => e.pointerType === "mouse" && setHover(false)}
          onPointerDown={() => (held.current = Date.now() + 8000)}
        >
          {/* closed book: the cover sits alone on the right, so slide it to the middle; it slides back as it opens */}
          <div
            ref={holder}
            className={clsx("brochure-book relative mx-auto transition-[opacity,transform] duration-700 ease-out", ready ? "opacity-100" : "opacity-0")}
            style={{ width: pageW ? (wide ? pageW * 2 : pageW) : undefined, maxWidth: "100%", transform: wide && at === 0 ? "translateX(-25%)" : undefined }}
          />
          {!ready && (
            <div className="absolute inset-0 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={page(lang, 1)} alt="Restropi brochure cover" className="max-h-[72vh] w-auto max-w-[78vw] rounded-[4px] shadow-[0_40px_80px_-30px_rgb(0_0_0/.8)]" />
            </div>
          )}
          {/* arrows at the book's sides: shown on hover with a mouse, always on touch screens */}
          <button
            type="button"
            onClick={() => flip.current?.flipPrev()}
            disabled={!ready || at === 0}
            aria-label="Previous page"
            className={clsx(arrow, "left-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 lg:left-2")}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 18-6-6 6-6" /></svg>
          </button>
          <button
            type="button"
            onClick={() => flip.current?.flipNext()}
            disabled={!ready || at >= last}
            aria-label="Next page"
            className={clsx(arrow, "right-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 lg:right-2")}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 18 6-6-6-6" /></svg>
          </button>
        </div>

        <p className="mt-6 text-center text-[13.5px] text-white/55 tnum" aria-live="polite">
          Page {shown} of {PAGES}
        </p>
      </div>
    </section>
  );
}
