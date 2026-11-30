"use client";

import { L } from "@/lib/i18n";
// Festival posters on the owner's phone: a number on "Festival posters" for posters not saved yet,
// and a note in the bell when a new poster is ready or is about to be removed. Checks when the app
// opens and every 6 hours; quiet when the server can't be reached.
import { useEffect } from "react";
import { createStore } from "@/lib/store";
import { cloudConfigured, myPosters } from "@/lib/cloud";
import { REMIND_BEFORE_CLEAR_DAYS, addDays, todayIN } from "@/lib/posters";
import { pushNotice } from "./notifications";

const countStore = createStore(0);
export const setPosterCount = (n: number) => countStore.set(n);
export const usePosterCount = () => countStore.use();

const SEEN = "restropi.posters.seen";
const EVERY = 6 * 3600_000;

function read<T>(k: string, fallback: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(k: string, v: unknown) {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
}

/** Mounted once in the app for the owner. */
export function PosterNotices({ on }: { on: boolean }) {
  useEffect(() => {
    if (!on || !cloudConfigured) return;
    let live = true;
    const check = () => {
      myPosters()
        .then((d) => {
          if (!live) return;
          setPosterCount(d.current.filter((p) => !p.downloadedAt).length);
          const seen = read<string[]>(SEEN, []);
          const add: string[] = [];
          const today = todayIN();
          for (const p of d.current) {
            if (!seen.includes(`new:${p.occasionId}`)) {
              add.push(`new:${p.occasionId}`);
              pushNotice({ kind: "poster", title: L("{0} poster is ready", L(p.title)), body: L("Share it with your guests on WhatsApp."), href: "/app/posters" });
            }
            const lastDay = addDays(p.clearsOn, -1);
            if (!p.downloadedAt && today >= addDays(p.clearsOn, -REMIND_BEFORE_CLEAR_DAYS) && !seen.includes(`end:${p.occasionId}`)) {
              add.push(`end:${p.occasionId}`);
              const d2 = new Date(`${lastDay}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
              pushNotice({ kind: "poster", title: L("{0} poster is available till {1}", L(p.title), d2), body: L("Download it if you want to keep it."), href: "/app/posters" });
            }
          }
          if (add.length) write(SEEN, [...seen, ...add].slice(-80));
        })
        .catch(() => {});
    };
    const first = window.setTimeout(check, 4000); // after the app has settled
    const id = window.setInterval(check, EVERY);
    return () => { live = false; window.clearTimeout(first); window.clearInterval(id); };
  }, [on]);
  return null;
}
