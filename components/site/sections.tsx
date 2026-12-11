"use client";

import clsx from "clsx";
import { useRef, type ComponentType, type ReactNode } from "react";
import { IconArrow, IconForecast, IconPoster, IconPulse, IconShield, IconSplit, IconVoice, IconBill, IconReports } from "./icons";
import { PulseNote } from "./mockups";
import { SectionHead } from "./head";
import { Swipe } from "./swipe";
import { useTilt } from "./motion";
import { ChefHat } from "lucide-react";

type Icon = ComponentType<{ size?: number; className?: string }>;


/* ================= how it works: four steps ================= */
const steps: { n: string; t: string; d: string; tag: string; art: ReactNode }[] = [
  { n: "Step one", t: "Talk to us", d: "We create your account and logins.", tag: "Takes 5 minutes", art: <StepAccount /> },
  { n: "Step two", t: "Add menu and tables", d: "Dishes, prices, photos and table QRs.", tag: "We help you", art: <StepMenu /> },
  { n: "Step three", t: "Start billing", d: "Phone, tablet or the laptop you have.", tag: "Same day", art: <StepBill /> },
  { n: "Step four", t: "Get paid, see it all", d: "UPI on every bill, a note each morning.", tag: "Every day", art: <StepPaid /> },
];

export function Story() {
  return (
    <section id="story" className="scroll-mt-20 bg-white py-14 lg:py-28">
      <div className="mx-auto max-w-[1240px] px-5 lg:px-8">
        <SectionHead eyebrow="How it works" title="Start in four steps. *Live the same day.*" />
        <div className="mt-8 grid grid-cols-2 gap-2.5 lg:mt-12 lg:grid-cols-4 lg:gap-3" data-reveal-group>
          {steps.map((s, i) => (
            // earlier cards sit above later ones, so the arrow between two cards isn't covered
            <article key={s.n} style={{ zIndex: steps.length - i }} className="group relative flex h-full min-h-[250px] flex-col rounded-[22px] bg-[#f4f5f3] p-4 sm:min-h-[340px] sm:p-6 lg:min-h-[420px] lg:rounded-[28px] lg:p-7">
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink/65 sm:text-[12.5px]">{s.n}</div>
              <h3 className="mt-1 text-[16px] font-semibold leading-tight tracking-[-0.02em] sm:text-[22px]">{s.t}</h3>
              <p className="mt-1 hidden text-[14px] leading-snug text-ink/65 sm:block">{s.d}</p>
              <div className="relative -mx-2 flex max-h-[130px] flex-1 items-center justify-center overflow-hidden py-3 sm:mx-0 sm:max-h-none sm:overflow-visible sm:py-6">
                <div className="origin-center scale-[.6] sm:scale-100">{s.art}</div>
              </div>
              <span className="w-fit rounded-full bg-white px-3 py-1.5 text-[12px] font-medium shadow-[0_6px_16px_-10px_rgb(16_24_20/.3)] sm:px-4 sm:py-2 sm:text-[14px]">{s.tag}</span>
              {i < steps.length - 1 && (
                <span aria-hidden className="absolute -right-[22px] top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-[#f4f5f3] ring-[5px] ring-white lg:flex">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-jade text-white"><IconArrow size={13} /></span>
                </span>
              )}
            </article>
          ))}
        </div>
        <div data-reveal className="mt-6 flex justify-center lg:mt-10">
          <a href="#contact" className="group inline-flex h-[52px] items-center gap-3 rounded-full bg-ink pl-6 pr-2 text-[15.5px] font-semibold text-white transition hover:bg-jade-deep">
            Start with step one
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 transition-transform duration-500 group-hover:-rotate-45"><IconArrow size={16} /></span>
          </a>
        </div>
      </div>
    </section>
  );
}

