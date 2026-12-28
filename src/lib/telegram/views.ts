/**
 * Pure view builders for the in-chat portfolio explorer: text + inline keyboard.
 * Keeping these pure makes command and callback handlers thin and testable.
 */

import type { TelegramReplyMarkup } from "./client";
import { MINI_APP_URL } from "./config";
import {
  LANGUAGE_OPTIONS,
  formatMessage,
  t,
  type LocaleCode,
  type TelegramCopy,
} from "./i18n";
import {
  getPortfolioKnowledge,
  type PortfolioPillarKnowledge,
  type PortfolioProjectKnowledge,
} from "./portfolio-knowledge";
import type { LeadServiceCategory } from "./session";

export interface ViewContent {
  text: string;
  replyMarkup: TelegramReplyMarkup;
}

interface InlineKeyboardButton {
  text: string;
  callback_data?: string;
  url?: string;
  web_app?: { url: string };
}

function keyboard(rows: InlineKeyboardButton[][]): TelegramReplyMarkup {
  return { inline_keyboard: rows };
}

function truncate(text: string, max = 52): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function sortedPillars(): PortfolioPillarKnowledge[] {
  return getPortfolioKnowledge()
    .pillars.slice()
    .sort((a, b) => a.order - b.order);
}

export function categoryLabel(
  copy: TelegramCopy,
  category: LeadServiceCategory,
): string {
  return copy.lead.categories[category];
}

function greetingFallback(locale: LocaleCode): string {
  switch (locale) {
    case "am":
      return "ወዳጄ";
    case "ar":
      return "صديقي";
    case "zh":
      return "朋友";
    default:
      return "friend";
  }
}

/* -------------------------------- Keyboards ------------------------------- */

export function mainMenuKeyboard(locale: LocaleCode): TelegramReplyMarkup {
  const copy = t(locale);
  return keyboard([
    [{ text: copy.buttons.sevenPillars, callback_data: "nav:pillars" }],
    [
      { text: copy.buttons.featuredProjects, callback_data: "nav:projects" },
      { text: copy.buttons.credentials, callback_data: "nav:credentials" },
    ],
    [
      { text: copy.buttons.digitalServices, callback_data: "nav:services" },
      { text: copy.buttons.hire, callback_data: "nav:hire" },
    ],
    [
      { text: copy.buttons.language, callback_data: "nav:language" },
      {
        text: copy.buttons.openMiniApp,
        web_app: { url: MINI_APP_URL },
      },
    ],
  ]);
}

export function languageKeyboard(locale: LocaleCode): TelegramReplyMarkup {
  const copy = t(locale);
  const options = LANGUAGE_OPTIONS.map((option) => ({
    text: option.label,
    callback_data: `lang:${option.code}`,
  }));
  return keyboard([
    [options[0], options[1]],
    [options[2], options[3]],
    [{ text: copy.buttons.mainMenu, callback_data: "nav:home" }],
  ]);
}

export function pillarsKeyboard(locale: LocaleCode): TelegramReplyMarkup {
  const copy = t(locale);
  const rows: InlineKeyboardButton[][] = sortedPillars().map((pillar) => [
    {
      text: `${pillar.order}. ${truncate(pillar.title, 52)}`,
      callback_data: `pillar:${pillar.id}`,
    },
  ]);
  rows.push([{ text: copy.buttons.mainMenu, callback_data: "nav:home" }]);
  return keyboard(rows);
}

function pillarDetailKeyboard(
  locale: LocaleCode,
  pillar: PortfolioPillarKnowledge,
): TelegramReplyMarkup {
  const copy = t(locale);
  const knowledge = getPortfolioKnowledge();
  const rows: InlineKeyboardButton[][] = [];
  for (const slug of pillar.projectSlugs) {
    const project = knowledge.projects.find((item) => item.slug === slug);
    if (!project) continue;
    rows.push([
      {
        text: truncate(`📂 ${project.title}`, 56),
        callback_data: `prj:s:${project.slug}`,
      },
    ]);
  }
  rows.push([{ text: copy.buttons.backToPillars, callback_data: "nav:pillars" }]);
  rows.push([{ text: copy.buttons.mainMenu, callback_data: "nav:home" }]);
  return keyboard(rows);
}

