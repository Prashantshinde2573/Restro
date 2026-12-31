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
    id: "2027-01-01-charges",
    date: "2027-01-01",
    tag: "new",
    title: { en: "Extra charges on bills and hourly seating charge", mr: "बिलात extra charge आणि तासाप्रमाणे seating charge", hi: "बिल में extra charge और घंटे के हिसाब से seating charge" },
    points: {
      en: [
        "On the bill screen, tap \"+ Extra charge\" to add cake cutting, decoration or anything else. It shows on the printed bill, PDF and WhatsApp bill.",
        "Tables → Manage tables → edit a table → \"Hourly seating charge\": set ₹ per hour and free minutes, for one table or the whole area.",
        "The timer starts with the table's first order. Guests see the rate and their time on their phone and pay at the counter. The seating charge is added to the bill by itself, and you can change or remove it.",
      ],
      mr: [
        "बिल screen वर \"+ Extra charge\" दाबा आणि cake cutting, decoration किंवा इतर काहीही जोडा. ते print केलेल्या बिलावर, PDF आणि WhatsApp बिलावर दिसतं.",
        "Tables → Manage tables → table edit करा → \"Hourly seating charge\": ₹ प्रति तास आणि free मिनिटं टाका, एका table साठी किंवा पूर्ण area साठी.",
        "Table वर पहिली order आली की टायमर सुरू होतो. Guest ला phone वर दर आणि वेळ दिसते, आणि ते काउंटरवर पैसे देतात. Seating charge बिलात आपोआप येतो, तो बदलता किंवा काढता येतो.",
      ],
      hi: [
        "बिल screen पर \"+ Extra charge\" दबाएँ और cake cutting, decoration या कुछ भी जोड़ें. यह print बिल, PDF और WhatsApp बिल पर दिखता है.",
        "Tables → Manage tables → table edit करें → \"Hourly seating charge\": ₹ प्रति घंटा और free मिनट डालें, एक table या पूरे area के लिए.",
        "Table पर पहला order आते ही टाइमर शुरू होता है. Guest को phone पर दर और समय दिखता है और वे काउंटर पर पैसे देते हैं. Seating charge बिल में अपने आप आता है, इसे बदल या हटा सकते हैं.",
      ],
    },
    href: "/app/tables",
  },
  {
    id: "2026-12-14-tables",
    date: "2026-12-14",
    tag: "new",
    title: { en: "Table cards show the order, dish numbers, cleaning on/off", mr: "Table card वर order, dish नंबर, cleaning on/off", hi: "Table card पर order, dish नंबर, cleaning on/off" },
    points: {
      en: [
        "Table cards now show what the table ordered, one dish per line. When it doesn't all fit you see \"+3 more\". New QR orders get an Accept button right on the card.",
        "Every dish has a number on the guest menu and in New order. Type the number and press Enter to add the dish fast.",
        "Settings → \"Tables to clean\": turn it off if you don't want tables marked to clean after guests leave.",
      ],
      mr: [
        "Table card वर आता त्या टेबलने काय order केलं ते दिसतं, एका ओळीत एक पदार्थ. सगळं बसत नसेल तर \"+3 अजून\" दिसतं. नवीन QR order आली की card वरच Accept बटण येतं.",
        "Guest menu आणि New order मध्ये प्रत्येक पदार्थाला नंबर आहे. नंबर टाकून Enter दाबा, पदार्थ पटकन जोडला जातो.",
        "Settings → \"Tables to clean\": guests गेल्यावर टेबल clean साठी mark व्हायला नको असेल तर हे बंद करा.",
      ],
      hi: [
        "Table card पर अब उस टेबल ने क्या order किया वो दिखता है, एक लाइन में एक dish. सब न आए तो \"+3 और\" दिखता है. नया QR order आने पर card पर ही Accept बटन आता है.",
        "Guest menu और New order में हर dish का नंबर है. नंबर टाइप करके Enter दबाएँ, dish जल्दी जुड़ जाती है.",
        "Settings → \"Tables to clean\": guests जाने के बाद टेबल clean के लिए mark नहीं करनी हो तो इसे बंद करें.",
      ],
    },
    href: "/app/tables",
  },
  {
    id: "2026-12-08-photos",
    date: "2026-12-08",
    tag: "better",
    title: { en: "Big photos upload without trouble", mr: "मोठे फोटो सहज upload होतात", hi: "बड़ी फोटो आसानी से upload होती हैं" },
    points: {
      en: [
        "Dish and profile photos of 5–10 MB are made small on your phone before upload, so they go up fast and the menu opens quickly.",
        "If a photo can't be used, you now see a clear message and what to do (pick another photo or add a screenshot).",
      ],
      mr: [
        "5–10 MB चे dish आणि profile फोटो upload आधी phone मध्येच लहान होतात, त्यामुळे पटकन upload होतात आणि menu लवकर उघडतो.",
        "एखादा फोटो वापरता आला नाही तर आता स्पष्ट message दिसतो आणि काय करायचे ते (दुसरा फोटो किंवा screenshot).",
      ],
      hi: [
        "5–10 MB की dish और profile फोटो upload से पहले phone में ही छोटी हो जाती हैं, इसलिए जल्दी upload होती हैं और menu जल्दी खुलता है.",
        "कोई फोटो इस्तेमाल न हो सके तो अब साफ़ message दिखता है और क्या करना है (दूसरी फोटो या screenshot).",
      ],
    },
    href: "/app/menu",
  },
  {
    id: "2026-12-07-khata",
    date: "2026-12-07",
    tag: "new",
    title: { en: "Khata: regulars pay later", mr: "खाते: नेहमीचे ग्राहक नंतर पैसे देतात", hi: "खाता: नियमित ग्राहक बाद में पैसे देते हैं" },
    points: {
      en: [
        "At billing pick Khata and the guest (or add a new one). The bill goes on their khata.",
        "Khata screen: who owes what, every bill and payment. Tap Receive payment when they pay (cash, UPI or card).",
        "Send each guest today's khata on WhatsApp in one tap, or anytime from their page.",
        "Khata bills count as sales once. Cash paid in later goes in the drawer, not in sales again.",
      ],
      mr: [
        "Bill करताना Khata आणि ग्राहक निवडा (किंवा नवीन जोडा). Bill त्यांच्या खात्यावर लागतं.",
        "खाते screen: कोणाची किती बाकी, प्रत्येक bill आणि जमा. पैसे दिले की Receive payment दाबा (cash, UPI किंवा card).",
        "प्रत्येक ग्राहकाला आजचं खाते एका टॅपने WhatsApp वर पाठवा, किंवा कधीही त्यांच्या पानावरून.",
        "खात्याचं bill विक्रीत एकदाच मोजलं जातं. नंतर cash ने जमा झालेले पैसे गल्ल्यात येतात, विक्रीत पुन्हा नाही.",
      ],
      hi: [
        "बिल करते समय Khata और ग्राहक चुनें (या नया जोड़ें). बिल उनके खाते में जुड़ता है.",
        "खाता स्क्रीन: किसका कितना बाकी, हर बिल और जमा. पैसे मिलने पर Receive payment दबाएँ (cash, UPI या card).",
        "हर ग्राहक को आज का खाता एक टैप में WhatsApp पर भेजें, या कभी भी उनके पेज से.",
        "खाते का बिल बिक्री में एक बार गिना जाता है. बाद में कैश से जमा पैसे गल्ले में आते हैं, बिक्री में दोबारा नहीं.",
      ],
    },
    href: "/app/khata",
  },
  {
    id: "2026-12-07-reports-tables",
    date: "2026-12-07",
    tag: "better",
    title: { en: "Reports in clear tables", mr: "रिपोर्ट स्पष्ट टेबलमध्ये", hi: "रिपोर्ट साफ़ टेबल में" },
    points: {
      en: [
        "On top: sales, cash, online and khata. Below: tables with a total at the end.",
        "Money received now shows how many bills each way. The day's cash drawer is right there.",
        "The PDF and the email report have the same tables, in the same order.",
      ],
      mr: [
        "वर: विक्री, cash, online आणि खाते. खाली: शेवटी एकूण असलेली टेबल्स.",
        "पैसे मिळाले मध्ये प्रत्येक पद्धतीची किती bills ते दिसतं. दिवसाचा गल्ला तिथेच.",
        "PDF आणि ईमेल रिपोर्टमध्ये हीच टेबल्स, याच क्रमाने.",
      ],
      hi: [
        "ऊपर: बिक्री, cash, online और खाता. नीचे: आखिर में कुल वाली टेबल.",
        "पैसे मिले में हर तरीके के कितने बिल, यह दिखता है. दिन का गल्ला वहीं.",
        "PDF और ईमेल रिपोर्ट में यही टेबल, इसी क्रम में.",
      ],
    },
    href: "/app/reports",
  },
  {
    id: "2026-12-07-addons",
    date: "2026-12-07",
    tag: "new",
    title: { en: "Add-ons: just the feature you need", mr: "Add-ons: फक्त हवं ते feature", hi: "Add-ons: सिर्फ़ ज़रूरी feature" },
    points: {
      en: ["Need one feature of a higher plan? Open it and tap Only this. You pay for that feature only, and it renews with your plan."],
      mr: ["वरच्या plan मधलं एकच feature हवं? ते उघडा आणि Only this दाबा. फक्त त्या feature चे पैसे, आणि ते plan सोबत renew होतं."],
      hi: ["ऊपर के plan का एक feature चाहिए? उसे खोलें और Only this दबाएँ. सिर्फ़ उसी feature के पैसे, और वह plan के साथ renew होता है."],
    },
  },
  {
    id: "2026-12-06-opening-cash",
    date: "2026-12-06",
    tag: "new",
    title: { en: "Opening cash: know what should be in the drawer", mr: "सकाळचे सुट्टे: गल्ल्यात किती असायला हवेत", hi: "सुबह के खुले पैसे: गल्ले में कितना होना चाहिए" },
    points: {
      en: [
        "Cash & expenses → Daily: add the change you put in the drawer in the morning.",
        "Should be in drawer = morning change + cash from bills − expenses paid in cash. Profit doesn't change.",
      ],
      mr: [
        "गल्ला आणि खर्च → Daily: सकाळी गल्ल्यात ठेवलेले सुट्टे टाका.",
        "गल्ल्यात असायला हवेत = सकाळचे सुट्टे + bills ची cash − cash ने केलेला खर्च. नफा बदलत नाही.",
      ],
      hi: [
        "गल्ला और खर्च → Daily: सुबह गल्ले में रखे खुले पैसे डालें.",
        "गल्ले में होने चाहिए = सुबह के खुले पैसे + बिलों का कैश − कैश से किया खर्च. मुनाफ़ा नहीं बदलता.",
      ],
    },
    href: "/app/expenses",
  },
  {
    id: "2026-12-06-reports-email",
    date: "2026-12-06",
    tag: "new",
    title: { en: "Reports by email, PDF and WhatsApp", mr: "रिपोर्ट ईमेलवर, PDF आणि WhatsApp वर", hi: "रिपोर्ट ईमेल पर, PDF और WhatsApp पर" },
    points: {
      en: [
        "Settings → Reports by email: the day's report comes by itself at the time you pick (12 midnight or any other).",
        "It has sales, cash and online, the day's expenses and the cash left, as a PDF.",
        "On the 1st, last month's profit & loss with every expense comes too.",
        "Expenses and Reports have PDF and WhatsApp buttons to share any day or month.",
      ],
      mr: [
        "Settings → Reports by email: दिवसाचा रिपोर्ट तुम्ही निवडलेल्या वेळेला आपोआप येतो (रात्री 12 किंवा हवी ती वेळ).",
        "त्यात विक्री, कॅश आणि ऑनलाइन, दिवसाचा खर्च आणि उरलेली कॅश, PDF मध्ये.",
        "दर महिन्याच्या 1 तारखेला मागच्या महिन्याचा नफा-तोटा, प्रत्येक खर्चासह.",
        "Expenses आणि Reports मध्ये PDF आणि WhatsApp बटणं: कोणताही दिवस किंवा महिना शेअर करा.",
      ],
      hi: [
        "Settings → Reports by email: दिन की रिपोर्ट आपके चुने समय पर अपने-आप आती है (रात 12 या कोई भी समय).",
        "इसमें बिक्री, कैश और ऑनलाइन, दिन का खर्च और बची कैश, PDF में.",
        "हर महीने की 1 तारीख को पिछले महीने का मुनाफ़ा-नुकसान, हर खर्च के साथ.",
        "Expenses और Reports में PDF और WhatsApp बटन: कोई भी दिन या महीना शेयर करें.",
      ],
    },
    href: "/app/settings",
  },
  {
    id: "2026-12-06-expenses",
    date: "2026-12-06",
    tag: "new",
    title: { en: "Expenses and profit & loss", mr: "खर्च आणि नफा-तोटा", hi: "खर्च और मुनाफ़ा-नुकसान" },
    points: {
      en: [
        "New Expenses screen: add daily expenses (milk, gas, vegetables…) and monthly ones (rent, salary, bills).",
        "The day's account shows what came in, what went out and the cash left.",
        "Reports shows the month's profit or loss: sales without GST minus all expenses.",
      ],
      mr: [
        "नवीन Expenses स्क्रीन: रोजचा खर्च (दूध, गॅस, भाजी…) आणि महिन्याचा खर्च (भाडं, पगार, बिलं) टाका.",
        "दिवसाच्या हिशोबात किती आले, किती गेले आणि किती कॅश उरली ते दिसतं.",
        "Reports मध्ये महिन्याचा नफा किंवा तोटा: GST शिवाय विक्री वजा सगळा खर्च.",
      ],
      hi: [
        "नई Expenses स्क्रीन: रोज़ का खर्च (दूध, गैस, सब्ज़ी…) और महीने का खर्च (किराया, वेतन, बिल) डालें.",
        "दिन के हिसाब में कितना आया, कितना गया और कितनी कैश बची, दिखता है.",
        "Reports में महीने का मुनाफ़ा या नुकसान: GST के बिना बिक्री घटा सारा खर्च.",
      ],
    },
    href: "/app/expenses",
  },
  {
    id: "2026-12-06-sidebar-fold",
    date: "2026-12-06",
    tag: "better",
    title: { en: "Fold the side menu", mr: "साइड मेनू लहान करा", hi: "साइड मेनू छोटा करें" },
    points: {
      en: ["On a computer, tap the icon at the top of the side menu to show only icons and get more space."],
      mr: ["कॉम्प्युटरवर साइड मेनूच्या वरचा आयकॉन दाबा: फक्त आयकॉन दिसतील आणि जास्त जागा मिळेल."],
      hi: ["कंप्यूटर पर साइड मेनू के ऊपर का आइकॉन दबाएँ: सिर्फ़ आइकॉन दिखेंगे और ज़्यादा जगह मिलेगी."],
    },
  },
  {
    id: "2026-12-05-table-size",
    date: "2026-12-05",
    tag: "better",
    title: { en: "Table boxes: pick the size you like", mr: "टेबल बॉक्स: हवी ती साइज निवडा", hi: "टेबल बॉक्स: अपनी पसंद का साइज़ चुनें" },
    points: {
      en: [
        "Tables → tap the zoom icon next to QR codes and slide. Slide left to fit more tables on one screen.",
        "Each phone or tablet remembers its own size.",
        "With All, tables show by area (Indoor, Outdoor…), each with how many are free.",
      ],
      mr: [
        "Tables → QR codes शेजारचा झूम आयकॉन दाबा आणि सरकवा. डावीकडे सरकवलं की एका स्क्रीनवर जास्त टेबल्स दिसतील.",
        "प्रत्येक फोन किंवा टॅबलेट आपली साइज लक्षात ठेवतो.",
        "All निवडल्यावर टेबल्स भागानुसार दिसतात (Indoor, Outdoor…), प्रत्येक भागात किती रिकामे तेही.",
      ],
      hi: [
        "Tables → QR codes के पास ज़ूम आइकन दबाएँ और खिसकाएँ। बाईं ओर खिसकाने पर एक स्क्रीन पर ज़्यादा टेबल दिखेंगी।",
        "हर फ़ोन या टैबलेट अपना साइज़ याद रखता है।",
        "All चुनने पर टेबल हिस्से के हिसाब से दिखती हैं (Indoor, Outdoor…), हर हिस्से में कितनी खाली यह भी।",
      ],
    },
    href: "/app/tables",
  },
  {
    id: "2026-12-03-google-reviews",
    date: "2026-12-03",
    tag: "new",
    title: { en: "Happy guests can review you on Google", mr: "खूश ग्राहक Google वर review देऊ शकतात", hi: "खुश ग्राहक Google पर review दे सकते हैं" },
    points: {
      en: [
        "Settings → Restaurant: paste your Google review link (Google Business Profile → Ask for reviews).",
        "A guest who gives 4 or 5 stars after paying sees “Post a review on Google”. What they wrote is copied, so they paste and post from their own Google account.",
        "1 to 3 stars still come only to you, privately.",
      ],
      mr: [
        "Settings → Restaurant: तुमची Google review लिंक पेस्ट करा (Google Business Profile → Ask for reviews).",
        "पैसे भरल्यावर 4 किंवा 5 स्टार देणाऱ्या ग्राहकाला “Google वर review द्या” दिसतं. त्याने लिहिलेलं कॉपी होतं, तो स्वतःच्या Google account मधून पेस्ट करून पोस्ट करतो.",
        "1 ते 3 स्टार आधीसारखेच फक्त तुम्हाला, खाजगी येतात.",
      ],
      hi: [
        "Settings → Restaurant: अपना Google review लिंक पेस्ट करें (Google Business Profile → Ask for reviews).",
        "पेमेंट के बाद 4 या 5 स्टार देने वाले ग्राहक को “Google पर review दें” दिखता है। उसका लिखा कॉपी हो जाता है, वह अपने Google account से पेस्ट करके पोस्ट करता है।",
        "1 से 3 स्टार पहले की तरह सिर्फ आपको, निजी रूप से आते हैं।",
      ],
    },
    href: "/app/settings",
  },
  {
    id: "2026-12-01-printers",
    date: "2026-12-01",
    tag: "new",
    title: { en: "Print bills and KOTs on your own printer", mr: "तुमच्या प्रिंटरवर बिल आणि KOT प्रिंट करा", hi: "अपने प्रिंटर पर बिल और KOT प्रिंट करें" },
    points: {
      en: [
        "Printers: add any Bluetooth or USB receipt printer, small (58 mm) or big (80 mm). Bills print straight to it, with the pay QR, no print window.",
        "Turn on Auto print KOT on the kitchen phone: new orders, add-ons and cancelled dishes print by themselves. Kitchen, Tandoor and Bar can each have their own printer.",
        "Prints are in English on every printer (Marathi names are written in English letters). Use Chrome on Android or a computer.",
      ],
      mr: [
        "प्रिंटर: कोणताही Bluetooth किंवा USB बिल प्रिंटर जोडा, छोटा (58 mm) किंवा मोठा (80 mm). बिल थेट त्यावर प्रिंट होतं, पेमेंट QR सह, प्रिंट विंडोशिवाय.",
        "किचनच्या फोनवर “KOT आपोआप प्रिंट” चालू करा: नवीन ऑर्डर, ॲड-ऑन आणि रद्द डिश आपोआप प्रिंट होतात. किचन, तंदूर आणि बारसाठी वेगवेगळे प्रिंटर ठेवता येतात.",
        "प्रिंट इंग्रजीत येतो, प्रत्येक प्रिंटरवर (मराठी नावं इंग्रजी अक्षरांत). Android किंवा कॉम्प्युटरवर Chrome वापरा.",
      ],
      hi: [
        "प्रिंटर: कोई भी Bluetooth या USB बिल प्रिंटर जोड़ें, छोटा (58 mm) या बड़ा (80 mm)। बिल सीधे उस पर प्रिंट होता है, पेमेंट QR के साथ, प्रिंट विंडो के बिना।",
        "किचन के फ़ोन पर “KOT अपने-आप प्रिंट” चालू करें: नए ऑर्डर, ऐड-ऑन और रद्द डिश अपने-आप प्रिंट होते हैं। किचन, तंदूर और बार के लिए अलग प्रिंटर रख सकते हैं।",
        "प्रिंट अंग्रेज़ी में आता है, हर प्रिंटर पर (मराठी/हिंदी नाम अंग्रेज़ी अक्षरों में)। Android या कंप्यूटर पर Chrome इस्तेमाल करें।",
      ],
    },
    href: "/app/printers",
  },
  {
    id: "2026-11-30-festival-posters",
    date: "2026-11-30",
    tag: "new",
    title: { en: "Festival posters with your name and logo", mr: "तुमचं नाव आणि लोगो असलेले सणांचे पोस्टर", hi: "आपके नाम और लोगो वाले त्योहार पोस्टर" },
    points: {
      en: [
        "A few days before each festival, a ready greeting poster shows up in Festival posters, with your name, logo, phone and address on it.",
        "Share it on WhatsApp in one tap, as a post or a status. Growth and up can add an offer: pick a coupon or write your own.",
        "Images are removed 8 days after the festival; the list of posters you got stays.",
      ],
      mr: [
        "प्रत्येक सणाच्या काही दिवस आधी “सणांचे पोस्टर” मध्ये तुमचं नाव, लोगो, फोन आणि पत्ता असलेला तयार शुभेच्छा पोस्टर येतो.",
        "एका टॅपमध्ये WhatsApp वर पोस्ट किंवा स्टेटस म्हणून शेअर करा. Growth आणि वरच्या प्लॅनमध्ये ऑफर जोडता येते: कूपन निवडा किंवा स्वतः लिहा.",
        "सणानंतर 8 दिवसांनी फोटो काढले जातात; तुम्हाला मिळालेल्या पोस्टरची यादी राहते.",
      ],
      hi: [
        "हर त्योहार से कुछ दिन पहले “त्योहार पोस्टर” में आपके नाम, लोगो, फ़ोन और पते वाला तैयार शुभकामना पोस्टर आता है।",
        "एक टैप में WhatsApp पर पोस्ट या स्टेटस के रूप में शेयर करें। Growth और ऊपर के प्लान में ऑफ़र जोड़ सकते हैं: कूपन चुनें या ख़ुद लिखें।",
        "त्योहार के 8 दिन बाद तस्वीरें हटा दी जाती हैं; आपको मिले पोस्टरों की सूची रहती है।",
      ],
    },
    href: "/app/posters",
  },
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
