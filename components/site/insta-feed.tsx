"use client";

// Posts from our Instagram, as a row of cards you can swipe (phone) or scroll with the arrows (desktop).
// The pictures are copies kept in /public/site/insta; each card opens the Instagram profile.
import clsx from "clsx";
import Image from "next/image";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Instagram } from "lucide-react";
import { SectionHead } from "./head";

const PROFILE = "https://www.instagram.com/restropi.com_/";

const POSTS = [
  { src: "/site/insta/post-1.webp", alt: "Every table, one thread: orders reach the kitchen the moment guests place them" },
  { src: "/site/insta/post-2.webp", alt: "Not just another restaurant management software" },
  { src: "/site/insta/post-3.webp", alt: "Sales are up. Is the cash? Know what should be in your drawer every night" },
  { src: "/site/insta/post-4.webp", alt: "Run your café smarter: orders, billing, kitchen and stock in one app" },
  { src: "/site/insta/post-5.webp", alt: "Your credit book has holes: every customer's dues, safe on your phone" },
  { src: "/site/insta/post-6.webp", alt: "Why we built Restropi" },
  { src: "/site/insta/post-7.webp", alt: "Less hassle, more control: Restropi features" },
];

// a soft scalloped shape behind the row, in the brand's colours
function Scallop({ className, color }: { className?: string; color: string }) {
  return (
    <svg aria-hidden viewBox="0 0 200 200" className={clsx("pointer-events-none absolute -z-10", className)}>
      <path
        fill={color}
        d="M100 8c14 0 22 12 34 16s26-2 35 8 4 24 9 36 17 18 17 32-12 22-17 34 0 26-9 35-23 4-35 9-20 17-34 17-22-12-34-17-26 0-35-9-4-23-9-35S5 114 5 100s12-20 17-32 0-26 9-35 23-4 35-9S86 8 100 8z"
      />
    </svg>
  );
}

const SK_CSS = `
:host, .sk-widget-root, .sk-widget-root > div, [class*="sk-container"], [class*="sk-wrapper"] { background: transparent !important; box-shadow: none !important; border: 0 !important; }
.sk-widget-root { padding: 0 !important; }
.sk-profile, .sk-profile__actions, .sk-follow-button { display: none !important; }
.sk-layout-item, .sk-layout-item > *, .sk-layout-item img, .sk-layout-item video { border-radius: 24px !important; overflow: hidden !important; }
.sk-layout-item { box-shadow: 0 18px 40px -22px rgba(20,40,30,.35) !important; }
.sk-carousel-prev, .sk-carousel-next { width: 52px !important; height: 52px !important; border-radius: 999px !important; background: #fff !important; color: #14201b !important; box-shadow: 0 0 0 1px rgba(0,0,0,.08) !important; }
.sk-carousel-prev:hover, .sk-carousel-next:hover { background: #E3F5EE !important; color: #0E7A5F !important; }
.sk_branding { margin-top: 4px !important; padding: 0 !important; }
.sk_branding a, .tutorial_link { font-size: 11px !important; color: rgba(20,32,27,.35) !important; text-decoration: none !important; }
`;

