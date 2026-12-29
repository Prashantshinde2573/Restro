"use client";

// Client reviews: a real owner's video (SK Café), shown in a phone-sized frame. Tap to play with sound.
import { useRef, useState } from "react";
import { Play, Quote } from "lucide-react";
import { SectionHead } from "./head";

export function Reviews() {
  const vid = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const play = () => {
    const v = vid.current;
    if (!v) return;
    v.muted = false;
    v.play().catch(() => {});
  };
  return (
    <section id="reviews" className="relative isolate scroll-mt-20 overflow-hidden bg-canvas py-14 lg:py-28">
      <div className="mx-auto max-w-[1240px] px-5 lg:px-8">
        <SectionHead eyebrow="Client reviews" title="Hear it from *café owners*" sub="Real cafés, real counters. See how Restropi runs their day." />

        <div className="mt-10 grid items-center gap-10 lg:mt-16 lg:grid-cols-[minmax(0,420px)_1fr] lg:gap-20 lg:justify-center">
          <div className="relative mx-auto w-full max-w-[340px]">
            <div aria-hidden className="absolute -inset-6 -z-10 rounded-[48px] bg-jade/10 blur-2xl" />
            <div className="relative overflow-hidden rounded-[32px] bg-ink shadow-[0_30px_60px_-30px_rgba(20,40,30,.55)] ring-1 ring-black/10">
              <video
                ref={vid}
                className="block aspect-[9/16] w-full object-cover"
                src="/site/reviews/sk-cafe.mp4?v=2"
                poster="/site/reviews/sk-cafe.jpg?v=2"
                preload="none"
                playsInline
                controls={playing}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => setPlaying(false)}
              />
              {!playing && (
                <button
                  type="button"
                  onClick={play}
                  aria-label="Play the SK Café review video"
                  className="group absolute inset-0 flex items-end justify-between bg-gradient-to-t from-black/70 via-black/10 to-transparent p-5 text-left text-white"
                >
                  <span>
                    <span className="block text-[17px] font-semibold">SK Café</span>
                    <span className="block text-[13px] text-white/75">Restropi customer</span>
                  </span>
                  <span className="grid h-14 w-14 place-items-center rounded-full bg-white text-ink shadow-lg transition group-hover:scale-105 group-hover:bg-[#E3F5EE] group-hover:text-jade-deep">
                    <Play className="ml-0.5 h-6 w-6 fill-current" />
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="mx-auto max-w-[520px] text-center lg:mx-0 lg:text-left">
            <Quote aria-hidden className="mx-auto h-10 w-10 text-jade lg:mx-0" />
            <p className="mt-5 text-[22px] font-semibold leading-snug text-ink lg:text-[28px]">
              Orders, KOTs and bills in one place, so the team spends less time at the counter and more time with guests.
            </p>
            <p className="mt-5 text-[15px] text-ink/60">Watch the owner of SK Café talk about running the café on Restropi.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3 lg:justify-start">
              {["Table QR ordering", "Kitchen KOT", "Fast billing"].map((t) => (
                <span key={t} className="rounded-full bg-white px-4 py-2 text-[13.5px] font-medium text-ink/75 ring-1 ring-black/[0.06]">{t}</span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
