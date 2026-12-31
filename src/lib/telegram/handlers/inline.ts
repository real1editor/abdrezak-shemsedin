/**
 * Global Telegram inline-query handler.
 *
 * Dynamically searches the live portfolio knowledge snapshot across all
 * pillars, projects, digital services, credentials, and the quick contact card.
 * Empty queries surface top featured cards. Every result carries rich HTML
 * content plus an inline keyboard with the shared portfolio Mini App link.
 */

import { callTelegram, type TelegramInlineQueryResult } from "../client";
import {
  escapeHtml,
  telegramMiniAppUrl,
} from "../config";
import {
  detectLocaleFromTelegram,
  t,
  type LocaleCode,
} from "../i18n";
import { getPortfolioKnowledge } from "../portfolio-knowledge";
import { pairedInlineKeyboard, type TelegramInlineQuery } from "../ui";

const MAX_RESULTS = 20;
const BOT_URL = "https://t.me/ashakimoBot";

interface SearchEntry {
  id: string;
  title: string;
  description: string;
  keywords: string[];
  searchText: string;
  messageHtml: string;
  projectSlug?: string;
  featured?: boolean;
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1)}…`;
}

function htmlLink(url: string, label: string): string {
  return `<a href="${escapeHtml(url)}">${escapeHtml(label)}</a>`;
}

function sanitizeResultId(id: string): string {
  const clean = id.replace(/[^A-Za-z0-9_-]/g, "-");
  return clean.slice(0, 64) || "result";
}

function inlineKeyboard(locale: LocaleCode, deepLink: string) {
  const copy = t(locale);
  return pairedInlineKeyboard([
    { text: copy.buttons.openMiniApp, url: deepLink },
    { text: copy.buttons.mainMenu, callback_data: "nav:home" },
  ]);
}

function buildSearchEntries(): SearchEntry[] {
  const knowledge = getPortfolioKnowledge();
  const entries: SearchEntry[] = [];
  const { identity, contact } = knowledge;
  const telegramProfileUrl = contact.telegram || "https://t.me/ashakimo";

  /* ------------------------------ Profile card ----------------------------- */
  const profileHtml = [
    `<b>About me — ${htmlLink(telegramProfileUrl, identity.fullName)}</b>`,
    escapeHtml(identity.headline),
    "",
    escapeHtml(identity.bio),
    "",
    `📍 <b>Location:</b> ${escapeHtml(identity.location)}`,
    `✅ <b>Availability:</b> ${escapeHtml(identity.availability)}`,
    `🎓 <b>Education:</b> ${escapeHtml(identity.education.summary)}`,
    `🛡 <b>INSA:</b> ${escapeHtml(identity.insa.clarification)}`,
    "",
    `🌐 <b>Website:</b> ${htmlLink(contact.website, "my website")}`,
    `💬 <b>Official hub:</b> @ashakimo — digital services &amp; engineering`,
    `🎬 <b>real1editor:</b> video editing / code repositories only`,
  ].join("\n");

  entries.push({
    id: "profile-overview",
    title: `Profile Overview — ${identity.fullName}`,
    description: truncate(
      `${identity.shortHeadline || identity.headline} · ${identity.education.summary}`,
      120,
    ),
    keywords: [
      ...identity.aliases,
      "profile",
      "overview",
      "about",
      "bio",
      "who is",
      "abdrezak",
      "ashakimo",
      "ece",
      "computer engineering",
      "wolaita sodo",
      "insa",
      "education",
    ],
    searchText: "",
    messageHtml: profileHtml,
    featured: true,
  });

  /* ------------------------------ Services -------------------------------- */
  const servicesHtml = [
    `<b>💼 Digital Services — ${htmlLink(telegramProfileUrl, identity.displayName)}</b>`,
    "",
    ...knowledge.services.map(
      (service, index) =>
        `${index + 1}. <b>${escapeHtml(service.title)}</b>\n${escapeHtml(service.description)}`,
    ),
    "",
    `Request a service in chat: ${htmlLink(BOT_URL, "my bot")} (send /hire)`,
    `Official hub: @ashakimo · ${htmlLink(contact.website, "my website")}`,
  ].join("\n");

  entries.push({
    id: "digital-services",
    title: `Digital Services — ${identity.displayName}`,
    description: truncate(
      knowledge.services.map((service) => service.title).join(" · ") ||
        "My digital services & engineering",
      120,
    ),
    keywords: [
      "services",
      "digital services",
      "hire",
      "request",
      "work with",
      "freelance",
      "what can you build",
      "what do you build",
      ...knowledge.services.flatMap((service) => service.title.split(/\s+/)),
    ],
    searchText: "",
    messageHtml: servicesHtml,
    featured: true,
  });

  knowledge.services.forEach((service, index) => {
    entries.push({
      id: `service-${index}`,
      title: service.title,
      description: truncate(service.description, 120),
      keywords: ["service", "services", "hire", "request", ...service.title.split(/\s+/)],
      searchText: "",
      messageHtml: [
        `<b>💼 ${escapeHtml(service.title)}</b>`,
        "",
        escapeHtml(service.description),
        "",
        `I'm ${htmlLink(telegramProfileUrl, identity.displayName)} — I provide digital services & engineering.`,
        `Request this service in chat: ${htmlLink(BOT_URL, "my bot")} (send /hire)`,
      ].join("\n"),
    });
  });

  /* ------------------------------- Projects ------------------------------- */
  for (const project of knowledge.projects) {
    const pillarTitles = project.pillars
      .map((pillarId) => knowledge.pillars.find((p) => p.id === pillarId)?.title)
      .filter((title): title is string => Boolean(title));
    const linkLines = project.links.map(
      (link) => `• ${escapeHtml(link.label)}: ${htmlLink(link.href, link.label)}`,
    );
    const htmlLines = [
      `<b>${escapeHtml(project.title)}</b>`,
      escapeHtml(
        [project.category, project.year, project.status]
          .filter(Boolean)
          .join(" · "),
      ),
      "",
      escapeHtml(project.summary),
    ];
    if (project.problem) {
      htmlLines.push("", `<b>Problem:</b> ${escapeHtml(project.problem)}`);
    }
    if (project.solution) {
      htmlLines.push(`<b>Solution:</b> ${escapeHtml(project.solution)}`);
    }
    if (project.stack.length > 0) {
      htmlLines.push("", `<b>Stack:</b> ${escapeHtml(project.stack.join(", "))}`);
    }
    if (pillarTitles.length > 0) {
      htmlLines.push(`<b>Pillars:</b> ${escapeHtml(pillarTitles.join(", "))}`);
    }
    if (linkLines.length > 0) {
      htmlLines.push("", "<b>Links:</b>", ...linkLines);
    }
    entries.push({
      id: `project-${project.slug}`,
      title: project.title,
      description: truncate(project.summary, 120),
      keywords: [
        "project",
        "projects",
        project.slug,
        project.category,
        ...project.aliases,
        ...project.stack,
        ...project.pillars,
        ...pillarTitles,
      ],
      searchText: "",
      messageHtml: htmlLines.join("\n"),
      projectSlug: project.slug,
    });
  }

  /* -------------------------------- Pillars ------------------------------- */
  for (const pillar of knowledge.pillars) {
    const html = [
      `<b>${pillar.order}. ${escapeHtml(pillar.title)}</b>`,
      escapeHtml(pillar.tagline),
      "",
      escapeHtml(pillar.description),
      "",
      `🎯 <b>Focus:</b> ${escapeHtml(pillar.focus)}`,
      pillar.specializations.length > 0
        ? `🔖 <b>Specializations:</b> ${escapeHtml(pillar.specializations.join(" · "))}`
        : "",
      "",
      "<b>Key skills:</b>",
      ...pillar.coreCompetencies.map((skill) => `• ${escapeHtml(skill)}`),
      ...pillar.subSkills.map((skill) => `• ${escapeHtml(skill)}`),
      "",
      `🌐 ${htmlLink(`${contact.website}${pillar.route}`, "my website")}`,
    ]
      .filter(Boolean)
      .join("\n");

    entries.push({
      id: `pillar-${pillar.id}`,
      title: pillar.title,
      description: truncate(`${pillar.tagline} — ${pillar.focus}`, 120),
      keywords: [
        "pillar",
        "pillars",
        pillar.id,
        pillar.shortTitle,
        pillar.focus,
        ...pillar.aliases,
        ...pillar.specializations,
        ...pillar.coreCompetencies,
        ...pillar.subSkills,
      ],
      searchText: "",
      messageHtml: html,
    });
  }

  /* ------------------------------ Credentials ----------------------------- */
  for (const credential of knowledge.credentials) {
    const lines = [
      `<b>🎓 ${escapeHtml(credential.title)}</b>`,
      `Issuer: ${escapeHtml(credential.issuer)}`,
      `Issued: ${escapeHtml(credential.issueDate)}`,
    ];
    if (credential.credentialId) {
      lines.push(`Credential ID: <code>${escapeHtml(credential.credentialId)}</code>`);
    }
    if (credential.verificationUrl) {
      lines.push(
        `Verify: ${escapeHtml(credential.verificationLabel || "Verification link")} — ${htmlLink(credential.verificationUrl, "verification link")}`,
      );
    }
    if (credential.archived) lines.push("Status: Vault / archived");
    entries.push({
      id: `credential-${credential.id}`,
      title: credential.title,
      description: truncate(
        `${credential.issuer} · ${credential.issueDate}`,
        120,
      ),
      keywords: [
        "credential",
        "credentials",
        "certificate",
        "certification",
        credential.issuer,
        credential.id,
        ...credential.skills,
        ...credential.pillarTags,
      ],
      searchText: "",
      messageHtml: lines.join("\n"),
    });
  }

  /* ------------------------------ Contact card ---------------------------- */
  const contactLinks = contact.links
    .map(
      (link) =>
        `• ${escapeHtml(link.label)}: ${htmlLink(link.href, link.label)}`,
    )
    .join("\n");
  const contactHtml = [
    `<b>📬 Contact me — ${htmlLink(telegramProfileUrl, identity.fullName)}</b>`,
    "",
    `💬 <b>Official Telegram:</b> @ashakimo — ${htmlLink(contact.telegram, "my Telegram")}`,
    `🤖 <b>Official bot:</b> @ashakimoBot`,
    `📧 <b>Email:</b> ${escapeHtml(contact.primaryEmail)}`,
    `🌐 <b>Website:</b> ${htmlLink(contact.website, "my website")}`,
    "",
    "<b>Links:</b>",
    contactLinks,
  ].join("\n");

  entries.push({
    id: "contact-card",
    title: `Contact Card — ${identity.displayName}`,
    description: truncate(
      `Official hub: ${identity.displayName} · ${contact.primaryEmail} · ${contact.website}`,
      120,
    ),
    keywords: [
      "contact",
      "email",
      "telegram",
      "reach",
      "linkedin",
      "github",
      "credly",
      "website",
      "upwork",
      ...contact.links.flatMap((link) => [link.label, link.id, link.handle]),
    ],
    searchText: "",
    messageHtml: contactHtml,
  });

  for (const entry of entries) {
    const relatedProject = entry.projectSlug
      ? knowledge.projects.find((project) => project.slug === entry.projectSlug)
      : undefined;
    entry.searchText = [
      entry.title,
      entry.description,
      ...entry.keywords,
      relatedProject?.problem ?? "",
      relatedProject?.solution ?? "",
      ...(relatedProject?.architecture ?? []),
      ...(relatedProject?.impact ?? []),
    ]
      .join(" ")
      .toLowerCase();
  }

  return entries;
}

