/**
 * Pure view builders for the in-chat portfolio explorer: text + inline keyboard.
 * Keeping these pure makes command and callback handlers thin and testable.
 */

import type { TelegramReplyMarkup } from "./client";
import { WEBSITE_URL, escapeHtml, telegramMiniAppUrl } from "./config";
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
import {
  isVerifiedPortfolioHref,
  linkifyTelegramHtml,
  type LinkifyTelegramHtmlOptions,
} from "./linkifier";
import type { LeadServiceCategory } from "./session";
import { pairedInlineKeyboard, type TelegramInlineButton } from "./ui";

export interface ViewContent {
  text: string;
  replyMarkup: TelegramReplyMarkup;
}

/** Options forwarded to the dynamic registry linkifier for view texts. */
export interface ViewHtmlOptions extends LinkifyTelegramHtmlOptions {}

/**
 * Render a view's plain-text lines as Telegram HTML: static copy is escaped
 * with `escapeHtml()`, then verified portfolio entities (project names,
 * credential titles, handles, email, phone) become clean
 * `<a href="...">Label</a>` links via `linkifyTelegramHtml()`.
 */
function renderViewText(text: string, options: ViewHtmlOptions = {}): string {
  return linkifyTelegramHtml(escapeHtml(text), options);
}

/**
 * Escape a verified destination and label into a clean Telegram HTML anchor.
 * Used by views that display explicit link destinations (project links and
 * contact/social rows) instead of dumping raw URLs or Markdown-style brackets.
 */
function htmlAnchor(href: string, label: string): string {
  const safeHref = href
    .trim()
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return `<a href="${safeHref}">${escapeHtml(label)}</a>`;
}

/**
 * Build view text from a mix of plain strings (escaped) and trusted HTML
 * fragments (already escaped anchors), then run the dynamic linkifier over the
 * result. `linkifyTelegramHtml()` protects existing anchors, so no nested <a>.
 */
function renderViewSegments(
  segments: Array<string | { html: string }>,
  options: ViewHtmlOptions = {},
): string {
  const html = segments
    .map((segment) =>
      typeof segment === "string" ? escapeHtml(segment) : segment.html,
    )
    .join("\n");
  return linkifyTelegramHtml(html, options);
}

/**
 * Views may point to the portfolio website/Mini App even though those URLs are
 * not always present as a contact link in the dynamic registry.
 */
function isTrustedViewHref(href: string): boolean {
  const clean = href.trim();
  return (
    isVerifiedPortfolioHref(clean) ||
    /^https:\/\/abdrezak-shemsedin\.vercel\.app(?:\/|$)/i.test(clean) ||
    /^https:\/\/t\.me\/ashakimoBot\/abdrezak(?:\?|$)/i.test(clean)
  );
}

function viewAnchorOrText(href: string, label: string): string | { html: string } {
  return isTrustedViewHref(href)
    ? { html: htmlAnchor(href, label) }
    : escapeHtml(label);
}

type InlineKeyboardButton = TelegramInlineButton;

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
  return pairedInlineKeyboard([
    { text: copy.buttons.sevenPillars, callback_data: "nav:pillars" },
    { text: copy.buttons.featuredProjects, callback_data: "nav:projects" },
    { text: copy.buttons.credentials, callback_data: "nav:credentials" },
    { text: copy.buttons.digitalServices, callback_data: "nav:services" },
    { text: copy.buttons.hire, callback_data: "nav:hire" },
    { text: copy.buttons.language, callback_data: "nav:language" },
    {
      text: copy.buttons.openMiniApp,
      url: telegramMiniAppUrl(),
    },
    { text: copy.buttons.mainMenu, callback_data: "nav:home" },
  ]);
}

export function languageKeyboard(locale: LocaleCode): TelegramReplyMarkup {
  const copy = t(locale);
  const options = LANGUAGE_OPTIONS.map((option) => ({
    text: option.label,
    callback_data: `lang:${option.code}`,
  }));
  return pairedInlineKeyboard([
    ...options,
    { text: copy.buttons.mainMenu, callback_data: "nav:home" },
  ]);
}

export function pillarsKeyboard(locale: LocaleCode): TelegramReplyMarkup {
  const copy = t(locale);
  const buttons: InlineKeyboardButton[] = sortedPillars().map((pillar) => ({
    text: `${pillar.order}. ${truncate(pillar.title, 52)}`,
    callback_data: `pillar:${pillar.id}`,
  }));
  buttons.push({ text: copy.buttons.mainMenu, callback_data: "nav:home" });
  return pairedInlineKeyboard(buttons);
}