function projectKeyboard(
  locale: LocaleCode,
  project: PortfolioProjectKnowledge,
  index: number,
  total: number,
): TelegramReplyMarkup {
  const copy = t(locale);
  const rows: InlineKeyboardButton[][] = [];

  if (project.links.length > 0) {
    const linkButtons = project.links.slice(0, 4).map((link) => ({
      text: truncate(`🔗 ${link.label}`, 40),
      url: link.href,
    }));
    rows.push(linkButtons);
  }

  rows.push([
    {
      text: copy.projects.deepLinkButton,
      web_app: {
        url: `${MINI_APP_URL}?project=${encodeURIComponent(project.slug)}`,
      },
    },
  ]);

  const navRow: InlineKeyboardButton[] = [];
  if (index > 0) {
    navRow.push({
      text: copy.buttons.previous,
      callback_data: `prj:page:${index - 1}`,
    });
  }
  if (index < total - 1) {
    navRow.push({
      text: copy.buttons.next,
      callback_data: `prj:page:${index + 1}`,
    });
  }
  if (navRow.length > 0) rows.push(navRow);

  rows.push([
    { text: copy.buttons.backToPillars, callback_data: "nav:pillars" },
    { text: copy.buttons.mainMenu, callback_data: "nav:home" },
  ]);

  return keyboard(rows);
}

export function servicesKeyboard(locale: LocaleCode): TelegramReplyMarkup {
  const copy = t(locale);
  return keyboard([
    [{ text: copy.buttons.hire, callback_data: "nav:hire" }],
    [{ text: copy.buttons.mainMenu, callback_data: "nav:home" }],
  ]);
}

export function credentialsKeyboard(locale: LocaleCode): TelegramReplyMarkup {
  const copy = t(locale);
  const knowledge = getPortfolioKnowledge();
  return keyboard([
    [
      {
        text: copy.buttons.viewResume,
        url: `${knowledge.contact.website}/resume`,
      },
    ],
    [{ text: copy.buttons.hire, callback_data: "nav:hire" }],
    [{ text: copy.buttons.mainMenu, callback_data: "nav:home" }],
  ]);
}

export function contactKeyboard(locale: LocaleCode): TelegramReplyMarkup {
  const copy = t(locale);
  const knowledge = getPortfolioKnowledge();
  const hrefFor = (id: string, fallback: string): string =>
    knowledge.contact.links.find((link) => link.id === id)?.href ?? fallback;

  const telegramUrl =
    knowledge.contact.telegram || "https://t.me/ashakimo";
  const websiteUrl = knowledge.contact.website || MINI_APP_URL;
  const githubUrl = hrefFor("github", "https://github.com/real1editor");
  const linkedinUrl = hrefFor(
    "linkedin",
    "https://www.linkedin.com/in/abdrezak-shemsedin",
  );
  const credlyUrl = hrefFor(
    "credly",
    "https://www.credly.com/users/abdrezak-shemsedin",
  );

  return keyboard([
    [
      { text: "💬 @ashakimo", url: telegramUrl },
      { text: `🌐 ${copy.contact.websiteLabel}`, url: websiteUrl },
    ],
    [
      { text: "💻 GitHub · real1editor", url: githubUrl },
      { text: "🔗 LinkedIn", url: linkedinUrl },
    ],
    [{ text: "🏅 Credly", url: credlyUrl }],
    [{ text: copy.buttons.hire, callback_data: "nav:hire" }],
    [{ text: copy.buttons.mainMenu, callback_data: "nav:home" }],
  ]);
}

export function leadCategoryKeyboard(locale: LocaleCode): TelegramReplyMarkup {
  const copy = t(locale);
  const button = (category: LeadServiceCategory): InlineKeyboardButton => ({
    text: copy.lead.categories[category],
    callback_data: `lead:cat:${category}`,
  });
  return keyboard([
    [button("web"), button("ai")],
    [button("network"), button("creative")],
    [button("other")],
    [{ text: copy.lead.cancelButton, callback_data: "lead:cancel" }],
  ]);
}

export function leadContactKeyboard(
  locale: LocaleCode,
  username?: string,
): TelegramReplyMarkup {
  const copy = t(locale);
  const rows: InlineKeyboardButton[][] = [];
  if (username) {
    rows.push([
      {
        text: formatMessage(copy.lead.useUsername, { username }),
        callback_data: "lead:useusername",
      },
    ]);
  }
  rows.push([{ text: copy.lead.cancelButton, callback_data: "lead:cancel" }]);
  return keyboard(rows);
}

export function leadCancelKeyboard(locale: LocaleCode): TelegramReplyMarkup {
  const copy = t(locale);
  return keyboard([
    [{ text: copy.lead.cancelButton, callback_data: "lead:cancel" }],
  ]);
}

