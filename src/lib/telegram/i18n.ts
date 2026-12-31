/**
 * Localization for the Telegram portfolio assistant.
 *
 * Supported languages: English (default), Amharic, Arabic, Chinese.
 * Initial language is detected from Telegram's `from.language_code`, and users
 * can switch at any time with `/language` or inline language buttons.
 */

export const SUPPORTED_LOCALES = ["en", "am", "ar", "zh"] as const;
export type LocaleCode = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: LocaleCode = "en";

export const LOCALE_DISPLAY_NAMES: Record<LocaleCode, string> = {
  en: "English",
  am: "Amharic",
  ar: "Arabic",
  zh: "Chinese",
};

export interface LanguageOption {
  code: LocaleCode;
  label: string;
}

export const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { code: "en", label: "English 🇬🇧" },
  { code: "am", label: "አማርኛ 🇪🇹" },
  { code: "ar", label: "العربية 🇸🇦" },
  { code: "zh", label: "中文 🇨🇳" },
];

export function isLocaleCode(value: unknown): value is LocaleCode {
  return (
    typeof value === "string" &&
    (SUPPORTED_LOCALES as readonly string[]).includes(value)
  );
}

/**
 * Auto-detect the initial locale from Telegram's `language_code`.
 * Examples: `am`, `am-ET` -> `am`; `ar-SA` -> `ar`; `zh-hans` -> `zh`.
 */
export function detectLocaleFromTelegram(
  languageCode?: string | null,
): LocaleCode {
  const code = languageCode?.trim().toLowerCase() ?? "";
  if (code.startsWith("am")) return "am";
  if (code.startsWith("ar")) return "ar";
  if (code.startsWith("zh")) return "zh";
  return DEFAULT_LOCALE;
}

export function formatMessage(
  template: string,
  vars: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match,
  );
}

export interface ServiceCopy {
  title: string;
  description: string;
}

export interface LeadCategoriesCopy {
  web: string;
  ai: string;
  network: string;
  creative: string;
  other: string;
}

export interface TelegramCopy {
  languageName: string;
  welcome: {
    greeting: string;
    greetingGeneric: string;
    intro: string;
    businessIntro: string;
    body: string;
  };
  buttons: {
    sevenPillars: string;
    featuredProjects: string;
    credentials: string;
    digitalServices: string;
    hire: string;
    language: string;
    openMiniApp: string;
    back: string;
    mainMenu: string;
    backToPillars: string;
    previous: string;
    next: string;
    viewResume: string;
  };
  pillars: {
    title: string;
    intro: string;
    focus: string;
    specializations: string;
    skills: string;
    projects: string;
  };
  projects: {
    title: string;
    pillarLabel: string;
    stackLabel: string;
    linksLabel: string;
    noLinks: string;
    empty: string;
    deepLinkButton: string;
  };
  services: {
    title: string;
    intro: string;
    cta: string;
    items: ServiceCopy[];
  };
  credentials: {
    title: string;
    academicTitle: string;
    academicBody: string;
    insaTitle: string;
    insaBody: string;
    certsTitle: string;
  };
  contact: {
    title: string;
    intro: string;
    telegramLabel: string;
    websiteLabel: string;
    githubLabel: string;
    linkedinLabel: string;
    credlyLabel: string;
  };
  language: {
    pick: string;
    updated: string;
  };
  lead: {
    title: string;
    chooseCategory: string;
    categories: LeadCategoriesCopy;
    cancelButton: string;
    selected: string;
    scopeLabel: string;
    askScope: string;
    askContact: string;
    useUsername: string;
    invalidScope: string;
    invalidContact: string;
    cancelled: string;
    completed: string;
    expired: string;
    invalidCategory: string;
  };
  ai: {
    thinking: string;
    cleared: string;
    unavailable: string;
    voiceTooLong: string;
    fileTooLarge: string;
    mediaUnsupported: string;
    mediaFailed: string;
  };
  freeText: string;
  unknownCommand: string;
  rateLimited: string;
  errorGeneric: string;
  nothingToCancel: string;
}