export function InstaFeed() {
  const row = useRef<HTMLDivElement>(null);
  // live posts come from the SociableKit widget; until it draws (or if it can't load), our own cards show
  const live = useRef<HTMLDivElement>(null);
  const [widget, setWidget] = useState(false);
  useEffect(() => {
    const el = live.current;
    if (!el) return;
    // the widget draws inside an open shadow root, so page CSS can't reach it: put our styles inside it
    const dress = () => {
      const roots: ShadowRoot[] = [];
      const walk = (n: Element | ShadowRoot) => n.querySelectorAll("*").forEach((c) => { if (c.shadowRoot) { roots.push(c.shadowRoot); walk(c.shadowRoot); } });
      if (el.shadowRoot) roots.push(el.shadowRoot);
      walk(el);
      document.querySelectorAll("[data-sk-overlays]").forEach((o) => o.shadowRoot && roots.push(o.shadowRoot));
      roots.forEach((r) => {
        if (r.querySelector("style[data-restropi]")) return;
        const st = document.createElement("style");
        st.setAttribute("data-restropi", "");
        st.textContent = SK_CSS;
        r.appendChild(st);
      });
    };
    const check = () => { dress(); setWidget(el.childElementCount > 0 && el.offsetHeight > 80); };
    const mo = new MutationObserver(check);
    mo.observe(el, { childList: true, subtree: true });
    const t = window.setInterval(check, 1500);
    return () => { mo.disconnect(); window.clearInterval(t); };
  }, []);
  const go = (dir: number) => {
    const el = row.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>("[data-card]");
    el.scrollBy({ left: dir * ((card?.offsetWidth ?? 300) + 20), behavior: "smooth" });
  };

  return (
    <section id="instagram" className="relative isolate scroll-mt-20 overflow-hidden bg-canvas py-14 lg:py-28">
      <div className="mx-auto max-w-[1240px] px-5 lg:px-8">
        <SectionHead eyebrow="On Instagram" title="Tips and updates *for café owners*" sub="Short posts on running a café better, and what's new in Restropi." />
      </div>

      <div className="mx-auto mt-8 max-w-[1240px] px-5 lg:mt-12 lg:px-8">
        <div ref={live} className="sk-instagram-feed" data-embed-id="25737937" />
      </div>
      <Script src="https://widgets.sociablekit.com/instagram-feed/widget.js" strategy="lazyOnload" />
      {/* the widget, dressed like the rest of the page: no white box, rounded cards, our own Follow button below */}
      <style>{`
#instagram .sk-instagram-feed, #instagram .sk-widget-root { background: transparent !important; box-shadow: none !important; border: 0 !important; padding: 0 !important; }
#instagram .sk-profile, #instagram .sk-profile__actions, #instagram .sk-follow-button { display: none !important; }
#instagram .sk-layout-item { border-radius: 24px !important; overflow: hidden !important; box-shadow: 0 18px 40px -22px rgba(20,40,30,.35) !important; }
#instagram .sk-layout-item img, #instagram .sk-layout-item video { border-radius: 24px !important; }
#instagram .sk-carousel-prev, #instagram .sk-carousel-next { width: 52px !important; height: 52px !important; border-radius: 999px !important; background: #fff !important; color: rgb(var(--ink)) !important; box-shadow: 0 0 0 1px rgba(0,0,0,.08) !important; }
#instagram .sk-carousel-prev:hover, #instagram .sk-carousel-next:hover { background: rgb(var(--jade-soft)) !important; }
#instagram .sk-carousel-dot[aria-current="true"], #instagram .sk-carousel-dot.active { background: rgb(var(--jade)) !important; }
#instagram .sk_branding { margin-top: 8px !important; text-align: center; }
#instagram .sk_branding a { font-size: 12px !important; color: rgb(var(--ink) / .45) !important; text-decoration: none !important; }
`}</style>

      <div className={clsx("relative mt-8 lg:mt-12", widget && "hidden")}>
        <Scallop color="rgb(var(--jade) / 0.14)" className="-left-16 -top-12 h-[260px] w-[260px] lg:left-[3%] lg:h-[340px] lg:w-[340px]" />
        <Scallop color="rgb(var(--jade) / 0.22)" className="-right-14 bottom-0 h-[240px] w-[240px] lg:right-[5%] lg:h-[320px] lg:w-[320px]" />

        <div
          ref={row}
          className="flex items-start snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth scroll-px-5 px-5 pb-8 pt-2 lg:scroll-px-[max(2rem,calc((100vw_-_1240px)/2_+_2rem))] [scrollbar-width:none] lg:px-[max(2rem,calc((100vw_-_1240px)/2_+_2rem))] [&::-webkit-scrollbar]:hidden"
        >
          {POSTS.map((p, i) => (
            <a
              key={p.src}
              data-card
              href={PROFILE}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${p.alt} (opens Instagram)`}
              className={clsx(
                "group relative w-[72vw] max-w-[300px] shrink-0 snap-start overflow-hidden rounded-[24px] bg-white shadow-[0_18px_40px_-22px_rgba(20,40,30,.35)] ring-1 ring-black/[.05] transition duration-300 hover:-translate-y-1 sm:w-[300px]",
                i % 2 === 1 && "lg:mt-10",
              )}
            >
              <Image src={p.src} alt={p.alt} width={720} height={900} sizes="(min-width: 640px) 300px, 72vw" className="aspect-[4/5] h-auto w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
              <span className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-ink opacity-0 shadow transition group-hover:opacity-100">
                <ArrowUpRight size={18} />
              </span>
            </a>
          ))}
        </div>
      </div>

      <div className="mx-auto mt-6 flex max-w-[1240px] items-center justify-center gap-3 px-5 lg:mt-8 lg:px-8">
        <button type="button" onClick={() => go(-1)} aria-label="Previous posts" className={clsx(widget && "!hidden", "hidden h-[52px] w-[52px] place-items-center rounded-full bg-white text-ink ring-1 ring-black/[.08] transition hover:bg-jade-soft sm:grid")}>
          <ArrowLeft size={20} />
        </button>
        <a
          href={PROFILE}
          target="_blank"
          rel="noopener noreferrer"
          className="group inline-flex h-[52px] items-center gap-3 rounded-full bg-ink pl-5 pr-2 text-[15.5px] font-semibold text-white transition hover:bg-jade-deep"
        >
          <Instagram size={20} />
          Follow on Instagram
          <span className="grid h-9 w-9 place-items-center rounded-full bg-white/15 transition group-hover:bg-white/25">
            <ArrowUpRight size={18} />
          </span>
        </a>
        <button type="button" onClick={() => go(1)} aria-label="Next posts" className={clsx(widget && "!hidden", "hidden h-[52px] w-[52px] place-items-center rounded-full bg-white text-ink ring-1 ring-black/[.08] transition hover:bg-jade-soft sm:grid")}>
          <ArrowRight size={20} />
        </button>
      </div>
    </section>
  );
}
