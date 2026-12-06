// Supabase project the app talks to. Both values are public (safe in the browser);
// security comes from the row level security rules on the database.
// .env.local can override them (e.g. for a second test project).
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://gguwfynlyihsigpcztdp.supabase.co";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_zHDeSY2ktTUPKIrOIafTOg_-xfJg0q9";

// Public contact details on the website. Vercel's NEXT_PUBLIC_CONTACT_WHATSAPP wins (change it there,
// then redeploy); otherwise this default. Digits only; a 10-digit Indian number gets 91 in front.
export const DEFAULT_CONTACT_WHATSAPP = "919359747547";
/** The WhatsApp number on the website and in Help. */
export const CONTACT_WHATSAPP = ((d) => (d.length === 10 ? `91${d}` : d))((process.env.NEXT_PUBLIC_CONTACT_WHATSAPP || DEFAULT_CONTACT_WHATSAPP).replace(/\D/g, ""));
export const DEFAULT_CONTACT_EMAIL = "support@restropi.com";
