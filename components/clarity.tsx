"use client";

// Microsoft Clarity (heatmaps and session recordings) on the public website only.
// Never inside the restaurant app, sign-in, admin, print or the guest QR menu, so no
// restaurant or guest data is ever recorded. Switched on by NEXT_PUBLIC_CLARITY_ID.
// Cookies follow the visitor's choice in the cookie banner (Clarity runs cookie-free until then).
import { useEffect } from "react";
import { usePathname } from "next/navigation";

const CLARITY_ID = process.env.NEXT_PUBLIC_CLARITY_ID;
const isAppPath = (p: string) => /^\/(app|order|admin|print|login)(\/|$)/.test(p);

type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[] };
declare global {
  interface Window {
    clarity?: ClarityFn;
  }
}

/** Tell Clarity what the visitor chose in the cookie banner. */
export function clarityConsent(analytics: boolean) {
  window.clarity?.("consentv2", { ad_Storage: "denied", analytics_Storage: analytics ? "granted" : "denied" });
}

export function Clarity() {
  const path = usePathname() ?? "/";
  const off = !CLARITY_ID || isAppPath(path);
  useEffect(() => {
    if (off || window.clarity) return;
    const c: ClarityFn = function (...args: unknown[]) {
      (c.q = c.q || []).push(args);
    };
    window.clarity = c;
    const s = document.createElement("script");
    s.async = true;
    s.src = `https://www.clarity.ms/tag/${CLARITY_ID}`;
    document.head.appendChild(s);
    try {
      const saved = JSON.parse(localStorage.getItem("restropi.consent") || "null");
      clarityConsent(!!saved?.analytics);
    } catch {
      clarityConsent(false);
    }
  }, [off]);
  return null;
}