const en: TelegramCopy = {
  languageName: "English",
  welcome: {
    greeting: "👋 Hello, {name}!",
    greetingGeneric: "👋 Hello!",
    intro:
      "I'm the official AI twin of Abdrezak Shemsedin (@ashakimo) — I hold a BSc in Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University — and I'm a full-stack developer and AI systems engineer.",
    businessIntro:
      "I'm Abdrezak Shemsedin (@ashakimo) — Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University — full-stack developer and AI systems engineer.",
    body: "Explore the 7 pillars, browse featured projects, view credentials, or request a digital service right here in chat.",
  },
  buttons: {
    sevenPillars: "🧭 Explore 7 Pillars",
    featuredProjects: "🚀 Featured Projects",
    credentials: "🎓 Credentials & INSA",
    digitalServices: "💼 Digital Services",
    hire: "📩 Hire / Request Service",
    language: "🌐 Language",
    openMiniApp: "📱 Open Mini App",
    back: "« Back",
    mainMenu: "🏠 Main Menu",
    backToPillars: "« Back to Pillars",
    previous: "« Previous",
    next: "Next »",
    viewResume: "🌐 View Full Resume",
  },
  pillars: {
    title: "🧭 7 Pillars",
    intro:
      "Tap a pillar to see its overview, key skills, and related projects:",
    focus: "🎯 Focus",
    specializations: "🔖 Specializations",
    skills: "🛠 Key skills & tools",
    projects: "📂 Related projects",
  },
  projects: {
    title: "🚀 Projects ({page}/{total})",
    pillarLabel: "🧭 Pillar",
    stackLabel: "🛠 Tech stack",
    linksLabel: "🔗 Links",
    noLinks: "—",
    empty: "No projects available yet.",
    deepLinkButton: "📱 Open Project in Mini App",
  },
  services: {
    title: "💼 Digital Services",
    intro: "Services I offer (@ashakimo):",
    cta: "📩 Ready to start? Tap below to request a service.",
    items: [
      {
        title: "Full-Stack Web & Mini Apps",
        description:
          "Modern Next.js websites, business platforms, and Telegram Mini Apps.",
      },
      {
        title: "AI Systems & Bot Automation",
        description:
          "Smart Telegram bots, agent orchestration, and workflow automation.",
      },
      {
        title: "Network & Systems Engineering",
        description:
          "Network design, asset tracking, and systems administration.",
      },
      {
        title: "Creative Studio / Motion Graphics",
        description:
          "Video editing, motion graphics, and visual storytelling.",
      },
      {
        title: "QA & Data Operations",
        description:
          "Software testing, AI data annotation, and document processing.",
      },
    ],
  },
  credentials: {
    title: "🎓 Credentials & INSA",
    academicTitle: "🏛 Academic background",
    academicBody:
      "Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University.",
    insaTitle: "🛡 INSA Cyber Talent Summer Camp 2026",
    insaBody:
      "Graduate — Development and Emerging Technologies track.",
    certsTitle: "🏅 Top certifications ({total} total)",
  },
  contact: {
    title: "📬 Contact & Official Links",
    intro: "Reach me (@ashakimo):",
    telegramLabel: "Telegram",
    websiteLabel: "Website",
    githubLabel: "GitHub",
    linkedinLabel: "LinkedIn",
    credlyLabel: "Credly",
  },
  language: {
    pick: "🌐 Choose your language:",
    updated: "✅ Language updated to English.",
  },
  lead: {
    title: "📩 Hire / Request Service",
    chooseCategory: "Let's prepare your request. Choose a service category:",
    categories: {
      web: "🌐 Web / Mini App",
      ai: "🤖 AI Agent / Bot",
      network: "🛠 Networking / Engineering",
      creative: "🎨 Creative / Video",
      other: "✳️ Other",
    },
    cancelButton: "❌ Cancel",
    selected: "✅ Selected: {category}",
    scopeLabel: "Project scope",
    askScope: "Step 2 of 3 — Please describe your project brief or scope:",
    askContact:
      "Step 3 of 3 — What's the best way to reach you? Share an email, phone number, or handle:",
    useUsername: "Use my Telegram @{username}",
    invalidScope:
      "Please share a bit more detail about your project (at least 3 characters), or send /cancel to stop.",
    invalidContact:
      "Please provide a valid contact (at least 3 characters), or send /cancel to stop.",
    cancelled:
      "❌ Request cancelled. Send /hire anytime to start again.",
    completed:
      "✅ Thank you, {name}! Your service request has been sent to me. I'll get back to you soon.",
    expired:
      "⏳ This conversation has expired. Please send /hire to start again.",
    invalidCategory: "Please choose one of the service categories below.",
  },
  ai: {
    thinking: "💭 Thinking…",
    cleared:
      "🧹 Conversation cleared. Ask me anything about my portfolio, projects, or digital services.",
    unavailable:
      "I'm temporarily unavailable. Explore my portfolio below or send /hire to request a service.",
    voiceTooLong:
      "🎙 That voice note is too long (max 120 seconds). Please send a shorter one or type your question.",
    fileTooLarge: "📎 That file is too large (max 20 MB).",
    mediaUnsupported:
      "📎 Unsupported file type. Send a voice note, photo, or an image/text document.",
    mediaFailed:
      "⚠️ I couldn't process that attachment. Please try again or type your question.",
  },
  freeText:
    "I can guide you through my portfolio using the buttons below. Send /hire to request a service.",
  unknownCommand: "Unknown command. Send /start to open the main menu.",
  rateLimited:
    "You're sending messages too quickly. Please wait a moment and try again.",
  errorGeneric: "Something went wrong. Please try again or send /start.",
  nothingToCancel: "There is no active request to cancel.",
};

