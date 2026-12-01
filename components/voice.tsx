"use client";

import { L } from "@/lib/i18n";
// Voice ordering: the browser listens (Chrome / Edge / Android; Safari partly),
// and what was said is matched to this restaurant's own menu.
// Say it like: "two butter chicken, four butter naan, one dal makhani".
import { sizedName } from "@/lib/sizes";
import clsx from "clsx";
import { Mic, MicOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, Sheet, DietMark } from "./ui";
import { useMenu } from "@/lib/live";
import type { MenuItem, Size } from "@/lib/types";
import { inr } from "@/lib/format";
import { currentLang } from "@/lib/i18n";
import { parseOrder, unmatchedWords } from "@/lib/voice-parse";

export { parseOrder };

/** The language the phone listens in. Marathi and Hindi are heard in Devanagari and matched to the menu by sound. */
const HEAR = [
  { v: "mr-IN", label: "मराठी" },
  { v: "hi-IN", label: "हिंदी" },
  { v: "en-IN", label: "English" },
] as const;
type Hear = (typeof HEAR)[number]["v"];
const HEAR_KEY = "restropi.voiceLang";
const firstHear = (): Hear => {
  try {
    const v = localStorage.getItem(HEAR_KEY) as Hear | null;
    if (v && HEAR.some((h) => h.v === v)) return v;
  } catch {}
  return currentLang() === "mr" ? "mr-IN" : currentLang() === "hi" ? "hi-IN" : "en-IN";
};