function pillarDetailKeyboard(
  locale: LocaleCode,
  pillar: PortfolioPillarKnowledge,
): TelegramReplyMarkup {
  const copy = t(locale);
  const knowledge = getPortfolioKnowledge();
  const buttons: InlineKeyboardButton[] = [];
  for (const slug of pillar.projectSlugs) {
    const project = knowledge.projects.find((item) => item.slug === slug);
    if (!project) continue;
    buttons.push({
      text: truncate(`📂 ${project.title}`, 56),
      callback_data: `prj:s:${project.slug}`,
    });
  }
  buttons.push(
    { text: copy.buttons.backToPillars, callback_data: "nav:pillars" },
    { text: copy.buttons.mainMenu, callback_data: "nav:home" },
  );
  return pairedInlineKeyboard(buttons);
}

function projectKeyboard(
  locale: LocaleCode,
  project: PortfolioProjectKnowledge,
  index: number,
  total: number,
): TelegramReplyMarkup {
  const copy = t(locale);
  const buttons: InlineKeyboardButton[] = [];

  if (project.links.length > 0) {
    for (const link of project.links.slice(0, 4)) {
      buttons.push({
        text: truncate(`🔗 ${link.label}`, 40),
        url: link.href,
      });
    }
  }

  if (index > 0) {
    buttons.push({
      text: copy.buttons.previous,
      callback_data: `prj:page:${index - 1}`,
    });
  }
  if (index < total - 1) {
    buttons.push({
      text: copy.buttons.next,
      callback_data: `prj:page:${index + 1}`,
    });
  }

  buttons.push(
    { text: copy.buttons.backToPillars, callback_data: "nav:pillars" },
    { text: copy.buttons.mainMenu, callback_data: "nav:home" },
  );

  // Keep pagination aligned: Previous (when present) sits directly left of
  // Next, and Next always lands in the right-hand slot of its row.
  const prevIndex = buttons.findIndex(
    (button) => button.callback_data === `prj:page:${index - 1}`,
  );
  const nextIndex = buttons.findIndex(
    (button) => button.callback_data === `prj:page:${index + 1}`,
  );
  if (nextIndex >= 0) {
    if (prevIndex >= 0) {
      if (prevIndex % 2 === 1 && prevIndex > 0) {
        const [moved] = buttons.splice(prevIndex - 1, 1);
        const shiftedNext = buttons.findIndex(
          (button) => button.callback_data === `prj:page:${index + 1}`,
        );
        buttons.splice(shiftedNext + 1, 0, moved);
      }
    } else if (nextIndex % 2 === 0 && nextIndex + 1 < buttons.length) {
      [buttons[nextIndex], buttons[nextIndex + 1]] = [
        buttons[nextIndex + 1],
        buttons[nextIndex],
      ];
    }
  }

  return pairedInlineKeyboard(buttons);
}

export function servicesKeyboard(locale: LocaleCode): TelegramReplyMarkup {
  const copy = t(locale);
  return pairedInlineKeyboard([
    { text: copy.buttons.hire, callback_data: "nav:hire" },
    { text: copy.buttons.mainMenu, callback_data: "nav:home" },
  ]);
}

export function credentialsKeyboard(locale: LocaleCode): TelegramReplyMarkup {
  const copy = t(locale);
  const knowledge = getPortfolioKnowledge();
  return pairedInlineKeyboard([
    {
      text: copy.buttons.viewResume,
      url: `${knowledge.contact.website}/resume`,
    },
    { text: copy.buttons.hire, callback_data: "nav:hire" },
    { text: copy.buttons.mainMenu, callback_data: "nav:home" },
  ]);
}

export function contactKeyboard(locale: LocaleCode): TelegramReplyMarkup {
  const copy = t(locale);
  const knowledge = getPortfolioKnowledge();
  const hrefFor = (id: string, fallback: string): string =>
    knowledge.contact.links.find((link) => link.id === id)?.href ?? fallback;

  const telegramUrl =
    knowledge.contact.telegram || "https://t.me/ashakimo";
  const websiteUrl = knowledge.contact.website || WEBSITE_URL;
  const githubUrl = hrefFor("github", "https://github.com/real1editor");
  const linkedinUrl = hrefFor(
    "linkedin",
    "https://www.linkedin.com/in/abdrezak-shemsedin",
  );
  const credlyUrl = hrefFor(
    "credly",
    "https://www.credly.com/users/abdrezak-shemsedin",
  );

  return pairedInlineKeyboard([
    { text: "💬 @ashakimo", url: telegramUrl },
    { text: `🌐 ${copy.contact.websiteLabel}`, url: websiteUrl },
    { text: "💻 GitHub · real1editor", url: githubUrl },
    { text: "🔗 LinkedIn", url: linkedinUrl },
    { text: "🏅 Credly", url: credlyUrl },
    { text: copy.buttons.hire, callback_data: "nav:hire" },
    { text: copy.buttons.mainMenu, callback_data: "nav:home" },
  ]);
}