const am: TelegramCopy = {
  languageName: "Amharic",
  welcome: {
    greeting: "👋 ሰላም {name}!",
    greetingGeneric: "👋 ሰላም!",
    intro:
      "እኔ የአብድረዛቅ ሸምሰዲን (@ashakimo) ይፋዊ የAI መንትያ ነኝ — የኤሌክትሪክ እና ኮምፒውተር ኢንጂነሪንግ (የኮምፒውተር ዥረት) — በፌብሩዋሪ 2027 በወላይታ ሶዶ ዩኒቨርሲቲ ተመርቄያለሁ — ሙሉ-ስታክ ገንቢ እና የAI ሲስተም ኢንጂነር ነኝ።",
    businessIntro:
      "እኔ አብድረዛቅ ሸምሰዲን (@ashakimo) ነኝ — የኤሌክትሪክ እና ኮምፒውተር ኢንጂነሪንግ (የኮምፒውተር ዥረት) — በፌብሩዋሪ 2027 በወላይታ ሶዶ ዩኒቨርሲቲ ተመርቄያለሁ — ሙሉ-ስታክ ገንቢ እና የAI ሲስተም ኢንጂነር ነኝ።",
    body: "7 አምዶቹን ያስሱ፣ ተመራጭ ፕሮጀክቶችን ይመልከቱ፣ ማስረጃዎችን ይመልከቱ ወይም የዲጂታል አገልግሎት እዚሁ በቻት ይጠይቁ።",
  },
  buttons: {
    sevenPillars: "🧭 7 አምዶችን ያስሱ",
    featuredProjects: "🚀 ተመራጭ ፕሮጀክቶች",
    credentials: "🎓 ማስረጃዎች እና INSA",
    digitalServices: "💼 ዲጂታል አገልግሎቶች",
    hire: "📩 አገልግሎት ይጠይቁ",
    language: "🌐 ቋንቋ",
    openMiniApp: "📱 ሚኒ አፕ ይክፈቱ",
    back: "« ተመለስ",
    mainMenu: "🏠 ዋና ምናሌ",
    backToPillars: "« ወደ አምዶች ተመለስ",
    previous: "« ቀዳሚ",
    next: "ቀጣይ »",
    viewResume: "🌐 ሙሉ ሪዞሜ ይመልከቱ",
  },
  pillars: {
    title: "🧭 7 አምዶች",
    intro: "አጠቃላይ እይታ፣ ክህሎቶች እና ተዛማጅ ፕሮጀክቶችን ለማየት አንድ አምድ ይጫኑ፦",
    focus: "🎯 ትኩረት",
    specializations: "🔖 ልዩ ችሎታዎች",
    skills: "🛠 ቁልፍ ክህሎቶች እና መሳሪያዎች",
    projects: "📂 ተዛማጅ ፕሮጀክቶች",
  },
  projects: {
    title: "🚀 ፕሮጀክቶች ({page}/{total})",
    pillarLabel: "🧭 አምድ",
    stackLabel: "🛠 የቴክኖሎጂ ቁልል",
    linksLabel: "🔗 አገናኞች",
    noLinks: "—",
    empty: "በአሁኑ ጊዜ ምንም ፕሮጀክት የለም።",
    deepLinkButton: "📱 ፕሮጀክቱን በሚኒ አፕ ይክፈቱ",
  },
  services: {
    title: "💼 ዲጂታል አገልግሎቶች",
    intro: "እኔ (@ashakimo) የምሰጣቸው አገልግሎቶች፦",
    cta: "📩 ለመጀመር ዝግጁ ነዎት? አገልግሎት ለመጠየቅ ከታች ይጫኑ።",
    items: [
      {
        title: "ሙሉ-ስታክ ዌብ እና ሚኒ አፖች",
        description:
          "ዘመናዊ Next.js ዌብሳይቶች፣ የንግድ መድረኮች እና የቴሌግራም ሚኒ አፖች።",
      },
      {
        title: "የAI ሲስተሞች እና ቦት አውቶሜሽን",
        description:
          "ብልህ የቴሌግራም ቦቶች፣ የኤጀንት ወራጆች እና የስራ ፍሰት አውቶሜሽን።",
      },
      {
        title: "የኔትወርክ እና ሲስተምስ ኢንጂነሪንግ",
        description: "የኔትወርክ ንድፍ፣ የንብረት ክትትል እና የሲስተም አስተዳደር።",
      },
      {
        title: "ክሪየቲቭ ስቱዲዮ / ሞሽን ግራፊክስ",
        description: "ቪዲዮ ማስተካከያ፣ ሞሽን ግራፊክስ እና የእይታ ታሪክ አቀራረብ።",
      },
      {
        title: "QA እና የዳታ ስራዎች",
        description: "ሶፍትዌር ፍተሻ፣ የAI ዳታ ምልክት አያያዝ እና የሰነድ ስራዎች።",
      },
    ],
  },
  credentials: {
    title: "🎓 ማስረጃዎች እና INSA",
    academicTitle: "🏛 የትምህርት ዳራ",
    academicBody:
      "የኤሌክትሪክ እና ኮምፒውተር ኢንጂነሪንግ (የኮምፒውተር ዥረት) — በፌብሩዋሪ 2027 ተመርቋል፣ ወላይታ ሶዶ ዩኒቨርሲቲ።",
    insaTitle: "🛡 የINSA ሳይበር ታለንት የበጋ ካምፕ 2026",
    insaBody:
      "ተመራቂ — የልማት እና አዳዲስ ቴክኖሎጂዎች (Development and Emerging Technologies) ዱካ።",
    certsTitle: "🏅 ምርጥ ሰርተፊኬቶች (ጠቅላላ {total})",
  },
  contact: {
    title: "📬 እውቂያ እና ይፋዊ አገናኞች",
    intro: "እኔን (@ashakimo) ያግኙ፦",
    telegramLabel: "ቴሌግራም",
    websiteLabel: "ዌብሳይት",
    githubLabel: "GitHub",
    linkedinLabel: "LinkedIn",
    credlyLabel: "Credly",
  },
  language: {
    pick: "🌐 ቋንቋዎን ይምረጡ፦",
    updated: "✅ ቋንቋ ወደ አማርኛ ተቀይሯል።",
  },
  lead: {
    title: "📩 አገልግሎት ይጠይቁ",
    chooseCategory: "ጥያቄዎን ለማዘጋጀት የአገልግሎት ምድብ ይምረጡ፦",
    categories: {
      web: "🌐 ዌብ / ሚኒ አፕ",
      ai: "🤖 AI ኤጀንት / ቦት",
      network: "🛠 ኔትወርክ / ኢንጂነሪንግ",
      creative: "🎨 ክሪየቲቭ / ቪዲዮ",
      other: "✳️ ሌላ",
    },
    cancelButton: "❌ ሰርዝ",
    selected: "✅ የተመረጠ፦ {category}",
    scopeLabel: "የፕሮጀክት ወሰን",
    askScope: "ደረጃ 2 ከ3 — እባክዎ የፕሮጀክትዎን አጭር መግለጫ ወይም ወሰን ይጻፉ፦",
    askContact:
      "ደረጃ 3 ከ3 — ለመገናኘት የሚመርጡትን ኢሜይል፣ ስልክ ቁጥር ወይም መለያ ያጋሩ፦",
    useUsername: "የቴሌግራም መለያዬን @{username} ይጠቀሙ",
    invalidScope:
      "እባክዎ ስለ ፕሮጀክቱ ትንሽ ተጨማሪ ዝርዝር ያጋሩ (ቢያንስ 3 ፊደሎች)፣ ወይም ለማቆም /cancel ይላኩ።",
    invalidContact:
      "እባክዎ ትክክለኛ የመገናኛ መረጃ ያጋሩ (ቢያንስ 3 ፊደሎች)፣ ወይም ለማቆም /cancel ይላኩ።",
    cancelled: "❌ ጥያቄው ተሰርዟል። እንደገና ለመጀመር በፈለጉ ጊዜ /hire ይላኩ።",
    completed:
      "✅ አመሰግናለሁ {name}! የአገልግሎት ጥያቄዎ ወደ እኔ ተልኳል። በቅርቡ አገኝዎታለሁ።",
    expired: "⏳ ውይይቱ ጊዜው አልፏል። እባክዎ /hire በመጻፍ እንደገና ይጀምሩ።",
    invalidCategory: "እባክዎ ከታች ካሉት የአገልግሎት ምድቦች አንዱን ይምረጡ።",
  },
  ai: {
    thinking: "💭 በማሰብ ላይ…",
    cleared:
      "🧹 ውይይቱ ጸድቷል። ስለ እኔ ፖርትፎሊዮ፣ ፕሮጀክቶች ወይም ዲጂታል አገልግሎቶች ማንኛውንም ጥያቄ ይጠይቁ።",
    unavailable:
      "ለጊዜው አልገኝም። ከታች ባሉት አዝራሮች ፖርትፎሊዮዬን ያስሱ ወይም አገልግሎት ለመጠየቅ /hire ይላኩ።",
    voiceTooLong:
      "🎙 የድምጽ መልእክቱ በጣም ረጅም ነው (ከፍተኛው 120 ሰከንድ)። እባክዎ አጭር ይላኩ ወይም ጥያቄዎን ይጻፉ።",
    fileTooLarge: "📎 ፋይሉ በጣም ትልቅ ነው (ከፍተኛው 20 MB)።",
    mediaUnsupported:
      "📎 ያልተደገፈ የፋይል አይነት። የድምጽ መልእክት፣ ፎቶ ወይም የምስል/ጽሑፍ ሰነድ ይላኩ።",
    mediaFailed:
      "⚠️ ያንን አባሪ ማስተናገድ አልቻልኩም። እባክዎ እንደገና ይሞክሩ ወይም ጥያቄዎን ይጻፉ።",
  },
  freeText:
    "የእኔን ፖርትፎሊዮ በዚህ መልእክት በታች ያሉትን አዝራሮች በመጠቀም ማሰስ እችላለሁ። አገልግሎት ለመጠየቅ /hire ይላኩ።",
  unknownCommand: "ያልታወቀ ትዕዛዝ። ዋና ምናሌውን ለመክፈት /start ይላኩ።",
  rateLimited:
    "በጣም ቶሎ ብዙ መልእክቶችን እየላኩ ነው። እባክዎ ትንሽ ቆይተው እንደገና ይሞክሩ።",
  errorGeneric: "የተሳሳተ ነገር ተከስቷል። እባክዎ እንደገና ይሞክሩ ወይም /start ይላኩ።",
  nothingToCancel: "ማስረዛ የሚችሉ ንቁ ጥያቄ የለም።",
};

