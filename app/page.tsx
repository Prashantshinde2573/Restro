import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PricingTable } from "@/components/pricing";
import { MobileCta, SiteFooter, SiteNav } from "@/components/site/chrome";
import { Hero, MadeFor } from "@/components/site/hero";
import { HelpChat } from "@/components/site/chat";
import { SiteMotion } from "@/components/site/motion";
import { JsonLd } from "@/components/site/json-ld";
import { SectionHead } from "@/components/site/head";
import { Only, Story, WhyRestropi } from "@/components/site/sections";
import { BrochureBook } from "@/components/site/brochure";
import { ScanStory } from "@/components/site/scan-story";
import { InstaFeed } from "@/components/site/insta-feed";
import { Reviews } from "@/components/site/reviews";

export default function Landing() {
  return (
    <SiteMotion>
      <div className="min-h-dvh overflow-x-clip bg-canvas">
        <JsonLd page="home" />
        <SiteNav onVideo />
        <main>
          <Hero />
          <MadeFor />
          <ScanStory />
          <WhyRestropi />
          <BrochureBook />
          <Story />
          <Only />
          <Reviews />
          <InstaFeed />

          <section id="pricing" className="relative isolate scroll-mt-20 overflow-hidden py-14 lg:py-28">
            <div className="relative mx-auto max-w-[1240px] px-5 lg:px-8">
              <SectionHead eyebrow="Pricing" title="Simple pricing, *one price.*" sub="Every plan includes unlimited bills, free updates and WhatsApp support in Marathi, Hindi and English." />
              <div className="mt-6 lg:mt-8">
                <PricingTable />
              </div>
              <div data-reveal className="mt-8 flex flex-col items-center gap-2 text-center lg:mt-10">
                <Link
                  href="/pricing"
                  className="group inline-flex h-[52px] items-center gap-3 rounded-full bg-white pl-6 pr-2 text-[15.5px] font-semibold text-ink ring-1 ring-black/[.06] transition hover:bg-jade-soft"
                >
                  Compare all plans in detail
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-white transition group-hover:translate-x-0.5">
                    <ArrowRight size={17} />
                  </span>
                </Link>
                <span className="text-[13px] text-ink/65">Every feature, side by side</span>
              </div>
            </div>
          </section>

        </main>
        <SiteFooter />
        <MobileCta />
        <HelpChat />
      </div>
    </SiteMotion>
  );
}
