// "What's new": short notes on new features and changes, newest first, in English, Marathi and Hindi.
// Add an entry at the top only when the owner asks for it (a new id makes the dot show on the tab).
import type { Lang } from "./i18n";

type T = Record<Lang, string>;
export type WhatsNew = {
  id: string; // unique, newest first
  date: string; // YYYY-MM-DD
  tag: "new" | "better" | "fixed";
  title: T;
  points: Record<Lang, string[]>;
  href?: string; // the screen it is on
};

export const WHATS_NEW: WhatsNew[] = [
  {
    id: "2026-11-30-menu-select-delete",
    date: "2026-11-30",
    tag: "new",
    title: { en: "Delete many dishes at once", mr: "एकाच वेळी अनेक डिश डिलीट करा", hi: "एक साथ कई डिश डिलीट करें" },
    points: {
      en: ["Menu → Select: tick the dishes you want, or “Select all” (for the whole menu or one category).", "Tap Delete, check the list, and they are gone in one go. Old bills keep their names."],
      mr: ["मेनू → निवडा: हव्या त्या डिशवर टिक करा, किंवा “सगळे निवडा” (पूर्ण मेनू किंवा एक कॅटेगरी).", "डिलीट दाबा, यादी तपासा, आणि सगळ्या एकदम जातात. जुन्या बिलांमध्ये नावं तशीच राहतात."],
      hi: ["मेन्यू → चुनें: जो डिश चाहिए उन पर टिक करें, या “सभी चुनें” (पूरा मेन्यू या एक कैटेगरी)।", "डिलीट दबाएँ, सूची जाँचें, और सब एक साथ हट जाती हैं। पुराने बिल में नाम वैसे ही रहते हैं।"],
    },
    href: "/app/menu",
  },
  {
    id: "2026-11-30-dish-description",
    date: "2026-11-30",
    tag: "new",
    title: { en: "A description for every dish", mr: "प्रत्येक डिशसाठी वर्णन", hi: "हर डिश के लिए विवरण" },
    points: {
      en: ["Open a dish and write a description: for a thali, what comes in it (2 chapati, rice, dal, sabzi…).", "Guests see it under the dish name on the QR menu, in full when they open the dish."],
      mr: ["डिश उघडा आणि वर्णन लिहा: थाळी असेल तर त्यात काय काय येतं (2 चपाती, भात, वरण, भाजी…).", "ग्राहकांना QR मेनूवर डिशच्या नावाखाली दिसतं, डिश उघडल्यावर पूर्ण."],
      hi: ["डिश खोलें और विवरण लिखें: थाली हो तो उसमें क्या-क्या आता है (2 चपाती, चावल, दाल, सब्ज़ी…)।", "ग्राहकों को QR मेन्यू पर डिश के नाम के नीचे दिखता है, डिश खोलने पर पूरा।"],
    },
    href: "/app/menu",
  },
  {
    id: "2026-11-30-recipe-grams",
    date: "2026-11-30",
    tag: "better",
    title: { en: "Recipes in grams and ml", mr: "रेसिपी ग्रॅम आणि ml मध्ये", hi: "रेसिपी ग्राम और ml में" },
    points: {
      en: ["Stock in kg, recipe in grams: in a dish’s recipe, pick g or kg (ml or L, pcs or dozen) next to the amount.", "Type 150 g for paneer kept in kg; stock still goes down by 0.15 kg per plate."],
      mr: ["स्टॉक kg मध्ये, रेसिपी ग्रॅममध्ये: डिशच्या रेसिपीत रकमेच्या बाजूला g किंवा kg (ml किंवा L, pcs किंवा dozen) निवडा.", "kg मध्ये ठेवलेल्या पनीरसाठी 150 g लिहा; प्रत्येक प्लेटला स्टॉक 0.15 kg ने कमी होतो."],
      hi: ["स्टॉक kg में, रेसिपी ग्राम में: डिश की रेसिपी में मात्रा के पास g या kg (ml या L, pcs या dozen) चुनें।", "kg में रखे पनीर के लिए 150 g लिखें; हर प्लेट पर स्टॉक 0.15 kg घटता है।"],
    },
    href: "/app/menu",
  },
];

export const LATEST_WHATS_NEW = WHATS_NEW[0]?.id ?? "";
const SEEN_KEY = "restropi.whatsnew.seen";
export function whatsNewSeen(): string {
  try {
    return localStorage.getItem(SEEN_KEY) ?? "";
  } catch {
    return "";
  }
}
export function markWhatsNewSeen() {
  try {
    localStorage.setItem(SEEN_KEY, LATEST_WHATS_NEW);
  } catch {}
}