const ar: TelegramCopy = {
  languageName: "Arabic",
  welcome: {
    greeting: "👋 مرحبًا {name}!",
    greetingGeneric: "👋 مرحبًا!",
    intro:
      "أنا التوأم الذكي الرسمي لعبد الرزاق شمس الدين (@ashakimo) — هندسة كهربائية وحاسوب (مسار الحاسوب) — تخرج في فبراير 2027، جامعة ولايتا سودو — مطوّر متكامل ومهندس أنظمة ذكاء اصطناعي.",
    businessIntro:
      "أنا عبد الرزاق شمس الدين (@ashakimo) — هندسة كهربائية وحاسوب (مسار الحاسوب) — تخرج في فبراير 2027، جامعة ولايتا سودو — مطوّر متكامل ومهندس أنظمة ذكاء اصطناعي.",
    body: "استكشف الركائز السبع، وتصفّح المشاريع المميزة، واطّلع على الشهادات، أو اطلب خدمة رقمية مباشرة من المحادثة.",
  },
  buttons: {
    sevenPillars: "🧭 استكشف الركائز السبع",
    featuredProjects: "🚀 مشاريع مميزة",
    credentials: "🎓 الشهادات وINSA",
    digitalServices: "💼 الخدمات الرقمية",
    hire: "📩 اطلب خدمة",
    language: "🌐 اللغة",
    openMiniApp: "📱 افتح التطبيق المصغر",
    back: "« رجوع",
    mainMenu: "🏠 القائمة الرئيسية",
    backToPillars: "« رجوع إلى الركائز",
    previous: "« السابق",
    next: "التالي »",
    viewResume: "🌐 عرض السيرة الذاتية",
  },
  pillars: {
    title: "🧭 الركائز السبع",
    intro: "اضغط على ركيزة لاستعراض نظرة عامة والمهارات والمشاريع المرتبطة:",
    focus: "🎯 التركيز",
    specializations: "🔖 التخصصات",
    skills: "🛠 المهارات والأدوات الرئيسية",
    projects: "📂 المشاريع المرتبطة",
  },
  projects: {
    title: "🚀 المشاريع ({page}/{total})",
    pillarLabel: "🧭 الركيزة",
    stackLabel: "🛠 الحزمة التقنية",
    linksLabel: "🔗 الروابط",
    noLinks: "—",
    empty: "لا توجد مشاريع حاليًا.",
    deepLinkButton: "📱 افتح المشروع في التطبيق المصغر",
  },
  services: {
    title: "💼 الخدمات الرقمية",
    intro: "الخدمات التي أقدمها (@ashakimo):",
    cta: "📩 جاهز للبدء؟ اضغط لطلب خدمة.",
    items: [
      {
        title: "تطوير الويب والتطبيقات المصغرة المتكاملة",
        description:
          "مواقع Next.js حديثة، منصات أعمال، وتطبيقات مصغرة لتليجرام.",
      },
      {
        title: "أنظمة الذكاء الاصطناعي وأتمتة البوتات",
        description: "بوتات تليجرام ذكية، تنسيق وكلاء، وأتمتة سير العمل.",
      },
      {
        title: "هندسة الشبكات والأنظمة",
        description: "تصميم الشبكات، تتبّع الأصول، وإدارة الأنظمة.",
      },
      {
        title: "الاستوديو الإبداعي / الرسوم المتحركة",
        description: "مونتاج الفيديو، الرسوم المتحركة، والسرد البصري.",
      },
      {
        title: "ضمان الجودة وعمليات البيانات",
        description: "اختبار البرمجيات، وسم بيانات الذكاء الاصطناعي، ومعالجة المستندات.",
      },
    ],
  },
  credentials: {
    title: "🎓 الشهادات وINSA",
    academicTitle: "🏛 الخلفية الأكاديمية",
    academicBody:
      "هندسة كهربائية وحاسوب (مسار الحاسوب) — تخرج في فبراير 2027، جامعة ولايتا سودو.",
    insaTitle: "🛡 مخيم INSA للمواهب السيبرانية صيف 2026",
    insaBody:
      "خرّيج — مسار التطوير والتقنيات الناشئة (Development and Emerging Technologies).",
    certsTitle: "🏅 أبرز الشهادات (المجموع {total})",
  },
  contact: {
    title: "📬 التواصل والروابط الرسمية",
    intro: "تواصل معي (@ashakimo):",
    telegramLabel: "تيليجرام",
    websiteLabel: "الموقع",
    githubLabel: "GitHub",
    linkedinLabel: "LinkedIn",
    credlyLabel: "Credly",
  },
  language: {
    pick: "🌐 اختر لغتك:",
    updated: "✅ تم تغيير اللغة إلى العربية.",
  },
  lead: {
    title: "📩 اطلب خدمة",
    chooseCategory: "لنجهّز طلبك، اختر فئة الخدمة:",
    categories: {
      web: "🌐 ويب / تطبيق مصغر",
      ai: "🤖 وكيل ذكاء اصطناعي / بوت",
      network: "🛠 شبكات / هندسة",
      creative: "🎨 إبداع / فيديو",
      other: "✳️ أخرى",
    },
    cancelButton: "❌ إلغاء",
    selected: "✅ تم الاختيار: {category}",
    scopeLabel: "نطاق المشروع",
    askScope: "الخطوة 2 من 3 — يرجى وصف موجز المشروع أو نطاق العمل:",
    askContact:
      "الخطوة 3 من 3 — ما أفضل وسيلة للتواصل معك؟ شارك بريدًا إلكترونيًا أو رقم هاتف أو معرّفًا:",
    useUsername: "استخدم حسابي على تليجرام @{username}",
    invalidScope:
      "يرجى تقديم تفاصيل أكثر عن المشروع (3 أحرف على الأقل)، أو أرسل /cancel للإيقاف.",
    invalidContact:
      "يرجى تقديم وسيلة تواصل صالحة (3 أحرف على الأقل)، أو أرسل /cancel للإيقاف.",
    cancelled: "❌ تم إلغاء الطلب. أرسل /hire في أي وقت للبدء من جديد.",
    completed:
      "✅ شكرًا لك {name}! تم إرسال طلب الخدمة إليّ وسأتواصل معك قريبًا.",
    expired: "⏳ انتهت صلاحية المحادثة. يرجى إرسال /hire للبدء من جديد.",
    invalidCategory: "يرجى اختيار إحدى فئات الخدمة أدناه.",
  },
  ai: {
    thinking: "💭 أفكر…",
    cleared:
      "🧹 تم مسح المحادثة. اسألني أي شيء عن معرض أعمالي أو مشاريعي أو خدماتي الرقمية.",
    unavailable:
      "أنا غير متاح مؤقتًا. استكشف معرض أعمالي عبر الأزرار أدناه أو أرسل /hire لطلب خدمة.",
    voiceTooLong:
      "🎙 الرسالة الصوتية طويلة جدًا (الحد الأقصى 120 ثانية). أرسل رسالة أقصر أو اكتب سؤالك.",
    fileTooLarge: "📎 الملف كبير جدًا (الحد الأقصى 20 ميغابايت).",
    mediaUnsupported:
      "📎 نوع الملف غير مدعوم. أرسل رسالة صوتية أو صورة أو مستندًا نصيًا/صوريًا.",
    mediaFailed:
      "⚠️ تعذّر معالجة هذا المرفق. حاول مرة أخرى أو اكتب سؤالك.",
  },
  freeText:
    "يمكنني مساعدتك في استكشاف معرض أعمالي عبر الأزرار أدناه. أرسل /hire لطلب خدمة.",
  unknownCommand: "أمر غير معروف. أرسل /start لفتح القائمة الرئيسية.",
  rateLimited:
    "أنت ترسل رسائل بسرعة كبيرة. يرجى الانتظار قليلًا والمحاولة مجددًا.",
  errorGeneric: "حدث خطأ ما. يرجى المحاولة مجددًا أو إرسال /start.",
  nothingToCancel: "لا يوجد طلب نشط لإلغائه.",
};