/* --------------------------------- Views ---------------------------------- */

export function welcomeView(
  locale: LocaleCode,
  firstName?: string,
  options: { businessMode?: boolean } = {},
): ViewContent {
  const copy = t(locale);
  const name = firstName?.trim();
  const greeting = name
    ? formatMessage(copy.welcome.greeting, { name })
    : copy.welcome.greetingGeneric;
  const intro = options.businessMode
    ? copy.welcome.businessIntro
    : copy.welcome.intro;
  return {
    text: `${greeting}\n\n${intro}\n\n${copy.welcome.body}`,
    replyMarkup: mainMenuKeyboard(locale),
  };
}

export function pillarsView(locale: LocaleCode): ViewContent {
  const copy = t(locale);
  const pillars = sortedPillars();
  const lines: string[] = [copy.pillars.title, "", copy.pillars.intro, ""];
  for (const pillar of pillars) {
    lines.push(`${pillar.order}. ${pillar.title}`);
    lines.push(`   ${pillar.tagline}`);
  }
  return {
    text: lines.join("\n"),
    replyMarkup: pillarsKeyboard(locale),
  };
}

export function pillarDetailView(
  locale: LocaleCode,
  pillarId: string,
): ViewContent | null {
  const knowledge = getPortfolioKnowledge();
  const pillar = knowledge.pillars.find((item) => item.id === pillarId);
  if (!pillar) return null;
  const copy = t(locale);

  const lines: string[] = [
    `🧭 ${pillar.order}. ${pillar.title}`,
    pillar.tagline,
    "",
    pillar.description,
    "",
    `${copy.pillars.focus}: ${pillar.focus}`,
  ];
  if (pillar.specializations.length > 0) {
    lines.push(
      `${copy.pillars.specializations}: ${pillar.specializations.join(" · ")}`,
    );
  }
  lines.push("", `${copy.pillars.skills}:`);
  for (const skill of pillar.coreCompetencies) lines.push(`• ${skill}`);
  for (const skill of pillar.subSkills) lines.push(`• ${skill}`);
  lines.push(
    "",
    `${copy.pillars.projects}: ${pillar.projectSlugs.length}`,
  );

  return {
    text: lines.join("\n"),
    replyMarkup: pillarDetailKeyboard(locale, pillar),
  };
}

function projectViewAt(
  locale: LocaleCode,
  index: number,
): ViewContent | null {
  const knowledge = getPortfolioKnowledge();
  const projects = knowledge.projects;
  if (projects.length === 0) return null;
  const clamped = Math.max(0, Math.min(index, projects.length - 1));
  const project = projects[clamped];
  const copy = t(locale);

  const pillarTitles = project.pillars.map((pillarId) => {
    const pillar = knowledge.pillars.find((item) => item.id === pillarId);
    return pillar ? pillar.title : pillarId;
  });
  const metaParts = [project.category];
  if (project.year) metaParts.push(project.year);
  if (project.status) metaParts.push(project.status);

  const lines: string[] = [
    formatMessage(copy.projects.title, {
      page: clamped + 1,
      total: projects.length,
    }),
    "",
    project.title,
    metaParts.join(" · "),
    "",
    project.summary,
    "",
    `${copy.projects.pillarLabel}: ${
      pillarTitles.length > 0 ? pillarTitles.join(", ") : "—"
    }`,
    `${copy.projects.stackLabel}: ${
      project.stack.length > 0 ? project.stack.join(", ") : "—"
    }`,
    `${copy.projects.linksLabel}:`,
  ];

  if (project.links.length > 0) {
    for (const link of project.links) {
      lines.push(`• ${link.label}: ${link.href}`);
    }
  } else {
    lines.push(`• ${copy.projects.noLinks}`);
  }

  return {
    text: lines.join("\n"),
    replyMarkup: projectKeyboard(locale, project, clamped, projects.length),
  };
}

export function projectsView(locale: LocaleCode, pageIndex = 0): ViewContent {
  const view = projectViewAt(locale, pageIndex);
  if (!view) {
    const copy = t(locale);
    return {
      text: copy.projects.empty,
      replyMarkup: mainMenuKeyboard(locale),
    };
  }
  return view;
}

export function projectBySlugView(
  locale: LocaleCode,
  slug: string,
): ViewContent | null {
  const knowledge = getPortfolioKnowledge();
  const index = knowledge.projects.findIndex((item) => item.slug === slug);
  if (index < 0) return null;
  return projectViewAt(locale, index);
}