export function leadCategoryKeyboard(locale: LocaleCode): TelegramReplyMarkup {
  const copy = t(locale);
  const button = (category: LeadServiceCategory): InlineKeyboardButton => ({
    text: copy.lead.categories[category],
    callback_data: `lead:cat:${category}`,
  });
  return pairedInlineKeyboard([
    button("web"),
    button("ai"),
    button("network"),
    button("creative"),
    button("other"),
    { text: copy.lead.cancelButton, callback_data: "lead:cancel" },
  ]);
}

export function leadContactKeyboard(
  locale: LocaleCode,
  username?: string,
): TelegramReplyMarkup {
  const copy = t(locale);
  const buttons: InlineKeyboardButton[] = [];
  if (username) {
    buttons.push({
      text: formatMessage(copy.lead.useUsername, { username }),
      callback_data: "lead:useusername",
    });
  }
  buttons.push({ text: copy.lead.cancelButton, callback_data: "lead:cancel" });
  return pairedInlineKeyboard(buttons);
}

export function leadCancelKeyboard(locale: LocaleCode): TelegramReplyMarkup {
  const copy = t(locale);
  return pairedInlineKeyboard([
    { text: copy.lead.cancelButton, callback_data: "lead:cancel" },
  ]);
}

/* --------------------------------- Views ---------------------------------- */

export function welcomeView(
  locale: LocaleCode,
  firstName?: string,
  options: ViewHtmlOptions = {},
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
    text: renderViewText(
      `${greeting}\n\n${intro}\n\n${copy.welcome.body}`,
      options,
    ),
    replyMarkup: mainMenuKeyboard(locale),
  };
}

export function pillarsView(locale: LocaleCode, options: ViewHtmlOptions = {}): ViewContent {
  const copy = t(locale);
  const pillars = sortedPillars();
  const lines: string[] = [copy.pillars.title, "", copy.pillars.intro, ""];
  for (const pillar of pillars) {
    lines.push(`${pillar.order}. ${pillar.title}`);
    lines.push(`   ${pillar.tagline}`);
  }
  return {
    text: renderViewText(lines.join("\n"), options),
    replyMarkup: pillarsKeyboard(locale),
  };
}

export function pillarDetailView(
  locale: LocaleCode,
  pillarId: string,
  options: ViewHtmlOptions = {},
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
    text: renderViewText(lines.join("\n"), options),
    replyMarkup: pillarDetailKeyboard(locale, pillar),
  };
}

function projectViewAt(
  locale: LocaleCode,
  index: number,
  options: ViewHtmlOptions = {},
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

  const lines: Array<string | { html: string }> = [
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
      // Render verified link destinations as clean inline <a> anchors;
      // raw URLs and [Label](url) text are never dumped into view text.
      const content = viewAnchorOrText(link.href, link.label);
      lines.push(
        typeof content === "string"
          ? `• ${content}`
          : { html: `• ${content.html}` },
      );
    }
  } else {
    lines.push(`• ${copy.projects.noLinks}`);
  }

  return {
    text: renderViewSegments(lines, options),
    replyMarkup: projectKeyboard(locale, project, clamped, projects.length),
  };
}

export function projectsView(
  locale: LocaleCode,
  pageIndex = 0,
  options: ViewHtmlOptions = {},
): ViewContent {
  const view = projectViewAt(locale, pageIndex, options);
  if (!view) {
    const copy = t(locale);
    return {
      text: renderViewText(copy.projects.empty, options),
      replyMarkup: mainMenuKeyboard(locale),
    };
  }
  return view;
}

export function projectBySlugView(
  locale: LocaleCode,
  slug: string,
  options: ViewHtmlOptions = {},
): ViewContent | null {
  const knowledge = getPortfolioKnowledge();
  const index = knowledge.projects.findIndex((item) => item.slug === slug);
  if (index < 0) return null;
  return projectViewAt(locale, index, options);
}