const ease = "transition-transform duration-700 ease-[cubic-bezier(.2,.8,.2,1)]";
function StepAccount() {
  return (
    <div className="relative h-[170px] w-[210px]">
      <div className="absolute inset-0 flex flex-col items-center justify-center rounded-[20px] bg-white shadow-[0_20px_40px_-26px_rgb(16_24_20/.35)]">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-jade-soft text-[15px] font-semibold text-jade-deep">SL</span>
        <span className="mt-3 h-2.5 w-24 rounded-full bg-ink/10" />
        <span className="mt-2 h-2 w-32 rounded-full bg-ink/[.06]" />
        <span className="mt-1.5 h-2 w-28 rounded-full bg-ink/[.06]" />
      </div>
      <div className={`absolute inset-y-[-10px] left-[52%] right-[-14px] rounded-r-[20px] border-l border-white/80 bg-gradient-to-r from-white/30 to-[#e9ebe7]/90 backdrop-blur-[3px] ${ease} group-hover:translate-x-4`} />
    </div>
  );
}
function StepMenu() {
  return (
    <div className="relative w-[220px]">
      <div className={`relative z-10 flex items-center gap-3 rounded-[16px] bg-white p-3 shadow-[0_20px_40px_-24px_rgb(16_24_20/.4)] ${ease} group-hover:-translate-y-1`}>
        <span className="h-11 w-11 shrink-0 rounded-[11px] bg-gradient-to-br from-saffron/50 to-jade/30" />
        <span className="flex-1 space-y-1.5"><span className="block h-2.5 w-20 rounded-full bg-ink/15" /><span className="block h-2 w-28 rounded-full bg-ink/[.07]" /></span>
        <span className="absolute -right-3 -top-3 flex h-8 w-8 items-center justify-center rounded-full bg-jade text-white ring-4 ring-[#f4f5f3]">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>
        </span>
      </div>
      <div className="mx-4 -mt-2 h-10 rounded-b-[14px] bg-white/70" />
      <div className="mx-8 -mt-2 h-8 rounded-b-[12px] bg-white/40" />
    </div>
  );
}
function StepBill() {
  return (
    <div className="relative h-[170px] w-[150px]">
      <div className={`absolute inset-0 -rotate-[10deg] rounded-[18px] bg-white/60 ${ease} group-hover:-rotate-[14deg]`} />
      <div className={`absolute inset-0 -rotate-[4deg] rounded-[18px] bg-white/80 ${ease} group-hover:-rotate-[7deg]`} />
      <div className="absolute inset-0 flex flex-col items-center justify-center rounded-[18px] bg-white shadow-[0_20px_40px_-24px_rgb(16_24_20/.4)]">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-jade-soft text-jade">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" /></svg>
        </span>
        <span className="mt-4 h-2.5 w-16 rounded-full bg-ink/12 bg-ink/10" />
        <span className="mt-2 h-2 w-24 rounded-full bg-ink/[.06]" />
      </div>
    </div>
  );
}
function StepPaid() {
  return (
    <div className="relative h-[150px] w-[230px]">
      <span className={`absolute left-6 top-3 -rotate-[8deg] rounded-[8px] bg-white px-3 py-1.5 text-[13px] font-medium shadow-[0_8px_20px_-12px_rgb(16_24_20/.4)] ${ease} group-hover:-rotate-[12deg]`}>Paid by UPI ✓</span>
      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-[10px] bg-ink px-4 py-2.5 text-[14px] font-semibold text-white shadow-[0_14px_30px_-12px_rgb(16_24_20/.6)]">₹18,420 today</span>
      <span className={`absolute bottom-3 right-2 rotate-[7deg] rounded-[8px] bg-white px-3 py-1.5 text-[13px] font-medium shadow-[0_8px_20px_-12px_rgb(16_24_20/.4)] ${ease} group-hover:rotate-[11deg]`}>Day closed</span>
    </div>
  );
}

/* ================= things your current software doesn't do (dark glass) ================= */
const only: { icon: Icon; t: string; d: string }[] = [
  { icon: IconPulse, t: "A live note, not a dashboard", d: "Restropi Pulse tells you in one line what you've collected, what's cooking and what's still unpaid." },
  { icon: IconVoice, t: "Take orders by voice", d: "Captains say the order out loud, like “two masala dosa, one cold coffee”. Restropi adds the dishes to the order." },
  { icon: IconSplit, t: "Every group pays its own bill", d: "Strangers sharing a table get separate bills, and each group pays by UPI from the table QR. No calculator at the counter." },
  { icon: IconForecast, t: "Know tomorrow's prep today", d: "A prep list for tomorrow, based on what sold on the same day in the last four weeks." },
  { icon: IconShield, t: "Leak guard", d: "Flags cancelled orders and discounts every week, and shows who made them." },
  { icon: IconPoster, t: "Festival posters, ready to share", d: "Before every festival, a greeting poster with your name, logo and phone, and your offer on it. One tap to WhatsApp." },
  { icon: IconBill, t: "Khata and your real profit", d: "Regulars pay later on khata, with a WhatsApp of their dues. See the cash that should be in the drawer, and the month's profit after salary and rent." },
  { icon: IconReports, t: "Your day's report, in your inbox", d: "Every night at the time you pick: sales, cash, UPI, expenses and the drawer, as a neat PDF. Share it on WhatsApp in one tap." },
];

