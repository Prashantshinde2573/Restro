"use client";

// Super admin → Festival posters. Occasions (a festival from the list, or a custom one), their
// designs (shuffled between restaurants of a city), who gets posters, and the poster-only details.
import clsx from "clsx";
import { Check, ImagePlus, Plus, RefreshCw, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button, Field, Pill, Segmented, Sheet, inputCls } from "./ui";
import { useToast } from "./toast";
import { adminPosters, adminUploadPosterImages, type AdminOccasion, type AdminPosterRestaurant, type AdminPosters } from "@/lib/cloud";
import { SHOW_BEFORE_DAYS, addDays, clearsOn, todayIN, type PosterPhase } from "@/lib/posters";
import { designForUpload, drawPoster, toB64 } from "@/lib/poster-canvas";
import { fitLogo } from "@/lib/fit-logo";
import { plans } from "@/lib/plans";

const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const planName = (id: string) => plans.find((p) => p.id === id)?.name ?? id;
const PHASE: Record<PosterPhase, { tone: "sky" | "jade" | "saffron" | "neutral"; text: (o: AdminOccasion) => string }> = {
  soon: { tone: "sky", text: (o) => `Shows from ${day(o.show_from)}` },
  live: { tone: "jade", text: () => "Live" },
  ending: { tone: "saffron", text: (o) => `Images till ${day(addDays(clearsOn(o.last_day), -1))}` },
  expired: { tone: "neutral", text: () => "Expired · images cleared" },
};

