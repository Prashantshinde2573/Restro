import type { Metadata } from "next";
import { pageMeta } from "@/lib/site";
import type { ReactNode } from "react";
import { MobileCta, SiteFooter, SiteNav } from "@/components/site/chrome";
import { HelpChat } from "@/components/site/chat";
import { SiteMotion } from "@/components/site/motion";
import { DEFAULT_CONTACT_EMAIL } from "@/lib/config";

export const metadata: Metadata = pageMeta("/terms", "Terms & conditions", "The terms for using Restropi: plans, free trial, payments, cancellation and refunds, and your responsibilities.");

const EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || DEFAULT_CONTACT_EMAIL;
const UPDATED = "7 December 2026";

const toc = [
  ["about", "About these terms"],
  ["service", "The service"],
  ["account", "Your account and staff"],
  ["plans", "Plans, trial and payment"],
  ["refunds", "Cancellation and refunds"],
  ["yours", "Your responsibilities"],
  ["guest-pay", "Payments from your guests"],
  ["data", "Your data"],
  ["uptime", "Availability and support"],
  ["use", "Fair use"],
  ["others", "Other services"],
  ["liability", "Limits of liability"],
  ["end", "Suspension and closing an account"],
  ["changes", "Changes to these terms"],
  ["law", "Law and disputes"],
  ["contact", "Contact"],
] as const;

function Sec({ id, n, title, children }: { id: string; n: number; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-28 border-t border-black/[.06] pt-8">
      <h2 className="text-[22px] font-semibold tracking-tight sm:text-[24px]">
        <span className="mr-2 text-jade tnum">{String(n).padStart(2, "0")}</span>
        {title}
      </h2>
      <div className="mt-4 space-y-4 text-[15.5px] leading-[1.7] text-ink/75 [&_b]:font-semibold [&_b]:text-ink [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">{children}</div>
    </section>
  );
}

const link = "font-semibold text-jade underline-offset-4 hover:underline";

