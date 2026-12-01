// Voice ordering: turn what was said (English, Marathi or Hindi, in Latin letters or Devanagari)
// into dishes from this restaurant's own menu, with how many of each.
//
//   "two butter chicken, four naan"         → 2× Butter Chicken, 4× Butter Naan…
//   "दोन पनीर टिक्का आणि चार बटर नान"         → 2× Paneer Tikka, 4× Butter Naan
//   "paneer tikka don, misal pav ek plate"   → the number may come after the dish too
//
// Words are compared by sound, not spelling: "panir" = "paneer", "batar" = "butter".
import { sizesOf } from "./sizes";
import type { MenuItem, Size } from "./types";

export type VoiceLine = { item: MenuItem; qty: number; size?: Size };

/* ---------------- Devanagari → Latin (by sound) ---------------- */
const VOWELS: Record<string, string> = { "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo", "ऋ": "ri", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऑ": "o", "ॲ": "a" };
const SIGNS: Record<string, string> = { "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "a" };
const CONS: Record<string, string> = {
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n", "च": "ch", "छ": "chh", "ज": "j", "झ": "z", "ञ": "n",
  "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "f", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l", "ळ": "l", "व": "v",
  "श": "sh", "ष": "sh", "स": "s", "ह": "h", "क़": "k", "ख़": "kh", "ग़": "g", "ज़": "z", "ड़": "d", "ढ़": "dh", "फ़": "f",
};
const VIRAMA = "्";
const NASAL = new Set(["ं", "ँ"]);
const DIGITS = "०१२३४५६७८९";

/** "पनीर टिक्का" → "panir tikka", "बटर नान" → "batar naan", "२" → "2". */
export function toLatin(text: string) {
  let out = "";
  const chars = [...text.normalize("NFC")];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const next = chars[i + 1];
    const d = DIGITS.indexOf(c);
    if (d >= 0) out += String(d);
    else if (VOWELS[c]) out += VOWELS[c];
    else if (SIGNS[c]) out += SIGNS[c];
    else if (NASAL.has(c)) out += "n";
    else if (c === "ः") out += "h";
    else if (c === "़" || c === VIRAMA) continue;
    else if (CONS[c]) {
      out += CONS[c];
      // the built-in "a" after a consonant: only before another consonant or a nasal mark,
      // never before a vowel sign, a half-letter or at the end of a word ("पनीर" → "paneer", "बटर" → "batar")
      const n = next === "़" ? chars[i + 2] : next;
      if (n && (CONS[n] || NASAL.has(n))) out += "a";
    } else out += c;
  }
  return out;
}

/* ---------------- numbers and filler words ---------------- */
const NUM_WORDS: Record<number, string[]> = {
  1: ["a", "an", "one", "ek", "eka", "एक", "एका"],
  2: ["two", "to", "too", "do", "don", "doan", "दोन", "दो"],
  3: ["three", "tree", "teen", "tin", "तीन"],
  4: ["four", "for", "char", "chaar", "चार"],
  5: ["five", "paach", "pach", "panch", "paanch", "पाच", "पाँच", "पांच"],
  6: ["six", "saha", "che", "chhe", "chah", "सहा", "छह", "छः", "छे"],
  7: ["seven", "saat", "sat", "सात"],
  8: ["eight", "aath", "aat", "ath", "आठ"],
  9: ["nine", "nau", "nav", "नऊ", "नौ"],
  10: ["ten", "das", "daha", "दहा", "दस"],
  11: ["eleven", "akra", "gyarah", "अकरा", "ग्यारह"],
  12: ["twelve", "dozen", "bara", "barah", "बारा", "बारह"],
  15: ["fifteen", "pandhra", "pandrah", "पंधरा", "पंद्रह"],
  20: ["twenty", "vees", "bees", "वीस", "बीस"],
};
const FILLER = new Set(
  ["and", "plus", "plate", "plates", "piece", "pieces", "pcs", "nos", "glass", "cup", "cups", "bowl", "please", "give", "get", "add", "with", "also",
   "ani", "aani", "aur", "va", "plet", "pis", "nag", "de", "dya", "dyaa", "dena", "do", "ghya", "ghe", "pahije", "chahiye", "chaiye", "ekun",
   "आणि", "व", "और", "प्लेट", "पीस", "नग", "द्या", "दे", "दो", "घ्या", "पाहिजे", "चाहिए", "ग्लास", "कप"].map((w) => norm(w)),
);
// "do" means 2 in Hindi, so it is a number first and a filler only when no dish follows it
FILLER.delete("do");

function norm(s: string) {
  return toLatin(s.toLowerCase())
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
const NUM = new Map<string, number>();
for (const [n, ws] of Object.entries(NUM_WORDS)) for (const w of ws) NUM.set(norm(w), Number(n));
const numberOf = (w: string | undefined) => (w === undefined ? undefined : /^\d{1,2}$/.test(w) ? Number(w) : NUM.get(w));

/* ---------------- sound-alike words ---------------- */
/** How a word sounds: "paneer" and "panir" both become "panir". */
function key(w: string) {
  return w
    .replace(/ee/g, "i").replace(/oo/g, "u").replace(/aa/g, "a")
    .replace(/ph/g, "f").replace(/w/g, "v").replace(/z/g, "j").replace(/q/g, "k").replace(/x/g, "ks")
    .replace(/ck/g, "k").replace(/sh/g, "s").replace(/ch/g, "C").replace(/c(?=[eiy])/g, "s").replace(/c/g, "k").replace(/C/g, "c")
    .replace(/([bdgjkptv])h/g, "$1")
    .replace(/y$/g, "i").replace(/g$/, "j") // "veg" is said and written "व्हेज"
    .replace(/(.)\1+/g, "$1");
}
/** Consonants only: "butter" and "batar" are both "btr". */
const skeleton = (k: string) => k.replace(/[aeiouyh]/g, "");

function lev(a: string, b: string) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

/** How alike two words sound, 0–1. */
export function similar(a: string, b: string) {
  if (a === b) return 1;
  if (a.length <= 2 || b.length <= 2) return 0; // short words must match exactly
  const ka = key(a), kb = key(b);
  if (ka === kb) return 0.95;
  let s = 1 - lev(ka, kb) / Math.max(ka.length, kb.length);
  const sa = skeleton(ka), sb = skeleton(kb);
  if (sa.length >= 2 && sa === sb) s = Math.max(s, 0.8);
  if (a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a))) s = Math.max(s, 0.85); // naan / nan, chaas / chas
  return s;
}
const OK = 0.72;