export function servicesView(
  locale: LocaleCode,
  options: ViewHtmlOptions = {},
): ViewContent {
  const copy = t(locale);
  const lines: string[] = [copy.services.title, "", copy.services.intro, ""];
  copy.services.items.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.title}`);
    lines.push(`   ${item.description}`);
  });
  lines.push("", copy.services.cta);
  return { text: renderViewText(lines.join("\n"), options), replyMarkup: servicesKeyboard(locale) };
}

export function credentialsView(
  locale: LocaleCode,
  options: ViewHtmlOptions = {},
): ViewContent {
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
    text: renderViewText(lines.join("\n"), options),
    replyMarkup: credentialsKeyboard(locale),
  };
}

export function contactView(
  locale: LocaleCode,
  options: ViewHtmlOptions = {},
): ViewContent {
  const copy = t(locale);
  const knowledge = getPortfolioKnowledge();
  const hrefFor = (id: string, fallback: string): string =>
    knowledge.contact.links.find((link) => link.id === id)?.href ?? fallback;

  const telegramUrl = knowledge.contact.telegram || "https://t.me/ashakimo";
  const websiteUrl = knowledge.contact.website || WEBSITE_URL;
  const githubUrl = hrefFor("github", "https://github.com/real1editor");
  const linkedinUrl = hrefFor(
    "linkedin",
    "https://www.linkedin.com/in/abdrezak-shemsedin",
  );
  const credlyUrl = hrefFor(
    "credly",
    "https://www.credly.com/users/abdrezak-shemsedin",
  );

  const telegramHandle =
    knowledge.identity.handles.official.handle || "@ashakimo";
  const githubHandle =
    knowledge.identity.handles.videoAndCode.handle || "real1editor";

  const lines: Array<string | { html: string }> = [
    copy.contact.title,
    "",
    copy.contact.intro,
    "",
    {
      html: `• ${escapeHtml(copy.contact.telegramLabel)}: ${htmlAnchor(telegramUrl, telegramHandle)}`,
    },
    {
      html: `• ${escapeHtml(copy.contact.websiteLabel)}: ${htmlAnchor(websiteUrl, websiteUrl.replace(/^https?:\/\//i, ""))}`,
    },
    {
      html: `• ${escapeHtml(copy.contact.githubLabel)}: ${htmlAnchor(githubUrl, githubHandle)}`,
    },
    {
      html: `• ${escapeHtml(copy.contact.linkedinLabel)}: ${htmlAnchor(linkedinUrl, linkedinUrl.replace(/^https?:\/\/(?:www\.)?/i, ""))}`,
    },
    {
      html: `• ${escapeHtml(copy.contact.credlyLabel)}: ${htmlAnchor(credlyUrl, credlyUrl.replace(/^https?:\/\/(?:www\.)?/i, ""))}`,
    },
  ];
  return {
    text: renderViewSegments(lines, options),
    replyMarkup: contactKeyboard(locale),
  };
}

export function languageView(locale: LocaleCode, options: ViewHtmlOptions = {}): ViewContent {
  const copy = t(locale);
  return {
    text: renderViewText(copy.language.pick, options),
    replyMarkup: languageKeyboard(locale),
  };
}

export function languageUpdatedView(
  locale: LocaleCode,
  options: ViewHtmlOptions = {},
): ViewContent {
  const copy = t(locale);
  return {
    text: renderViewText(copy.language.updated, options),
    replyMarkup: mainMenuKeyboard(locale),
  };
}

export function leadCategoryView(
  locale: LocaleCode,
  options: ViewHtmlOptions = {},
): ViewContent {
  const copy = t(locale);
  return {
    text: renderViewText(`${copy.lead.title}\n\n${copy.lead.chooseCategory}`, options),
    replyMarkup: leadCategoryKeyboard(locale),
  };
}

export function leadScopeView(
  locale: LocaleCode,
  category: LeadServiceCategory,
  options: ViewHtmlOptions = {},
): ViewContent {
  const copy = t(locale);
  const selected = formatMessage(copy.lead.selected, {
    category: categoryLabel(copy, category),
  });
  return {
    text: renderViewText(`${selected}\n\n${copy.lead.askScope}`, options),
    replyMarkup: leadCancelKeyboard(locale),
  };
}

export function leadContactView(
  locale: LocaleCode,
  category: LeadServiceCategory,
  scope: string,
  username?: string,
  options: ViewHtmlOptions = {},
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
    text: renderViewText(lines.join("\n"), options),
    replyMarkup: leadContactKeyboard(locale, username),
  };
}

export function completedName(
  locale: LocaleCode,
  firstName?: string,
): string {
  return firstName?.trim() || greetingFallback(locale);
}