function buildFeaturedEntries(entries: SearchEntry[]): SearchEntry[] {
  const knowledge = getPortfolioKnowledge();
  const topProjects = knowledge.projects
    .slice()
    .sort((a, b) => Number(b.featured) - Number(a.featured))
    .slice(0, 5);
  const topProjectsHtml = [
    `<b>🚀 My Top Projects — ${htmlLink(knowledge.contact.telegram, knowledge.identity.fullName)}</b>`,
    "",
    ...topProjects.map(
      (project, index) =>
        `${index + 1}. <b>${escapeHtml(project.title)}</b>\n${escapeHtml(truncate(project.summary, 180))}`,
    ),
    "",
    `Explore all ${knowledge.projects.length} projects: ${htmlLink(telegramMiniAppUrl(), "my mini app")}`,
  ].join("\n");

  const topProjectsEntry: SearchEntry = {
    id: "top-projects",
    title: "Top Projects — Abdrezak Shemsedin",
    description: truncate(
      topProjects.map((project) => project.title).join(" · "),
      120,
    ),
    keywords: ["top projects", "featured", "projects"],
    searchText: "",
    messageHtml: topProjectsHtml,
    featured: true,
  };

  const miniAppEntry: SearchEntry = {
    id: "open-mini-app",
    title: "Open Mini App — Portfolio & Digital Services",
    description:
      "Launch the interactive portfolio Mini App: 7 pillars, projects, credentials, and services.",
    keywords: ["mini app", "open", "portfolio", "website"],
    searchText: "",
    messageHtml: [
      `<b>📱 My Portfolio Mini App — ${htmlLink(knowledge.contact.telegram, knowledge.identity.fullName)}</b>`,
      "",
      escapeHtml(knowledge.identity.headline),
      "",
      `Open the Mini App: ${htmlLink(telegramMiniAppUrl(), "my mini app")}`,
      `Ask me in chat: ${htmlLink(BOT_URL, "my bot")}`,
    ].join("\n"),
    featured: true,
  };

  const byId = (id: string) => entries.find((entry) => entry.id === id);
  const featuredIds = [
    "profile-overview",
    "digital-services",
    "top-projects",
    "open-mini-app",
  ];
  const featured: SearchEntry[] = [];
  for (const id of featuredIds) {
    if (id === "top-projects") featured.push(topProjectsEntry);
    else if (id === "open-mini-app") featured.push(miniAppEntry);
    else {
      const found = byId(id);
      if (found) featured.push(found);
    }
  }
  return featured;
}