/* ---------------- the parser ---------------- */
/** Find menu dishes in what was said, with how many of each (said before or after the dish). */
export function parseOrder(text: string, menu: MenuItem[]): VoiceLine[] {
  const words = norm(text).split(" ").filter(Boolean);
  const dishes = menu
    .filter((m) => m.available !== false)
    .map((m) => ({ m, w: norm(m.name).split(" ").filter(Boolean) }))
    .filter((x) => x.w.length);

  // 1. the dishes: at each word, the best-sounding menu name that starts there (longer names win ties)
  type Hit = { at: number; len: number; item: MenuItem; score: number };
  const hits: Hit[] = [];
  for (let i = 0; i < words.length; ) {
    let best: Hit | null = null;
    for (const { m, w } of dishes) {
      if (i + w.length > words.length) continue;
      let sum = 0;
      let ok = true;
      for (let k = 0; k < w.length && ok; k++) {
        const s = similar(words[i + k], w[k]);
        if (s < OK) ok = false;
        sum += s;
      }
      if (!ok) continue;
      const score = sum / w.length + w.length * 0.05; // "butter naan" beats "naan"
      if (!best || score > best.score) best = { at: i, len: w.length, item: m, score };
    }
    // a word that is only a number or filler is never a dish ("do" ≠ "dosa")
    if (best && numberOf(words[i]) !== undefined && best.len === 1 && best.score < 1.04) best = null;
    if (best) {
      hits.push(best);
      i += best.len;
    } else i += 1;
  }

  // 2. the numbers: one just before a dish is that dish's; else one just after the dish before it
  const qty = new Map<Hit, number>();
  const startAt = new Map(hits.map((h) => [h.at, h]));
  const endAt = new Map(hits.map((h) => [h.at + h.len - 1, h]));
  const isFiller = (w: string) => FILLER.has(w);
  const CONJ = new Set(["and", "ani", "aani", "aur", "va", "plus"]);
  // how this person orders: "two naan" (number first) or "naan two" (dish first)
  const firstNum = words.findIndex((w) => numberOf(w) !== undefined);
  const dishFirst = hits.length > 0 && (firstNum < 0 || hits[0].at < firstNum);
  for (let j = 0; j < words.length; j++) {
    const n = numberOf(words[j]);
    if (n === undefined || startAt.has(j) || [...hits].some((h) => j > h.at && j < h.at + h.len)) continue;
    // the next dish, skipping "plate", "glass"… ("and" in between: the number belongs to the dish before)
    let k = j + 1;
    let joined = false;
    while (k < words.length && isFiller(words[k])) joined = joined || CONJ.has(words[k++]);
    const after = startAt.get(k);
    // the dish before, skipping fillers
    let b = j - 1;
    while (b >= 0 && isFiller(words[b])) b--;
    const before = endAt.get(b);
    const pick = after && !qty.has(after) && !(before && !qty.has(before) && (joined || dishFirst)) ? after : before && !qty.has(before) ? before : undefined;
    if (pick) qty.set(pick, n);
  }

  // 3. sizes said next to a dish that has them ("large pizza", "half biryani")
  const sizeNear = (m: MenuItem, at: number, len: number) => {
    const sizes = sizesOf(m);
    if (!sizes.length) return undefined;
    const near = [words[at - 1], words[at - 2], words[at + len], words[at + len + 1]].filter(Boolean);
    const is = (word: string, name: string) => {
      const n = norm(name);
      if (word === n || similar(word, n) >= 0.85) return true;
      return n.length === 1 && ["small", "medium", "large", "regular"].includes(word) && word[0] === n;
    };
    return sizes.find((z) => near.some((w) => is(w, z.name))) ?? sizes[0];
  };

  const merged = new Map<string, VoiceLine>();
  for (const h of hits) {
    const size = sizeNear(h.item, h.at, h.len);
    const n = Math.min(Math.max(qty.get(h) ?? 1, 1), 50);
    const k = `${h.item.id}|${size?.id ?? ""}`;
    const cur = merged.get(k);
    if (cur) cur.qty += n;
    else merged.set(k, { item: h.item, qty: n, size });
  }
  return [...merged.values()];
}

/** Words that matched nothing (not a dish, number or filler): shown so staff can see what was missed. */
export function unmatchedWords(text: string, menu: MenuItem[]) {
  const words = norm(text).split(" ").filter(Boolean);
  const names = new Set(menu.flatMap((m) => norm(m.name).split(" ")));
  const sizes = new Set(menu.flatMap((m) => sizesOf(m).map((z) => norm(z.name))));
  return words.filter((w) => numberOf(w) === undefined && !FILLER.has(w) && !sizes.has(w) && ![...names].some((n) => similar(w, n) >= OK));
}