type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
const getRec = (): (new () => Rec) | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export function VoiceOrder({
  open,
  onClose,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (lines: { item: MenuItem; qty: number; note?: string; size?: Size }[]) => void;
}) {
  const menu = useMenu();
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const [hear, setHear] = useState<Hear>("en-IN");
  const rec = useRef<Rec | null>(null);
  // what was heard in earlier listens: Chrome stops after a pause, so we listen again and keep adding
  const kept = useRef("");
  const want = useRef(false);
  const heard = useRef(""); // everything heard so far, this listen included
  const supported = !!getRec();

  /** Of the phone's guesses for one phrase, the one that names the most dishes. */
  const bestOf = (alts: ArrayLike<{ transcript: string }>) => {
    let best = alts[0]?.transcript ?? "";
    let score = parseOrder(best, menu).length;
    for (let k = 1; k < alts.length; k++) {
      const n = parseOrder(alts[k].transcript, menu).length;
      if (n > score) (best = alts[k].transcript), (score = n);
    }
    return best;
  };

  const listen = (lang: Hear) => {
    const R = getRec();
    if (!R) return;
    const r = new R();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 4;
    r.onresult = (e) => {
      let t = "";
      for (let i = 0; i < e.results.length; i++) t += (e.results[i].isFinal ? bestOf(e.results[i]) : e.results[i][0].transcript) + " ";
      const all = `${kept.current} ${t}`.replace(/\s+/g, " ").trim();
      setText(all);
      heard.current = all;
    };
    r.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return; // a pause: we listen again
      want.current = false;
      setError(e.error === "not-allowed" ? L("Allow the microphone for this site, then try again.") : e.error === "language-not-supported" ? L("This phone can't listen in this language. Pick English.") : L("Couldn't listen. Try again."));
    };
    r.onend = () => {
      if (heard.current) kept.current = heard.current;
      if (want.current) {
        try {
          listen(lang);
          return;
        } catch {}
      }
      setListening(false);
    };
    rec.current = r;
    r.start();
    setListening(true);
  };
  const start = (lang: Hear = hear, fresh = true) => {
    if (!getRec()) return;
    setError("");
    if (fresh) {
      kept.current = "";
      heard.current = "";
      setText("");
    }
    want.current = true;
    listen(lang);
  };
  const stop = () => {
    want.current = false;
    rec.current?.stop();
  };
  const switchHear = (v: Hear) => {
    setHear(v);
    try {
      localStorage.setItem(HEAR_KEY, v);
    } catch {}
    if (listening) {
      want.current = false;
      rec.current?.stop();
      window.setTimeout(() => start(v, false), 250);
    }
  };

  useEffect(() => {
    if (open && supported) {
      const h = firstHear();
      setHear(h);
      start(h);
    }
    if (!open) {
      want.current = false;
      rec.current?.stop();
      kept.current = "";
      setText("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const lines = parseOrder(text, menu);
  const missed = text ? unmatchedWords(text, menu) : [];

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={L("Speak the order")}
      footer={
        supported ? (
          <Button size="lg" className="w-full" disabled={!lines.length} onClick={() => { stop(); onAdd(lines); onClose(); }}>
            {lines.length ? L("Add {0} items to order", lines.reduce((s, l) => s + l.qty, 0)) : listening ? L("Listening…") : L("Nothing matched yet")}
          </Button>
        ) : undefined
      }
    >
      {!supported ? (
        <p className="rounded-group bg-surface p-4 text-[14.5px] text-muted">{L("This browser can't listen. Use Chrome on Android or a computer.")}</p>
      ) : (
        <>
          <div className="flex justify-center">
            <div role="group" aria-label={L("Language you speak in")} className="inline-flex rounded-full bg-sunken p-1">
              {HEAR.map((h) => (
                <button key={h.v} type="button" onClick={() => switchHear(h.v)} aria-pressed={hear === h.v} className={clsx("h-8 rounded-full px-3.5 text-[13px] font-semibold transition", hear === h.v ? "bg-surface text-ink shadow-float" : "text-muted")}>
                  {h.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col items-center py-4">
            <button onClick={() => (listening ? stop() : start(hear, false))} className="relative flex h-20 w-20 items-center justify-center" aria-label={listening ? L("Stop") : L("Listen")}>
              {listening && <span className="absolute inset-0 animate-pulse-ring rounded-full bg-jade/40" />}
              <span className={clsx("relative flex h-20 w-20 items-center justify-center rounded-full", listening ? "bg-jade text-white" : "bg-jade-soft text-jade")}>
                {listening ? <Mic size={30} /> : <MicOff size={28} />}
              </span>
            </button>
            <p className="mt-2 text-[13px] text-muted">{listening ? L("Listening… tap to stop") : L("Tap to speak again")}</p>
            {/* what was heard: fix a word by typing, the dishes below update */}
            <textarea
              value={text}
              onChange={(e) => { setText(e.target.value); kept.current = e.target.value; heard.current = e.target.value; }}
              rows={2}
              aria-label={L("What was heard")}
              placeholder={hear === "en-IN" ? L("Say the dishes with how many, e.g. “two butter chicken, four naan”") : hear === "mr-IN" ? "उदा. “दोन पनीर टिक्का, चार बटर नान”" : "जैसे “दो पनीर टिक्का, चार बटर नान”"}
              className="mt-4 w-full resize-none rounded-ctl bg-transparent px-2 py-1 text-center text-[18px] font-medium leading-snug outline-none placeholder:text-faint focus:bg-surface focus:ring-1 focus:ring-line"
            />
            {missed.length > 0 && lines.length > 0 && (
              <p className="mt-1 text-center text-[12.5px] text-muted">{L("Not on the menu:")} {missed.slice(0, 6).join(", ")}</p>
            )}
            {error && <p className="text-[14px] font-medium text-rose">{error}</p>}
          </div>
          {lines.length > 0 && (
            <div className="animate-fade-in overflow-hidden rounded-group bg-surface">
              <div className="border-b border-line px-4 py-2.5 text-[13px] text-muted">{L("Understood as")}</div>
              {lines.map((l) => (
                <div key={l.item.id} className="flex items-center gap-3 border-b border-line/70 px-4 py-3 last:border-0">
                  <DietMark diet={l.item.diet} />
                  <span className="flex-1 text-[15px]"><b className="tnum">{l.qty}×</b> {sizedName(l.item.name, l.size?.name)}</span>
                  <span className="text-[14px] text-muted tnum">{inr(l.qty * (l.size?.price ?? l.item.price))}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </Sheet>
  );
}
