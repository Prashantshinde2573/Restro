"use client";

// Festival posters: greeting posters from Restropi with this restaurant's name, logo, phone and
// address on them, ready to share on WhatsApp. Growth and up can add an offer. 8 days after the
// festival the images go; the list of posters received stays.
import clsx from "clsx";
import { Download, Image as ImageIcon, Lock, Share2, Ticket, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button, Empty, Page, PageHeader, Pill, Segmented, Sheet, inputCls } from "@/components/ui";
import { useToast } from "@/components/toast";
import { couponState } from "@/components/coupons";
import { L, dateLocale } from "@/lib/i18n";
import { couponIsPrivate, couponLabel, useCoupons, useMe } from "@/lib/live";
import { isOwner } from "@/lib/access";
import { markPosterDownloaded, myPosters, savePosterOffer } from "@/lib/cloud";
import { OFFER_MAX, REMIND_BEFORE_CLEAR_DAYS, addDays, todayIN, type OwnerPoster, type OwnerPosters, type PosterOffer } from "@/lib/posters";
import { drawPoster, posterBlob, sharePoster, downloadPoster, OFFER_PLACES, POSTER_STYLES, TEXT_COLOURS, type OfferPlace, type PosterStyle } from "@/lib/poster-canvas";
import type { Coupon } from "@/lib/types";
import { setPosterCount } from "@/components/poster-notices";

const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(dateLocale(), { day: "numeric", month: "short", year: "numeric" });
const short = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const fileName = (p: OwnerPoster) => `${p.title}-${p.eventDate}`.replace(/[^\w\-]+/g, "-");

/** A coupon as one short poster line: "10% off on ₹500+ · Code DIWALI · till 5 Nov". */
function couponOffer(c: Coupon): string {
  const parts = [couponLabel(c), `Code ${c.code}`, c.validTo ? `till ${short(c.validTo)}` : ""].filter(Boolean);
  while (parts.length > 1 && parts.join(" · ").length > OFFER_MAX) parts.pop();
  return parts.join(" · ").slice(0, OFFER_MAX);
}