export function PostersSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [data, setData] = useState<AdminPosters | null>(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<"occasions" | "restaurants">("occasions");
  const [editing, setEditing] = useState<AdminOccasion | "new" | null>(null);
  const [rest, setRest] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setErr("");
    try {
      const d = await adminPosters<AdminPosters>("list");
      setData(d);
      return d;
    } catch (e) {
      setErr((e as Error).message);
      return null;
    }
  };
  useEffect(() => {
    if (open) void load();
  }, [open]);

  const editingNow = editing && editing !== "new" ? data?.occasions.find((o) => o.id === editing.id) ?? editing : editing;
  const restNow = data?.restaurants.find((r) => r.id === rest) ?? null;
  const noCity = (data?.restaurants ?? []).filter((r) => r.on && !r.city.trim()).length;

  const runJob = async () => {
    setBusy(true);
    try {
      const r = await adminPosters<{ assigned: number; cleared: number }>("runJob");
      toast(`Done · ${r.assigned} assigned · ${r.cleared} cleared`);
      void load();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Festival posters" wide>
      <div className="flex items-center justify-between gap-2">
        <Segmented value={tab} onChange={setTab} options={[{ value: "occasions", label: "Occasions" }, { value: "restaurants", label: "Restaurants" }]} />
        <button onClick={runJob} disabled={busy} className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-muted hover:bg-sunken disabled:opacity-50" title="Assign designs and clear expired images now (also runs every night)">
          <RefreshCw size={14} className={clsx(busy && "animate-spin")} /> Run now
        </button>
      </div>

      {err ? (
        <div className="mt-4 rounded-group bg-rose-soft p-4 text-[14px] text-rose">{err}</div>
      ) : !data ? (
        <div className="py-12 text-center text-muted">Loading…</div>
      ) : tab === "occasions" ? (
        <div className="mt-4 space-y-3">
          <Button onClick={() => setEditing("new")}><Plus size={17} /> New occasion</Button>
          {data.occasions.length === 0 ? (
            <p className="py-8 text-center text-[14px] text-muted">No occasions yet.</p>
          ) : (
            <div className="overflow-hidden rounded-group bg-surface">
              {data.occasions.map((o) => {
                const p = PHASE[o.phase];
                return (
                  <button key={o.id} onClick={() => setEditing(o)} className="flex w-full items-center gap-3 border-b border-line/80 px-4 py-3 text-left last:border-0 hover:bg-sunken/50">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-ctl bg-sunken">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {o.designs[0]?.post ? <img src={o.designs[0].post} alt="" className="h-full w-full object-cover" /> : <ImagePlus size={18} className="text-faint" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{o.title}</span>
                      <span className="block truncate text-[12.5px] text-muted">
                        {[day(o.event_date), o.kind === "custom" ? "Custom" : "Festival", `${o.designs.length} design${o.designs.length === 1 ? "" : "s"}`, o.deliveries.length ? `${o.deliveries.length} restaurants` : ""].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <Pill tone={p.tone}>{p.text(o)}</Pill>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {noCity > 0 && <div className="rounded-group bg-saffron-soft px-4 py-3 text-[13.5px] text-saffron">{noCity} restaurant{noCity === 1 ? " has" : "s have"} no city: add it in the restaurant&apos;s details so designs shuffle well.</div>}
          <div className="overflow-hidden rounded-group bg-surface">
            {data.restaurants.map((r) => (
              <button key={r.id} onClick={() => setRest(r.id)} className="flex w-full items-center gap-3 border-b border-line/80 px-4 py-3 text-left last:border-0 hover:bg-sunken/50">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{r.name}</span>
                  <span className="block truncate text-[12.5px] text-muted">{[planName(r.plan), r.city || "No city", r.mode === "auto" ? "By plan" : r.mode === "on" ? "Switched on" : "Switched off"].join(" · ")}</span>
                </span>
                <Pill tone={r.on ? "jade" : "neutral"}>{r.on ? "Gets posters" : r.running ? "Off" : "Plan ended"}</Pill>
              </button>
            ))}
          </div>
        </div>
      )}

      {editingNow && data && (
        <OccasionSheet
          key={editingNow === "new" ? "new" : editingNow.id}
          o={editingNow === "new" ? null : editingNow}
          data={data}
          onClose={() => setEditing(null)}
          onSaved={async (id) => {
            const d = await load();
            // a new occasion opens again with its saved values, now with room for designs
            const fresh = id && editingNow === "new" ? d?.occasions.find((x) => x.id === id) : null;
            if (fresh) setEditing(fresh);
          }}
          onDeleted={() => { setEditing(null); void load(); toast("Deleted"); }}
        />
      )}
      {restNow && data && <RestaurantPosterSheet r={restNow} data={data} onClose={() => setRest(null)} onSaved={() => void load()} />}
    </Sheet>
  );
}

/* ---------------- one occasion ---------------- */
function OccasionSheet({ o, data, onClose, onSaved, onDeleted }: { o: AdminOccasion | null; data: AdminPosters; onClose: () => void; onSaved: (id?: string) => void; onDeleted: () => void }) {
  const toast = useToast();
  const first = data.festivals.find((f) => f.date >= todayIN()) ?? data.festivals[0];
  const [kind, setKind] = useState<"festival" | "custom">(o?.kind ?? "festival");
  const [festival, setFestival] = useState(o?.festival ?? first?.key ?? "");
  const [title, setTitle] = useState(o?.title ?? first?.name ?? "");
  const [greeting, setGreeting] = useState(o?.greeting ?? "");
  const [eventDate, setEventDate] = useState(o?.event_date ?? first?.date ?? todayIN());
  const [showFrom, setShowFrom] = useState(o?.show_from ?? addDays(first?.date ?? todayIN(), -SHOW_BEFORE_DAYS));
  const [lastDay, setLastDay] = useState(o?.last_day ?? first?.date ?? todayIN());
  const [audience, setAudience] = useState<"all" | "city" | "pick">(o?.audience ?? "all");
  const [city, setCity] = useState(o?.city ?? "");
  const [rids, setRids] = useState<string[]>(o?.rids ?? []);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const expired = o?.phase === "expired";

  const pickFestival = (key: string) => {
    const f = data.festivals.find((x) => x.key === key);
    setFestival(key);
    if (!f) return;
    setTitle(f.name);
    setEventDate(f.date);
    setShowFrom(addDays(f.date, -SHOW_BEFORE_DAYS));
    setLastDay(f.date);
  };
  const cities = useMemo(() => [...new Set(data.restaurants.map((r) => r.city.trim()).filter(Boolean))].sort(), [data.restaurants]);

  const save = async () => {
    setBusy(true);
    try {
      const r = await adminPosters<{ id: string }>("saveOccasion", { id: o?.id, kind, festival, title, greeting, eventDate, showFrom, lastDay, audience, city, rids });
      toast("Saved");
      onSaved(r.id);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const del = async () => {
    if (!o) return;
    setBusy(true);
    try {
      await adminPosters("deleteOccasion", { id: o.id });
      onDeleted();
    } catch (e) {
      toast((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Sheet open onClose={onClose} title={o ? o.title || "Occasion" : "New occasion"} wide footer={!expired && <Button className="w-full" onClick={save} disabled={busy}>{busy ? "Saving…" : o ? "Save" : "Save and add designs"}</Button>}>
      {expired ? (
        <div className="rounded-group bg-sunken p-4 text-[14px] text-muted">
          Expired on {day(clearsOn(o!.last_day))}. Images are cleared; {o!.deliveries.length} restaurants still see it in their past posters.
        </div>
      ) : (
        <div className="space-y-4">
          <Segmented value={kind} onChange={setKind} options={[{ value: "festival", label: "Festival" }, { value: "custom", label: "Custom" }]} />
          {kind === "festival" ? (
            <Field label="Festival">
              <select className={inputCls} value={festival} onChange={(e) => pickFestival(e.target.value)}>
                {data.festivals.map((f) => <option key={f.key} value={f.key}>{f.name} · {day(f.date)}</option>)}
              </select>
            </Field>
          ) : null}
          <Field label="Title"><input className={inputCls} maxLength={60} placeholder="e.g. Monsoon special" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label="Greeting line (optional)" hint="Shown above the details when the restaurant adds no offer">
            <input className={inputCls} maxLength={80} placeholder={data.festivals.find((f) => f.key === festival)?.greeting ?? "e.g. Happy Diwali"} value={greeting} onChange={(e) => setGreeting(e.target.value)} />
          </Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label={kind === "festival" ? "Festival day" : "Send date"}><input type="date" className={inputCls} value={eventDate} onChange={(e) => setEventDate(e.target.value)} /></Field>
            <Field label="Shows from"><input type="date" className={inputCls} value={showFrom} onChange={(e) => setShowFrom(e.target.value)} /></Field>
            <Field label="Last day"><input type="date" className={inputCls} value={lastDay} onChange={(e) => setLastDay(e.target.value)} /></Field>
          </div>
          {lastDay && <p className="-mt-2 text-[12.5px] text-muted">Images are deleted on {day(clearsOn(lastDay))}.</p>}

          <Field label="Goes to">
            <Segmented value={audience} onChange={setAudience} options={[{ value: "all", label: "Everyone" }, { value: "city", label: "One city" }, { value: "pick", label: "Pick" }]} />
          </Field>
          {audience === "city" && (
            <Field label="City">
              <input className={inputCls} list="poster-cities" placeholder="e.g. Pune" value={city} onChange={(e) => setCity(e.target.value)} />
              <datalist id="poster-cities">{cities.map((c) => <option key={c} value={c} />)}</datalist>
            </Field>
          )}
          {audience === "pick" && (
            <div className="max-h-64 overflow-y-auto rounded-group bg-surface">
              {data.restaurants.map((r) => {
                const on = rids.includes(r.id);
                return (
                  <button key={r.id} onClick={() => setRids(on ? rids.filter((x) => x !== r.id) : [...rids, r.id])} className="flex w-full items-center gap-3 border-b border-line/70 px-4 py-2.5 text-left last:border-0">
                    <span className={clsx("flex h-5 w-5 shrink-0 items-center justify-center rounded-md border", on ? "border-jade bg-jade text-white" : "border-line")}>{on && <Check size={13} strokeWidth={3} />}</span>
                    <span className="min-w-0 flex-1 truncate text-[14.5px]">{r.name}</span>
                    <span className="text-[12.5px] text-muted">{r.city}</span>
                  </button>
                );
              })}
            </div>
          )}
          <p className="text-[12.5px] text-muted">Only restaurants that get posters (Growth and up, or switched on) see it.</p>
        </div>
      )}

      {o && !expired && <Designs o={o} onChanged={() => onSaved()} />}
      {o && o.designs.length > 0 && !expired && <WhoGetsWhat o={o} data={data} />}

      {o && (
        <div className="mt-6">
          {confirmDel ? (
            <div className="rounded-group bg-rose-soft p-4">
              <p className="text-[14px] text-rose">Delete “{o.title}”? Its images go now{o.deliveries.length ? `, and ${o.deliveries.length} restaurants lose it from their history` : ""}.</p>
              <div className="mt-3 flex gap-2">
                <Button variant="tinted" onClick={() => setConfirmDel(false)}>Keep</Button>
                <Button className="!bg-rose" onClick={del} disabled={busy}><Trash2 size={16} /> Delete</Button>
              </div>
            </div>
          ) : (
            <button onClick={() => setConfirmDel(true)} className="flex items-center gap-1.5 text-[14px] font-medium text-rose"><Trash2 size={15} /> Delete occasion</button>
          )}
        </div>
      )}
    </Sheet>
  );
}

function Designs({ o, onChanged }: { o: AdminOccasion; onChanged: () => void }) {
  const toast = useToast();
  const [job, setJob] = useState<{ done: number; total: number } | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const room = 12 - o.designs.length;

  /** Each picked image becomes one design; it is uploaded and saved right away, one after another. */
  const addMany = async (list: FileList | null) => {
    const files = Array.from(list ?? []).slice(0, Math.max(0, room));
    if (!files.length) return;
    if ((list?.length ?? 0) > files.length) toast(`Up to 12 designs: ${files.length} added`);
    setFailed([]);
    setJob({ done: 0, total: files.length });
    const bad: string[] = [];
    for (let i = 0; i < files.length; i++) {
      try {
        const { blob } = await designForUpload(files[i]);
        const [path] = await adminUploadPosterImages(o.id, [blob]);
        await adminPosters("addDesign", { occasionId: o.id, path });
      } catch (e) {
        bad.push(`${files[i].name}: ${(e as Error).message}`);
      }
      setJob({ done: i + 1, total: files.length });
      onChanged(); // show each one as soon as it is saved
    }
    setJob(null);
    setFailed(bad);
    toast(bad.length ? `${files.length - bad.length} added · ${bad.length} failed` : files.length === 1 ? "Design added" : `${files.length} designs added`);
  };
  /** The 9:16 size of a design (for WhatsApp status). */
  const addStatus = async (designId: string, file: File | null) => {
    if (!file) return;
    setJob({ done: 0, total: 1 });
    try {
      const { blob } = await designForUpload(file);
      const [path] = await adminUploadPosterImages(o.id, [blob]);
      await adminPosters("addDesign", { occasionId: o.id, path, designId });
      toast("Status size added");
      onChanged();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setJob(null);
    }
  };
  const remove = async (id: string, what: "design" | "status") => {
    try {
      await adminPosters(what === "design" ? "removeDesign" : "removeStatus", { id });
      onChanged();
    } catch (e) {
      toast((e as Error).message);
    }
  };
  return (
    <div className="mt-6">
      <h3 className="text-[15px] font-semibold">Designs <span className="font-normal text-muted">· {o.designs.length}/12</span></h3>
      <p className="mt-0.5 text-[12.5px] text-muted">Keep the bottom 30% plain: offer ribbon, then name, logo, phone, address.</p>
      {o.designs.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {o.designs.map((d) => (
            <div key={d.id} className="overflow-hidden rounded-ctl bg-surface">
              <div className="relative bg-sunken">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {d.post && <img src={d.post} alt={`Design ${d.no}`} className="aspect-square w-full object-cover" />}
                <span className="absolute left-1.5 top-1.5 rounded-full bg-black/60 px-1.5 text-[11.5px] font-bold text-white">#{d.no}</span>
                <button onClick={() => remove(d.id, "design")} aria-label="Remove design" className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white"><Trash2 size={13} /></button>
              </div>
              {d.status ? (
                <button onClick={() => remove(d.id, "status")} className="flex h-8 w-full items-center justify-center gap-1 text-[12px] font-semibold text-jade-deep" title="Remove the status size">
                  <Check size={12} /> 9:16 <Trash2 size={11} className="text-muted" />
                </button>
              ) : (
                <label className={clsx("flex h-8 cursor-pointer items-center justify-center gap-1 text-[12px] font-semibold text-muted", job && "pointer-events-none opacity-50")}>
                  <Plus size={12} /> 9:16 status
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => { void addStatus(d.id, e.target.files?.[0] ?? null); e.target.value = ""; }} />
                </label>
              )}
            </div>
          ))}
        </div>
      )}
      {room > 0 && (
        <label className={clsx("mt-3 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-ctl bg-jade-soft text-[15px] font-semibold text-jade-deep", job && "pointer-events-none opacity-70")}>
          {job ? <RefreshCw size={16} className="animate-spin" /> : <ImagePlus size={17} />}
          {job ? `Uploading ${Math.min(job.done + 1, job.total)} of ${job.total}…` : "Add images (pick many)"}
          <input type="file" accept="image/*" multiple className="sr-only" disabled={!!job} onChange={(e) => { void addMany(e.target.files); e.target.value = ""; }} />
        </label>
      )}
      {failed.length > 0 && (
        <div className="mt-2 rounded-ctl bg-rose-soft px-3 py-2 text-[12.5px] text-rose">
          {failed.map((f) => <div key={f}>{f}</div>)}
        </div>
      )}
    </div>
  );
}

/** Which design each restaurant gets, with a preview of its poster. */
function WhoGetsWhat({ o, data }: { o: AdminOccasion; data: AdminPosters }) {
  const [rows, setRows] = useState<{ rid: string; designNo: number; saved: boolean }[] | null>(null);
  const [err, setErr] = useState("");
  const [preview, setPreview] = useState<{ rid: string; url: string } | null>(null);
  const load = () => {
    setErr("");
    adminPosters<{ saved: { rid: string; designNo: number }[]; preview: { rid: string; designNo: number }[] }>("assignments", { occasionId: o.id })
      .then((r) => setRows([...r.saved.map((x) => ({ ...x, saved: true })), ...r.preview.map((x) => ({ ...x, saved: false }))]))
      .catch((e: Error) => setErr(e.message));
  };
  const name = (rid: string) => data.restaurants.find((r) => r.id === rid);
  const show = async (rid: string, no: number) => {
    const r = name(rid);
    const d = o.designs.find((x) => x.no === no);
    if (!r || !d?.post) return;
    try {
      const cv = await drawPoster({ design: d.post, details: r.details, greeting: o.greeting, offer: o.deliveries.find((x) => x.rid === rid)?.offer ? { text: o.deliveries.find((x) => x.rid === rid)!.offer } : null });
      setPreview({ rid, url: cv.toDataURL("image/jpeg", 0.85) });
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <div className="mt-6">
      <div className="flex items-center justify-between">
        <h3 className="text-[15px] font-semibold">Who gets which design</h3>
        <button onClick={load} className="text-[13.5px] font-semibold text-jade">{rows ? "Refresh" : "Show"}</button>
      </div>
      {err && <p className="mt-2 text-[13px] text-rose">{err}</p>}
      {rows && (rows.length === 0 ? (
        <p className="mt-2 text-[13px] text-muted">No restaurant gets this one yet.</p>
      ) : (
        <div className="mt-2 overflow-hidden rounded-group bg-surface">
          {rows.map((x) => (
            <button key={x.rid} onClick={() => show(x.rid, x.designNo)} className="flex w-full items-center gap-3 border-b border-line/70 px-4 py-2.5 text-left last:border-0 hover:bg-sunken/50">
              <span className="min-w-0 flex-1 truncate text-[14.5px]">{name(x.rid)?.name ?? x.rid}</span>
              <span className="text-[12.5px] text-muted">{name(x.rid)?.city}</span>
              <Pill tone={x.saved ? "jade" : "sky"}>#{x.designNo}{x.saved ? "" : " · preview"}</Pill>
            </button>
          ))}
        </div>
      ))}
      {preview && (
        <Sheet open onClose={() => setPreview(null)} title={name(preview.rid)?.name ?? "Preview"}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview.url} alt="Poster preview" className="w-full rounded-group" />
        </Sheet>
      )}
    </div>
  );
}

/* ---------------- one restaurant ---------------- */
function RestaurantPosterSheet({ r, data, onClose, onSaved }: { r: AdminPosterRestaurant; data: AdminPosters; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [mode, setMode] = useState(r.mode);
  const [name, setName] = useState(r.details.name);
  const [phone, setPhone] = useState(r.details.phone);
  const [address, setAddress] = useState(r.details.address);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const sample = data.occasions.find((o) => o.phase !== "expired" && o.designs[0]?.post);

  useEffect(() => {
    if (!sample) return;
    let live = true;
    drawPoster({ design: sample.designs[0].post!, details: { name, phone, address, logo: r.details.logo }, greeting: sample.greeting })
      .then((cv) => live && setPreview(cv.toDataURL("image/jpeg", 0.8)))
      .catch(() => {});
    return () => { live = false; };
  }, [sample, name, phone, address, r.details.logo]);

  // an edit that equals the setup goes back to following the setup
  const val = (v: string, setup: string) => (v.trim() === setup.trim() ? null : v);
  const save = async () => {
    setBusy(true);
    try {
      await adminPosters("setAccess", { rid: r.id, mode, name: val(name, r.setup.name), phone: val(phone, r.setup.phone), address: val(address, r.setup.address) });
      toast("Saved");
      onSaved();
      onClose();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const logo = async (file: File | null) => {
    setBusy(true);
    try {
      if (file) await adminPosters("setLogo", { rid: r.id, png: await toB64(await fitLogo(file)) });
      else await adminPosters("resetLogo", { rid: r.id });
      toast(file ? "Logo changed for posters" : "Logo from setup");
      onSaved();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const reset = (label: string, edited: boolean, back: () => void) =>
    edited ? <button onClick={back} className="ml-auto flex items-center gap-1 text-[12.5px] font-semibold text-jade"><RotateCcw size={12} /> {label}</button> : null;

  return (
    <Sheet open onClose={onClose} title={r.name} footer={<Button className="w-full" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</Button>}>
      <div className="space-y-4">
        <Field label="Festival posters">
          <Segmented value={mode} onChange={setMode} options={[{ value: "auto", label: "By plan" }, { value: "on", label: "On" }, { value: "off", label: "Off" }]} />
        </Field>
        <p className="-mt-2 text-[12.5px] text-muted">
          {planName(r.plan)}
          {mode === "auto" ? (["growth", "pro", "chain"].includes(r.plan) ? " · gets posters" : " · no posters on this plan") : mode === "on" ? " · gets posters" : " · no posters"}
          {r.plan === "starter" && mode === "on" ? " · no offers on Starter" : ""}
          {!r.running ? " · plan not running" : ""}
        </p>

        <h3 className="pt-2 text-[15px] font-semibold">On the poster</h3>
        <p className="-mt-3 text-[12.5px] text-muted">Only the poster changes. Bills, QR menu and settings stay as they are.</p>
        <Field label="Name"><input className={inputCls} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div className="-mt-3 flex">{reset("Use setup", name !== r.setup.name, () => setName(r.setup.name))}</div>
        <Field label="Phone"><input className={inputCls} maxLength={30} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        <div className="-mt-3 flex">{reset("Use setup", phone !== r.setup.phone, () => setPhone(r.setup.phone))}</div>
        <Field label="Address"><input className={inputCls} maxLength={120} value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
        <div className="-mt-3 flex">{reset("Use setup", address !== r.setup.address, () => setAddress(r.setup.address))}</div>

        <Field label="Logo">
          <div className="flex items-center gap-3">
            <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {r.details.logo ? <img src={r.details.logo} alt="" className="h-[78%] w-[78%] object-contain" /> : <span className="text-[11px] text-faint">None</span>}
            </span>
            <label className={clsx("inline-flex h-10 cursor-pointer items-center rounded-ctl bg-surface px-3.5 text-[14px] font-semibold", busy && "pointer-events-none opacity-60")}>
              Change
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void logo(e.target.files?.[0] ?? null)} />
            </label>
            {r.edited.logo && <button onClick={() => void logo(null)} className="flex items-center gap-1 text-[13px] font-semibold text-jade"><RotateCcw size={13} /> Use setup logo</button>}
          </div>
        </Field>

        {preview && (
          <div>
            <h3 className="mb-2 text-[15px] font-semibold">Preview</h3>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Poster preview" className="w-full rounded-group" />
          </div>
        )}
      </div>
    </Sheet>
  );
}