export function servicesView(locale: LocaleCode): ViewContent {
  const copy = t(locale);
  const lines: string[] = [copy.services.title, "", copy.services.intro, ""];
  copy.services.items.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.title}`);
    lines.push(`   ${item.description}`);
  });
  lines.push("", copy.services.cta);
  return { text: lines.join("\n"), replyMarkup: servicesKeyboard(locale) };
}

export function credentialsView(locale: LocaleCode): ViewContent {
  const copy = t(locale);
  const knowledge = getPortfolioKnowledge();
  const total = knowledge.credentialSummary.total;
  const topCredentials = knowledge.credentials
    .filter((credential) => credential.featuredInPillar && !credential.archived)
    .slice(0, 5);

  const lines: string[] = [
    copy.credentials.title,
    "",
    copy.credentials.academicTitle,
    copy.credentials.academicBody,
    "",
    copy.credentials.insaTitle,
    copy.credentials.insaBody,
    "",
    formatMessage(copy.credentials.certsTitle, { total }),
  ];
  for (const credential of topCredentials) {
    lines.push(
      `• ${credential.title} — ${credential.issuer} (${credential.issueDate})`,
    );
  }
  return {
    text: lines.join("\n"),
    replyMarkup: credentialsKeyboard(locale),
  };
}

export function contactView(locale: LocaleCode): ViewContent {
  const copy = t(locale);
  const knowledge = getPortfolioKnowledge();
  const hrefFor = (id: string, fallback: string): string =>
    knowledge.contact.links.find((link) => link.id === id)?.href ?? fallback;

  const telegramUrl = knowledge.contact.telegram || "https://t.me/ashakimo";
  const websiteUrl = knowledge.contact.website || MINI_APP_URL;
  const githubUrl = hrefFor("github", "https://github.com/real1editor");
  const linkedinUrl = hrefFor(
    "linkedin",
    "https://www.linkedin.com/in/abdrezak-shemsedin",
  );
  const credlyUrl = hrefFor(
    "credly",
    "https://www.credly.com/users/abdrezak-shemsedin",
  );

  const lines: string[] = [
    copy.contact.title,
    "",
    copy.contact.intro,
    "",
    `• ${copy.contact.telegramLabel}: @ashakimo — ${telegramUrl}`,
    `• ${copy.contact.websiteLabel}: ${websiteUrl}`,
    `• ${copy.contact.githubLabel}: real1editor — ${githubUrl}`,
    `• ${copy.contact.linkedinLabel}: ${linkedinUrl}`,
    `• ${copy.contact.credlyLabel}: ${credlyUrl}`,
  ];
  return { text: lines.join("\n"), replyMarkup: contactKeyboard(locale) };
}

export function languageView(locale: LocaleCode): ViewContent {
  const copy = t(locale);
  return {
    text: copy.language.pick,
    replyMarkup: languageKeyboard(locale),
  };
}

export function languageUpdatedView(locale: LocaleCode): ViewContent {
  const copy = t(locale);
  return {
    text: copy.language.updated,
    replyMarkup: mainMenuKeyboard(locale),
  };
}

export function leadCategoryView(locale: LocaleCode): ViewContent {
  const copy = t(locale);
  return {
    text: `${copy.lead.title}\n\n${copy.lead.chooseCategory}`,
    replyMarkup: leadCategoryKeyboard(locale),
  };
}

export function leadScopeView(
  locale: LocaleCode,
  category: LeadServiceCategory,
): ViewContent {
  const copy = t(locale);
  const selected = formatMessage(copy.lead.selected, {
    category: categoryLabel(copy, category),
  });
  return {
    text: `${selected}\n\n${copy.lead.askScope}`,
    replyMarkup: leadCancelKeyboard(locale),
  };
}

export function leadContactView(
  locale: LocaleCode,
  category: LeadServiceCategory,
  scope: string,
  username?: string,
): ViewContent {
  const copy = t(locale);
  const lines = [
    copy.lead.title,
    "",
    formatMessage(copy.lead.selected, {
      category: categoryLabel(copy, category),
    }),
    `${copy.lead.scopeLabel}: ${truncate(scope, 160)}`,
    "",
    copy.lead.askContact,
  ];
  return {
    text: lines.join("\n"),
    replyMarkup: leadContactKeyboard(locale, username),
  };
}

export function completedName(
  locale: LocaleCode,
  firstName?: string,
): string {
  return firstName?.trim() || greetingFallback(locale);
}