function scoreEntry(entry: SearchEntry, rawQuery: string, tokens: string[]): number {
  const title = entry.title.toLowerCase();
  let score = 0;
  if (title === rawQuery) score += 120;
  else if (title.includes(rawQuery)) score += 55;
  else if (entry.searchText.includes(rawQuery)) score += 18;

  let matchedTokens = 0;
  for (const token of tokens) {
    let tokenScore = 0;
    if (title.includes(token)) tokenScore = 14;
    else if (entry.keywords.some((keyword) => keyword.toLowerCase().includes(token))) {
      tokenScore = 9;
    } else if (entry.searchText.includes(token)) {
      tokenScore = 3;
    }
    if (tokenScore > 0) {
      matchedTokens += 1;
      score += tokenScore;
    }
  }

  // Multi-word queries should mostly match all tokens.
  if (tokens.length > 1 && matchedTokens === 0) return 0;
  if (tokens.length > 1 && matchedTokens < tokens.length) {
    score = Math.max(0, score - (tokens.length - matchedTokens) * 5);
  }
  return score;
}

function toInlineResult(
  entry: SearchEntry,
  locale: LocaleCode,
): TelegramInlineQueryResult {
  const deepLink = telegramMiniAppUrl();
  return {
    type: "article",
    id: sanitizeResultId(entry.id),
    title: truncate(entry.title, 80),
    description: truncate(entry.description, 120),
    input_message_content: {
      message_text: entry.messageHtml.slice(0, 4000),
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
    },
    reply_markup: inlineKeyboard(locale, deepLink),
  };
}