export default function PostersPage() {
  const me = useMe();
  const [data, setData] = useState<OwnerPosters | null>(null);
  const [err, setErr] = useState("");
  const load = () => {
    setErr("");
    myPosters()
      .then((d) => {
        setData(d);
        setPosterCount(d.current.filter((p) => !p.downloadedAt).length);
      })
      .catch((e: Error) => setErr(e.message));
  };
  useEffect(() => {
    if (isOwner(me)) load();
  }, [me?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (me && !isOwner(me))
    return (
      <Page>
        <PageHeader title={L("Festival posters")} />
        <Empty icon={<Lock size={26} />} title={L("For the owner")} body={L("Only the owner can open festival posters.")} />
      </Page>
    );

  return (
    <Page>
      <PageHeader title={L("Festival posters")} subtitle={L("Greetings with your name and logo, ready to share")} />
      {err ? (
        <div className="rounded-group bg-rose-soft p-4 text-[14px] text-rose">{L(err)}</div>
      ) : !data ? (
        <div className="py-16 text-center text-muted">{L("Loading…")}</div>
      ) : (
        <div className="space-y-8">
          {!data.on ? (
            <Empty
              icon={<ImageIcon size={26} />}
              title={L("Festival posters come with Growth")}
              body={L("Ready greeting posters for every festival, with your name and logo. Contact support to get them.")}
            />
          ) : data.current.length === 0 ? (
            <Empty icon={<ImageIcon size={26} />} title={L("No posters right now")} body={L("A few days before each festival your poster shows up here.")} />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {data.current.map((p) => (
                <PosterCard key={p.occasionId} p={p} data={data} onChanged={load} />
              ))}
            </div>
          )}
          {data.on && !data.canOffer && data.current.length > 0 && (
            <p className="text-[13px] text-muted">{L("Add your offers on posters with the Growth plan.")}</p>
          )}

          {data.past.length > 0 && (
            <section>
              <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">{L("Past posters")}</h2>
              <div className="overflow-hidden rounded-group bg-surface">
                {data.past.map((p) => (
                  <div key={p.occasionId} className="flex items-center gap-3 border-b border-line/80 px-4 py-3 last:border-0">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sunken text-muted"><ImageIcon size={17} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{L(p.title)}</span>
                      <span className="block truncate text-[12.5px] text-muted">
                        {[day(p.eventDate), p.downloadedAt ? L("downloaded") : L("received"), p.offer ? L("offer: {0}", p.offer.text) : ""].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <Pill tone="neutral">{L("Expired")}</Pill>
                  </div>
                ))}
              </div>
              <p className="mt-2 px-1 text-[12.5px] text-muted">{L("Images are removed {0} days after each festival. Posters you saved stay on your phone.", 8)}</p>
            </section>
          )}
        </div>
      )}
    </Page>
  );
}

function PosterCard({ p, data, onChanged }: { p: OwnerPoster; data: OwnerPosters; onChanged: () => void }) {
  const toast = useToast();
  const [size, setSize] = useState<"post" | "status">("post");
  const [img, setImg] = useState<string | null>(null);
  const [fail, setFail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  // the look of the name strip, remembered on this device for every poster
  const [style, setStyleState] = useState<PosterStyle>("classic");
  const [offerAt, setOfferAtState] = useState<OfferPlace>("bottom");
  const [textColor, setTextColorState] = useState("#FFFFFF");
  useEffect(() => {
    try {
      const v = localStorage.getItem("restropi.posterStyle");
      if (v === "royal" || v === "classic" || v === "simple") setStyleState(v);
      const t = localStorage.getItem("restropi.posterText");
      if (t && /^#[0-9a-f]{6}$/i.test(t)) setTextColorState(t);
      const o = localStorage.getItem("restropi.posterOffer");
      if (o === "bottom" || o === "corner") setOfferAtState(o);
    } catch {}
  }, []);
  const setTextColor = (v: string) => {
    setTextColorState(v);
    try {
      localStorage.setItem("restropi.posterText", v);
    } catch {}
  };
  const setOfferAt = (v: OfferPlace) => {
    setOfferAtState(v);
    try {
      localStorage.setItem("restropi.posterOffer", v);
    } catch {}
  };
  const setStyle = (v: PosterStyle) => {
    setStyleState(v);
    try {
      localStorage.setItem("restropi.posterStyle", v);
    } catch {}
  };
  const design = size === "status" && p.status ? p.status : p.post!;
  const input = useMemo(() => ({ design, details: data.details, offer: p.offer, greeting: p.greeting, style, offerAt, textColor }), [design, data.details, p.offer, p.greeting, style, offerAt, textColor]);

  useEffect(() => {
    let live = true;
    setFail(false);
    drawPoster(input)
      .then((cv) => live && setImg(cv.toDataURL("image/jpeg", 0.85)))
      .catch(() => live && setFail(true));
    return () => { live = false; };
  }, [input]);

  const daysLeft = Math.round((Date.parse(p.clearsOn) - Date.parse(todayIN())) / 86_400_000);
  const lastSave = addDays(p.clearsOn, -1);

  const act = async (how: "share" | "download") => {
    setBusy(true);
    try {
      const blob = await posterBlob(input);
      const r = how === "share" ? await sharePoster(blob, fileName(p)) : (downloadPoster(blob, fileName(p)), "downloaded");
      if (r !== "cancelled") {
        void markPosterDownloaded(p.occasionId);
        if (r === "downloaded") toast(L("Poster saved"));
        if (!p.downloadedAt) onChanged();
      }
    } catch {
      toast(L("Couldn't make the poster. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-group bg-surface">
      <div className="relative bg-sunken">
        {/* the poster in its own shape (square post, tall status, or whatever the design is) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {img ? <img src={img} alt={L(p.title)} className="block h-auto w-full" /> : <div className="flex aspect-square items-center justify-center text-[13px] text-muted">{fail ? L("Couldn't load the poster") : L("Loading…")}</div>}
      </div>
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-[16px] font-semibold">{L(p.title)}</div>
            <div className="text-[13px] text-muted">{day(p.eventDate)}</div>
          </div>
          {p.status && <Segmented value={size} onChange={setSize} options={[{ value: "post", label: "Post" }, { value: "status", label: "Status" }]} />}
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-muted">{L("Name style")}</span>
          <Segmented value={style} onChange={setStyle} options={POSTER_STYLES.map((o) => ({ value: o.value, label: L(o.label) }))} />
        </div>
        {style === "simple" && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-muted">{L("Text colour")}</span>
            <div className="flex items-center gap-1.5">
              {TEXT_COLOURS.map((col) => (
                <button
                  key={col}
                  onClick={() => setTextColor(col)}
                  aria-label={col}
                  className={`h-8 w-8 rounded-full ring-1 ring-line ${textColor.toLowerCase() === col.toLowerCase() ? "outline outline-2 outline-offset-2 outline-jade" : ""}`}
                  style={{ background: col }}
                />
              ))}
              <label className={`relative h-8 w-8 cursor-pointer overflow-hidden rounded-full ring-1 ring-line ${TEXT_COLOURS.some((x) => x.toLowerCase() === textColor.toLowerCase()) ? "" : "outline outline-2 outline-offset-2 outline-jade"}`} style={{ background: "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" }} aria-label={L("Other colour")}>
                <input type="color" value={textColor} onChange={(e) => setTextColor(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
              </label>
            </div>
          </div>
        )}
        {p.offer && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-muted">{L("Offer place")}</span>
            <Segmented value={offerAt} onChange={setOfferAt} options={OFFER_PLACES.map((o) => ({ value: o.value, label: L(o.label) }))} />
          </div>
        )}
        {daysLeft <= REMIND_BEFORE_CLEAR_DAYS + 1 && (
          <div className="rounded-ctl bg-saffron-soft px-3 py-2 text-[13px] text-saffron">{L("Available till {0}. Download it to keep it.", day(lastSave))}</div>
        )}
        {data.canOffer && (
          p.offer ? (
            <button onClick={() => setOfferOpen(true)} className="flex w-full items-center gap-2 rounded-ctl bg-saffron-soft px-3 py-2 text-left text-[13.5px] font-semibold text-saffron">
              <Ticket size={15} /> <span className="min-w-0 flex-1 truncate">{p.offer.text}</span> <span className="text-[12.5px] font-medium">{L("Change")}</span>
            </button>
          ) : (
            <button onClick={() => setOfferOpen(true)} className="flex items-center gap-1.5 text-[14px] font-semibold text-jade"><Ticket size={15} /> {L("Add an offer")}</button>
          )
        )}
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => act("share")} disabled={busy || !img}><Share2 size={17} /> {L("Share")}</Button>
          <Button variant="tinted" onClick={() => act("download")} disabled={busy || !img} aria-label={L("Download")}><Download size={17} /></Button>
        </div>
      </div>
      {offerOpen && <OfferSheet p={p} onClose={() => setOfferOpen(false)} onSaved={() => { setOfferOpen(false); onChanged(); }} />}
    </div>
  );
}

function OfferSheet({ p, onClose, onSaved }: { p: OwnerPoster; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const coupons = useCoupons().filter((c) => couponState(c).tone === "jade" && !couponIsPrivate(c));
  const [text, setText] = useState(p.offer?.text ?? "");
  const [couponId, setCouponId] = useState<string | undefined>(p.offer?.couponId);
  const [busy, setBusy] = useState(false);
  const save = async (offer: PosterOffer | null) => {
    setBusy(true);
    try {
      await savePosterOffer(p.occasionId, offer);
      toast(offer ? L("Offer added") : L("Offer removed"));
      onSaved();
    } catch (e) {
      toast(L((e as Error).message));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={L("Offer on the poster")}
      footer={<Button className="w-full" disabled={busy || !text.trim()} onClick={() => save({ text: text.trim(), ...(couponId ? { couponId } : {}) })}>{L("Save offer")}</Button>}
    >
      {coupons.length > 0 && (
        <>
          <h3 className="mb-2 text-[13px] font-semibold text-muted">{L("Pick an offer")}</h3>
          <div className="overflow-hidden rounded-group bg-surface">
            {coupons.map((c) => {
              const line = couponOffer(c);
              const on = couponId === c.id;
              return (
                <button key={c.id} onClick={() => { setCouponId(c.id); setText(line); }} className={clsx("flex w-full items-center gap-3 border-b border-line/70 px-4 py-3 text-left last:border-0", on && "bg-jade-soft")}>
                  <Ticket size={16} className="shrink-0 text-saffron" />
                  <span className="min-w-0 flex-1 truncate text-[14.5px] font-medium">{line}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
      <h3 className="mb-2 mt-5 text-[13px] font-semibold text-muted">{coupons.length ? L("Or write your own") : L("Write your offer")}</h3>
      <input className={inputCls} maxLength={OFFER_MAX} placeholder={L("e.g. Free dessert on every thali")} value={text} onChange={(e) => { setText(e.target.value); setCouponId(undefined); }} />
      <div className="mt-1 text-right text-[12px] text-muted tnum">{text.length}/{OFFER_MAX}</div>
      {p.offer && (
        <button onClick={() => save(null)} disabled={busy} className="mt-4 flex items-center gap-1.5 text-[14px] font-medium text-rose"><X size={15} /> {L("Remove offer")}</button>
      )}
    </Sheet>
  );
}