function TiltCard({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useTilt(ref, 6);
  return (
    <div style={{ perspective: "900px" }} className={className}>
      <div ref={ref} className="glass-dark glass-shine group h-full rounded-[28px] p-6 lg:p-7" style={{ transformStyle: "preserve-3d" }}>
        {children}
      </div>
    </div>
  );
}

export function Only() {
  const [first, second, ...rest] = only;
  return (
    <section className="px-2 py-2 sm:px-3">
      <div className="relative isolate overflow-hidden rounded-[30px] bg-[#0a0a0a] py-14 text-canvas sm:rounded-[40px] lg:py-24">
        <div className="relative mx-auto max-w-[1240px] px-5 lg:px-8">
          <SectionHead dark eyebrow="Only in Restropi" title="Things your current software *doesn't* do." />
          <Swipe dark className="mt-8 lg:mt-12" item="w-[84%] sm:w-[46%]" grid="lg:grid lg:grid-cols-6 lg:gap-4" spans={["lg:col-span-4", "lg:col-span-2", ...only.slice(2).map(() => (only.length - 2 === 4 ? "lg:col-span-3" : "lg:col-span-2"))]}>
            <TiltCard className="h-full">
              <div className="grid h-full gap-6 sm:grid-cols-[1fr_auto] sm:items-center">
                <div style={{ transform: "translateZ(30px)" }}>
                  <first.icon size={40} className="text-saffron" />
                  <h3 className="mt-5 text-[30px] font-semibold leading-[1.08] tracking-[-0.035em] lg:text-[36px]">{first.t}</h3>
                  <p className="mt-4 max-w-sm text-[16px] leading-relaxed text-canvas/65">{first.d}</p>
                </div>
                <div style={{ transform: "translateZ(60px)" }} className="justify-self-center">
                  <PulseNote className="!w-[270px] rotate-2 !bg-white/[.06] ring-1 ring-white/10" />
                </div>
              </div>
            </TiltCard>
            <TiltCard className="h-full">
              <div className="flex h-full flex-col" style={{ transform: "translateZ(30px)" }}>
                <second.icon size={36} className="text-saffron" />
                <h3 className="mt-5 text-[22px] font-semibold leading-tight">{second.t}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-canvas/65">{second.d}</p>
                <Wave />
              </div>
            </TiltCard>
            {rest.map((f) => (
              <TiltCard key={f.t} className="h-full">
                <div style={{ transform: "translateZ(24px)" }}>
                  <f.icon size={32} className="text-saffron" />
                  <h3 className="mt-5 text-[20px] font-semibold leading-tight">{f.t}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-canvas/65">{f.d}</p>
                </div>
              </TiltCard>
            ))}
          </Swipe>
        </div>
      </div>
    </section>
  );
}

/** Voice bars that breathe. */
function Wave() {
  const bars = [6, 14, 24, 34, 22, 40, 28, 16, 30, 20, 10, 26, 36, 18, 8];
  return (
    <div className="mt-auto flex h-16 items-center gap-1 pt-8" aria-hidden>
      {bars.map((h, i) => (
        <span key={i} className="w-1.5 rounded-full bg-saffron/80 motion-safe:animate-[wave_1.4s_ease-in-out_infinite]" style={{ height: h, animationDelay: `${-i * 0.11}s` }} />
      ))}
    </div>
  );
}


/* ---------------- Why Restropi: a bento of five reasons; photos melt into soft card colours ---------------- */
// Photos live in public/site/why/ (kitchen, payment, interior, team, storefront).

/** The Restropi thread: a dashed green route with dots and a small icon at its end. */
function Thread({ className, icon: Icon }: { className?: string; icon: ComponentType<{ size?: number; className?: string }> }) {
  return (
    <div aria-hidden className={clsx("pointer-events-none absolute", className)}>
      <svg viewBox="0 0 300 160" className="h-full w-full overflow-visible" fill="none">
        <path d="M4 156C40 96 120 40 268 30" stroke="currentColor" strokeWidth="1.6" strokeDasharray="5 6" strokeLinecap="round" />
        <circle cx="52" cy="104" r="4.5" fill="white" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="150" cy="50" r="4.5" fill="white" stroke="currentColor" strokeWidth="1.8" />
      </svg>
      <span className="absolute -right-3 -top-1 rotate-[-8deg]"><Icon size={26} className="" /></span>
    </div>
  );
}

/** Full photo with a dark shade from the bottom, where the white words sit. */
function Shade({ src, pos }: { src: string; pos: string }) {
  return (
    <>
      <div aria-hidden className="absolute inset-0 -z-20 bg-cover" style={{ backgroundImage: `url(${src})`, backgroundPosition: pos }} />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#121a16]/90 via-[#121a16]/45 to-[#121a16]/5" />
    </>
  );
}

const head = "text-[27px] font-semibold leading-[1.12] tracking-[-0.025em] lg:text-[32px]";
const line = "mt-2 max-w-[30ch] text-[15px] leading-snug lg:text-[16px]";

export function WhyRestropi() {
  return (
    <section id="why" className="scroll-mt-20 bg-canvas py-14 lg:py-28">
      <div className="mx-auto max-w-[1240px] px-5 lg:px-8">
        <SectionHead eyebrow="Why Restropi" title="Why owners *choose Restropi*" sub="Less running around. More guests coming back." />
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:mt-12 lg:h-[660px] lg:grid-cols-[26fr_14fr_33fr_26fr] lg:grid-rows-2 lg:gap-4">
          {/* 1 · kitchen: light, photo melting up */}
          <article className="relative isolate flex flex-col justify-end min-h-[320px] overflow-hidden rounded-[26px] bg-[#1d2b25] p-7 lg:col-start-1 lg:row-start-1 lg:min-h-0">
            <Shade src="/site/why/kitchen.webp" pos="center 40%" />
            <h3 className={clsx(head, "text-white")}>Straight to<br />the kitchen</h3>
            <p className={clsx(line, "text-white/80")}>No lost KOT slips.</p>
            <Thread icon={ChefHat} className="left-6 top-[16%] h-[90px] w-[62%] text-white" />
          </article>

          {/* 2 · money: dark, full photo */}
          <article className="relative isolate flex flex-col justify-end min-h-[320px] overflow-hidden rounded-[26px] bg-[#1d2b25] p-7 lg:col-span-2 lg:col-start-2 lg:row-start-1 lg:min-h-0">
            <Shade src="/site/why/payment.webp" pos="center 60%" />
            <h3 className={clsx(head, "text-white")}>Every rupee counted</h3>
            <p className={clsx(line, "text-white/80")}>Scan, pay by UPI.<br />The drawer matches at closing.</p>
          </article>

          {/* 3 · guests: tall, warm, photo in a soft arched window */}
          <article className="relative isolate flex flex-col justify-end min-h-[420px] overflow-hidden rounded-[26px] bg-[#2a211b] p-7 sm:row-span-2 lg:col-start-4 lg:row-span-2 lg:row-start-1 lg:min-h-0">
            <h3 className={clsx(head, "text-white")}>Guests<br />come back</h3>
            <p className={clsx(line, "text-white/80")}>Coupons, WhatsApp offers and festival posters.</p>
            <div aria-hidden className="absolute left-1/2 top-7 h-[52%] w-[84%] -translate-x-1/2 rounded-[999px] bg-white/10 p-3 ring-1 ring-white/15">
              <div className="h-full w-full rounded-[999px] bg-cover shadow-[inset_0_6px_18px_rgba(0,0,0,.25)]" style={{ backgroundImage: "url(/site/why/interior.webp)", backgroundPosition: "center 70%" }} />
            </div>
          </article>

          {/* 4 · team: wide, light, photo melting up */}
          <article className="relative isolate flex flex-col justify-end min-h-[320px] overflow-hidden rounded-[26px] bg-[#1d2b25] p-7 lg:col-span-2 lg:col-start-1 lg:row-start-2 lg:min-h-0">
            <Shade src="/site/why/team.webp" pos="center 25%" />
            <h3 className={clsx(head, "text-white")}>Your team, your language</h3>
            <p className={clsx(line, "text-white/80")}>Marathi, Hindi or English, on any phone.</p>
          </article>

          {/* 5 · any outlet: the storefront */}
          <article className="relative isolate flex flex-col justify-end min-h-[320px] overflow-hidden rounded-[26px] bg-[#1d2b25] p-7 lg:col-start-3 lg:row-start-2 lg:min-h-0">
            <h3 className={clsx(head, "text-white")}>Café, restaurant<br />or cloud kitchen</h3>
            <p className={clsx(line, "text-white/80")}>One app for every outlet you run.</p>
            <Shade src="/site/why/storefront.webp" pos="center 40%" />
          </article>
        </div>
      </div>
    </section>
  );
}