export function buildInlineQueryResults(
  query: string,
  locale: LocaleCode = "en",
): TelegramInlineQueryResult[] {
  const entries = buildSearchEntries();
  const normalized = query.trim().toLowerCase();

  if (!normalized) {
    return buildFeaturedEntries(entries).map((entry) =>
      toInlineResult(entry, locale),
    );
  }

  const tokens = normalized
    .split(/[\s,]+/)
    .map((token) => token.replace(/^[^\p{L}\p{N}@#._-]+|[^\p{L}\p{N}@#._-]+$/gu, ""))
    .filter(Boolean);
  const uniqueTokens = [...new Set(tokens)];

  const ranked = entries
    .map((entry) => ({
      entry,
      score: scoreEntry(entry, normalized, uniqueTokens),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.entry.title.localeCompare(b.entry.title);
    })
    .slice(0, MAX_RESULTS)
    .map((item) => item.entry);

  if (ranked.length === 0) {
    const profile = entries.find((entry) => entry.id === "profile-overview");
    const contact = entries.find((entry) => entry.id === "contact-card");
    return [profile, contact]
      .filter((entry): entry is SearchEntry => Boolean(entry))
      .map((entry) => toInlineResult(entry, locale));
  }

  return ranked.map((entry) => toInlineResult(entry, locale));
}

export async function handleInlineQuery(
  inlineQuery: TelegramInlineQuery,
): Promise<void> {
  const query = typeof inlineQuery.query === "string" ? inlineQuery.query : "";
  const locale = detectLocaleFromTelegram(
    inlineQuery.from?.language_code ?? null,
  );
  const results = buildInlineQueryResults(query, locale);
  await callTelegram("answerInlineQuery", {
    inline_query_id: inlineQuery.id,
    results,
    cache_time: 60,
    is_personal: false,
  });
}