const zh: TelegramCopy = {
  languageName: "Chinese",
  welcome: {
    greeting: "👋 你好，{name}！",
    greetingGeneric: "👋 你好！",
    intro:
      "我是阿布德雷扎克·谢姆塞丁（@ashakimo）的官方 AI 分身——电气与计算机工程（计算机方向）——2027 年 2 月毕业于沃拉伊塔索多大学——全栈开发者、AI 系统工程师。",
    businessIntro:
      "我是阿布德雷扎克·谢姆塞丁（@ashakimo）——电气与计算机工程（计算机方向）——2027 年 2 月毕业于沃拉伊塔索多大学——全栈开发者、AI 系统工程师。",
    body: "探索七大领域、浏览精选项目、查看证书，或直接在对话中申请数字服务。",
  },
  buttons: {
    sevenPillars: "🧭 探索七大领域",
    featuredProjects: "🚀 精选项目",
    credentials: "🎓 证书与 INSA",
    digitalServices: "💼 数字服务",
    hire: "📩 雇佣 / 申请服务",
    language: "🌐 语言",
    openMiniApp: "📱 打开小程序",
    back: "« 返回",
    mainMenu: "🏠 主菜单",
    backToPillars: "« 返回领域",
    previous: "« 上一页",
    next: "下一页 »",
    viewResume: "🌐 查看完整简历",
  },
  pillars: {
    title: "🧭 七大领域",
    intro: "点击领域查看概览、技能与相关项目：",
    focus: "🎯 方向",
    specializations: "🔖 专长",
    skills: "🛠 核心技能与工具",
    projects: "📂 相关项目",
  },
  projects: {
    title: "🚀 项目（{page}/{total}）",
    pillarLabel: "🧭 领域",
    stackLabel: "🛠 技术栈",
    linksLabel: "🔗 链接",
    noLinks: "—",
    empty: "暂无项目。",
    deepLinkButton: "📱 在小程序中打开项目",
  },
  services: {
    title: "💼 数字服务",
    intro: "我提供的服务（@ashakimo）：",
    cta: "📩 准备好了吗？点击申请服务。",
    items: [
      {
        title: "全栈网页与小程序开发",
        description: "现代 Next.js 网站、商业平台与 Telegram 小程序。",
      },
      {
        title: "AI 系统与机器人自动化",
        description: "智能 Telegram 机器人、智能体编排与工作流自动化。",
      },
      {
        title: "网络与系统工程",
        description: "网络设计、资产追踪与系统管理。",
      },
      {
        title: "创意工作室 / 动效设计",
        description: "视频剪辑、动态图形与视觉叙事。",
      },
      {
        title: "QA 与数据运营",
        description: "软件测试、AI 数据标注与文档处理。",
      },
    ],
  },
  credentials: {
    title: "🎓 证书与 INSA",
    academicTitle: "🏛 学术背景",
    academicBody:
      "电气与计算机工程（计算机方向）——2027 年 2 月毕业于沃拉伊塔索多大学。",
    insaTitle: "🛡 INSA 网络人才夏令营 2026",
    insaBody:
      "毕业生——开发与新兴技术（Development and Emerging Technologies）方向。",
    certsTitle: "🏅 精选认证（共 {total} 项）",
  },
  contact: {
    title: "📬 联系与官方链接",
    intro: "联系我（@ashakimo）：",
    telegramLabel: "Telegram",
    websiteLabel: "网站",
    githubLabel: "GitHub",
    linkedinLabel: "LinkedIn",
    credlyLabel: "Credly",
  },
  language: {
    pick: "🌐 请选择语言：",
    updated: "✅ 语言已切换为中文。",
  },
  lead: {
    title: "📩 申请服务",
    chooseCategory: "让我们准备你的需求，请选择服务类别：",
    categories: {
      web: "🌐 网页 / 小程序",
      ai: "🤖 AI 智能体 / 机器人",
      network: "🛠 网络 / 工程",
      creative: "🎨 创意 / 视频",
      other: "✳️ 其他",
    },
    cancelButton: "❌ 取消",
    selected: "✅ 已选择：{category}",
    scopeLabel: "项目范围",
    askScope: "第 2 步，共 3 步——请简要描述你的项目需求或范围：",
    askContact:
      "第 3 步，共 3 步——最方便的联系方式是什么？请留下邮箱、电话或账号：",
    useUsername: "使用我的 Telegram @{username}",
    invalidScope: "请提供更多项目细节（至少 3 个字符），或发送 /cancel 取消。",
    invalidContact: "请提供有效的联系方式（至少 3 个字符），或发送 /cancel 取消。",
    cancelled: "❌ 已取消请求。随时发送 /hire 重新开始。",
    completed:
      "✅ 谢谢 {name}！你的服务请求已发送给我，我会尽快回复你。",
    expired: "⏳ 会话已过期。请发送 /hire 重新开始。",
    invalidCategory: "请选择下方的服务类别。",
  },
  ai: {
    thinking: "💭 思考中…",
    cleared:
      "🧹 对话已清除。欢迎询问关于我的作品集、项目或数字服务的任何问题。",
    unavailable:
      "我暂时无法使用。请通过下方按钮浏览我的作品集，或发送 /hire 申请服务。",
    voiceTooLong: "🎙 语音消息过长（最多 120 秒）。请发送更短的语音或直接输入问题。",
    fileTooLarge: "📎 文件过大（最大 20 MB）。",
    mediaUnsupported: "📎 不支持的文件类型。请发送语音、照片或图片/文本文档。",
    mediaFailed: "⚠️ 无法处理该附件。请重试或直接输入问题。",
  },
  freeText:
    "我可以帮你通过下方按钮探索我的作品集。发送 /hire 申请服务。",
  unknownCommand: "未知命令。发送 /start 打开主菜单。",
  rateLimited: "你发送消息太快了，请稍等片刻再试。",
  errorGeneric: "出了点问题。请重试或发送 /start。",
  nothingToCancel: "当前没有可取消的请求。",
};

const COPIES: Record<LocaleCode, TelegramCopy> = { en, am, ar, zh };

export function t(locale: LocaleCode): TelegramCopy {
  return COPIES[locale] ?? COPIES[DEFAULT_LOCALE];
}