export default function TermsPage() {
  return (
    <SiteMotion>
      <div className="min-h-dvh overflow-x-clip bg-canvas">
        <SiteNav />
        <main className="mx-auto max-w-[1240px] px-5 pb-16 pt-28 lg:px-8 lg:pb-24 lg:pt-40">
          <div className="max-w-3xl">
            <h1 className="text-[38px] font-semibold leading-[1.05] tracking-tight sm:text-[52px]">Terms &amp; conditions</h1>
            <p className="mt-4 text-[17px] leading-relaxed text-ink/65">
              These terms apply when a restaurant or café signs up for Restropi and when its owner and staff use the app. By creating an account or paying for a plan, you agree to them.
            </p>
            <p className="mt-2 text-[13.5px] text-ink/65">Last updated: {UPDATED}</p>
          </div>

          <div className="mt-10 grid gap-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-16">
            <nav className="hidden lg:block" aria-label="On this page">
              <div className="sticky top-28 space-y-1 text-[14px]">
                {toc.map(([id, label], i) => (
                  <a key={id} href={`#${id}`} className="block rounded-[10px] px-3 py-1.5 text-ink/70 transition hover:bg-white hover:text-ink">
                    <span className="mr-2 text-ink/65 tnum">{String(i + 1).padStart(2, "0")}</span>
                    {label}
                  </a>
                ))}
              </div>
            </nav>

            <article className="max-w-3xl space-y-10">
              <Sec id="about" n={1} title="About these terms">
                <p>
                  Restropi is run by <b>Uddhav Jagtap, Kolhapur, Maharashtra</b> (&ldquo;Restropi&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;). &ldquo;You&rdquo; means the restaurant or café that holds the account, and its owner. How we handle personal data is explained in our{" "}
                  <a href="/privacy" className={link}>Privacy policy</a>.
                </p>
              </Sec>

              <Sec id="service" n={2} title="The service">
                <p>Restropi is online software for running a café or restaurant: billing with GST and UPI QR, kitchen orders, tables, QR ordering, stock, khata, staff attendance and salary, cash and expenses, reports and guest tools. What you get depends on your plan and any add-ons, as shown on our <a href="/pricing" className={link}>pricing page</a>.</p>
                <p>Restropi runs in a web browser and needs an internet connection. If the connection drops, orders and payments wait on the device and are saved when it is back.</p>
              </Sec>

              <Sec id="account" n={3} title="Your account and staff">
                <ul>
                  <li>Give correct details when you sign up, including your business name, GSTIN and UPI ID if you use them.</li>
                  <li>You are responsible for everything done with your account and your staff logins. Keep your password private, give each staff member their own PIN, and remove staff who leave.</li>
                  <li>Choose what each staff member can see and do. The activity log shows who did what.</li>
                  <li>Tell us straight away if you think someone has used your account without permission.</li>
                </ul>
              </Sec>

              <Sec id="plans" n={4} title="Plans, trial and payment">
                <ul>
                  <li><b>Free trial:</b> new restaurants normally get a 7-day free trial. No payment is taken during the trial.</li>
                  <li><b>Prices:</b> plans are priced per restaurant, for the outlets the plan allows, and paid in advance for 1 month, 6 months or 1 year. Prices are on the pricing page or in a written quotation from us. Taxes are added where the law requires them.</li>
                  <li><b>Payment:</b> plans and add-ons are paid online through Razorpay, or by UPI or bank transfer when agreed with us. A plan starts on the day payment is received.</li>
                  <li><b>Renewal:</b> plans do not renew by themselves. We remind you before your plan ends, and you renew by paying for the next period.</li>
                  <li><b>When a plan ends:</b> we may give a short grace period. After that, billing and the QR menu stop until you renew. Your data is kept, and you can still sign in, renew or export it.</li>
                  <li><b>Price changes:</b> a new price applies from your next renewal, never to a period you have already paid for.</li>
                </ul>
              </Sec>

              <Sec id="refunds" n={5} title="Cancellation and refunds">
                <ul>
                  <li><b>During the free trial</b>, you can stop at any time. Nothing is charged.</li>
                  <li><b>Before your subscription is activated</b>, you can cancel and get a full refund of what you paid.</li>
                  <li><b>If the service could not be started because of a technical problem on our side</b>, write to us and we will review a refund.</li>
                  <li><b>Yearly and other prepaid plans</b>: if you cancel after the plan has started, the remaining period is normally not refunded. Your plan keeps working until its end date.</li>
                  <li>Approved refunds go back to the original payment method, usually within 7 to 10 working days.</li>
                </ul>
                <p>To cancel or ask for a refund, write to <a href={`mailto:${EMAIL}`} className={link}>{EMAIL}</a> from your account&apos;s email.</p>
              </Sec>

              <Sec id="yours" n={6} title="Your responsibilities">
                <ul>
                  <li><b>Tax and bills:</b> you are responsible for your GST, prices, menu and the bills you give guests. Restropi calculates from the settings you enter; check them, and ask your accountant if you are unsure.</li>
                  <li><b>Guests&apos; data:</b> you decide how your guests&apos; data is used. Collect only what you need, and send offers on WhatsApp only to guests who agreed to receive them.</li>
                  <li><b>Khata and salary:</b> amounts in khata and salary records are what you and your staff enter. Settling them with guests and staff is between you and them.</li>
                  <li><b>Your content:</b> menus, photos, logos and messages you add must be yours or used with permission.</li>
                </ul>
              </Sec>

              <Sec id="guest-pay" n={7} title="Payments from your guests">
                <p>Guests pay you directly: to your UPI ID, your card machine, cash, or your own Razorpay account for online payment from the table. Restropi does not receive or hold your money. Refunds, chargebacks and disputes with guests are between you, the guest and your payment provider.</p>
              </Sec>

              <Sec id="data" n={8} title="Your data">
                <ul>
                  <li>Your restaurant&apos;s data belongs to you. We use it only to run Restropi for you, as explained in our <a href="/privacy" className={link}>Privacy policy</a>.</li>
                  <li>You can download it any time from Settings → Export your data.</li>
                  <li>We back up each restaurant&apos;s data every night and keep a copy outside the app as well. Still, keep your own copies of anything important.</li>
                </ul>
              </Sec>

              <Sec id="uptime" n={9} title="Availability and support">
                <ul>
                  <li>We work to keep Restropi running all the time, but it may sometimes be slow or unavailable, for example during maintenance or problems with internet or hosting providers. We do not promise uninterrupted service.</li>
                  <li>Support is on WhatsApp and email. We reply as soon as we can, usually within one working day.</li>
                  <li>We keep improving Restropi, so features and screens may change. We will not remove a main feature of your plan during a period you have paid for.</li>
                </ul>
              </Sec>

              <Sec id="use" n={10} title="Fair use">
                <p>Do not misuse Restropi. This includes trying to reach another restaurant&apos;s data, testing our security without permission, copying or reselling the app, sending spam through it, or using it for anything illegal.</p>
              </Sec>

              <Sec id="others" n={11} title="Other services">
                <p>Some features use other companies&apos; services, such as WhatsApp, Razorpay and Google. Their own terms apply to them, and we are not responsible if they change or stop a service.</p>
              </Sec>

              <Sec id="liability" n={12} title="Limits of liability">
                <p>Restropi is provided as it is. As far as the law allows, we are not liable for indirect losses such as lost profit, lost business or lost data, and our total liability for any claim is limited to what you paid us for Restropi in the 3 months before the claim.</p>
              </Sec>

              <Sec id="end" n={13} title="Suspension and closing an account">
                <ul>
                  <li>We may suspend an account that breaks these terms, does not pay, or puts other users or the service at risk. Where we can, we will warn you first.</li>
                  <li>You can close your account at any time by writing to us. Export your data first: once closed, we delete it within 30 days, except what the law requires us to keep.</li>
                </ul>
              </Sec>

              <Sec id="changes" n={14} title="Changes to these terms">
                <p>We may update these terms when our service or the law changes. The date at the top shows the latest version. If a change is important, we will tell you in the app or by email before it applies.</p>
              </Sec>

              <Sec id="law" n={15} title="Law and disputes">
                <p>These terms are governed by the laws of India. If a dispute cannot be settled by talking to us first, the courts in <b>Kolhapur, Maharashtra</b> will have jurisdiction.</p>
              </Sec>

              <Sec id="contact" n={16} title="Contact">
                <p>
                  Restropi, Uddhav Jagtap, Kolhapur, Maharashtra · <a href={`mailto:${EMAIL}`} className={link}>{EMAIL}</a>
                </p>
              </Sec>
            </article>
          </div>
        </main>
        <SiteFooter />
        <MobileCta />
        <HelpChat />
      </div>
    </SiteMotion>
  );
}
