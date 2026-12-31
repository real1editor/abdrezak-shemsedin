/**
 * Dynamic, self-updating entity linkifier for outbound Telegram HTML replies.
 *
 * The registry is compiled directly from `getPortfolioKnowledge()` (which
 * itself is derived from `masterPortfolio.ts` and `site.ts`). It is cached
 * against the knowledge `versionHash`, so any portfolio data update produces
 * a fresh registry with zero hand-maintained word lists.
 */

import { WEBSITE_URL, escapeHtml } from "./config";
import {
  getPortfolioKnowledge,
  type PortfolioKnowledge,
  type PortfolioProjectKnowledge,
} from "./portfolio-knowledge";

/* --------------------------------- Types ---------------------------------- */

export type PortfolioLinkKind = "project" | "credential" | "social" | "contact";

export interface PortfolioLinkRegistryEntry {
  /** Canonical display term stored in the portfolio data. */
  term: string;
  /** Verified destination URL. */
  href: string;
  kind: PortfolioLinkKind;
  /** Self-promotion links are restrained in Business Mode unless requested. */
  selfPromotion?: boolean;
  /** Optional nearby-text condition for ambiguous bare handles. */
  contextPattern?: RegExp;
}

export interface PortfolioLinkRegistry {
  versionHash: string;
  entries: PortfolioLinkRegistryEntry[];
}

export interface LinkifyTelegramHtmlOptions {
  businessMode?: boolean;
  userMessage?: string;
}

interface CompiledLinkRegistry extends PortfolioLinkRegistry {
  pattern: RegExp | null;
  variantLookup: Map<string, string>;
  entriesByNormalizedTerm: Map<string, PortfolioLinkRegistryEntry[]>;
}

/* ------------------------------ Stop terms -------------------------------- */

const STOP_TERMS = new Set(
  [
    // Languages / frameworks / stacks / generic tech words
    "react",
    "react native",
    "next.js",
    "nextjs",
    "python",
    "kotlin",
    "supabase",
    "fastapi",
    "android",
    "web",
    "ai",
    "ece",
    "typescript",
    "javascript",
    "tailwind",
    "tailwind css",
    "node.js",
    "nodejs",
    "postgresql",
    "postgres",
    "git",
    "github",
    "html",
    "css",
    "sql",
    "api",
    "apis",
    "app",
    "apps",
    "ml",
    "dl",
    "llm",
    "llms",
    "rag",
    "ui",
    "ux",
    // Generic portfolio / contact nouns
    "project",
    "projects",
    "portfolio",
    "website",
    "site",
    "contact",
    "email",
    "phone",
    "telegram",
    "bot",
    "mini app",
    "full stack",
    "fullstack",
    "backend",
    "frontend",
    "developer",
    "engineer",
    "engineering",
    "certificate",
    "credential",
    // Platform-only words (URLs and handles carry the useful specificity)
    "coursera",
    "udacity",
    "credly",
    "upwork",
    "linkedin",
    "twitter",
    "facebook",
    "instagram",
    "tiktok",
  ].map((term) => term.toLowerCase()),
);

function normalizeTerm(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function isBlockedTerm(term: string): boolean {
  const clean = term.trim();
  if (!clean) return true;
  if (clean.startsWith("@")) return clean.length < 2;
  if (clean.length < 4) return true;
  return STOP_TERMS.has(normalizeTerm(clean));
}

function isSafeHref(href: string): boolean {
  return /^(?:https?:\/\/|mailto:|tel:)/i.test(href.trim());
}

function isHttpsHref(href: string): boolean {
  if (!/^https:\/\//i.test(href.trim())) return false;
  try {
    const parsed = new URL(href);
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/* ------------------------------ Registry build ---------------------------- */

type DraftEntry = PortfolioLinkRegistryEntry;

function addEntry(
  entries: DraftEntry[],
  seen: Set<string>,
  term: string,
  href: string,
  kind: PortfolioLinkKind,
  extra: Partial<Pick<DraftEntry, "selfPromotion" | "contextPattern">> = {},
): void {
  const cleanTerm = term.trim().replace(/\s+/g, " ");
  const cleanHref = href.trim();
  if (!cleanTerm || !cleanHref) return;
  if (!isSafeHref(cleanHref)) return;
  if (isBlockedTerm(cleanTerm)) return;
  const key = `${normalizeTerm(cleanTerm)}|${cleanHref}`;
  if (seen.has(key)) return;
  seen.add(key);
  entries.push({
    term: cleanTerm,
    href: cleanHref,
    kind,
    ...(extra.selfPromotion ? { selfPromotion: true } : {}),
    ...(extra.contextPattern ? { contextPattern: extra.contextPattern } : {}),
  });
}

function pickProjectHref(project: PortfolioProjectKnowledge): string | null {
  const httpsLinks = project.links.filter((link) =>
    isHttpsHref(link.href),
  );
  if (httpsLinks.length === 0) {
    // Projects have no per-project Mini App; anchor to their portfolio card.
    if (!project.slug) return null;
    return `${WEBSITE_URL}/#project-${encodeURIComponent(project.slug)}`;
  }

  const nonRepoLinks = httpsLinks.filter(
    (link) =>
      !/github\.com|gitlab\.com|bitbucket\.org/i.test(link.href) &&
      !/source|github|repo/i.test(link.label),
  );
  const liveOrDemo =
    nonRepoLinks.find((link) =>
      /live|demo|watch|visit|open|play|website|platform|system|preview/i.test(
        link.label,
      ),
    ) ?? nonRepoLinks[0];
  if (liveOrDemo) return liveOrDemo.href.trim();

  // Fallback to the repository link when no live/demo destination exists.
  return httpsLinks[0].href.trim();
}

function titleCaseFromSlug(slug: string): string {
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) =>
      part.length <= 2 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1),
    )
    .join(" ");
}

function socialBareUrl(href: string): string | null {
  try {
    const parsed = new URL(href);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, "");
    return `${host}${path}`;
  } catch {
    return null;
  }
}

function resolveVerificationHref(
  rawUrl: string | null,
  siteBase: string,
): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (isHttpsHref(trimmed)) return trimmed;
  if (trimmed.startsWith("//")) {
    const candidate = `https:${trimmed}`;
    return isHttpsHref(candidate) ? candidate : null;
  }
  if (trimmed.startsWith("/")) {
    const base = siteBase.trim().replace(/\/+$/, "");
    if (!isHttpsHref(base)) return null;
    return `${base}${trimmed}`;
  }
  return null;
}

function buildRegistryEntries(
  knowledge: PortfolioKnowledge,
): PortfolioLinkRegistryEntry[] {
  const entries: DraftEntry[] = [];
  const seen = new Set<string>();

  /* ------------------------------- Projects ------------------------------ */
  for (const project of knowledge.projects) {
    const href = pickProjectHref(project);
    if (!href) continue;

    const terms = new Set<string>();
    terms.add(project.title);
    for (const alias of project.aliases) terms.add(alias);
    terms.add(project.slug);
    const humanSlug = titleCaseFromSlug(project.slug);
    if (humanSlug.toLowerCase() !== project.title.toLowerCase()) {
      terms.add(humanSlug);
    }

    // Extract explicit bot/channel handles embedded in project titles.
    const titleHandle = project.title.match(/@[A-Za-z0-9_]{3,}/);
    if (titleHandle) {
      terms.add(titleHandle[0]);
      terms.add(titleHandle[0].slice(1));
    }

    const isSelfPromoBot =
      project.slug === "ashakimo-bot" ||
      /^https:\/\/t\.me\/ashakimoBot\/?$/i.test(href);

    for (const term of terms) {
      addEntry(entries, seen, term, href, "project", {
        selfPromotion: isSelfPromoBot,
      });
    }
  }

  /* -------------------------- Socials & contact -------------------------- */
  const officialTelegramUrl = knowledge.contact.telegram || "https://t.me/ashakimo";
  const officialHandle = knowledge.identity.handles.official.handle; // @ashakimo
  const botHandle = knowledge.identity.handles.official.botUsername; // @ashakimoBot

  addEntry(entries, seen, officialHandle, officialTelegramUrl, "social", {
    selfPromotion: true,
  });
  const personNames = new Set<string>([
    knowledge.identity.fullName,
    knowledge.identity.displayName,
    ...knowledge.identity.aliases.filter((alias) => alias.trim().includes(" ")),
    "አብድረዛቅ ሸምሰዲን",
    "عبد الرزاق شمس الدين",
    "阿布德雷扎克·谢姆塞丁",
  ]);
  for (const name of personNames) {
    addEntry(entries, seen, name, officialTelegramUrl, "social", {
      selfPromotion: true,
    });
  }
  addEntry(entries, seen, `t.me/${officialHandle.replace(/^@/, "")}`, officialTelegramUrl, "social", {
    selfPromotion: true,
  });
  addEntry(
    entries,
    seen,
    botHandle,
    "https://t.me/ashakimoBot",
    "social",
    { selfPromotion: true },
  );

  const seenContactHrefs = new Set<string>();
  const contactLinks = [...knowledge.contact.links];

  for (const link of contactLinks) {
    let href = link.href.trim();
    if (!href) continue;
    // Normalize bare email addresses from site.ts into a mailto: destination.
    if (
      !/^[a-z][a-z0-9+.-]*:/i.test(href) &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(href)
    ) {
      href = `mailto:${href}`;
    }
    if (!isSafeHref(href)) continue;
    if (seenContactHrefs.has(href)) continue;
    seenContactHrefs.add(href);

    const id = link.id.toLowerCase();
    const label = link.label.toLowerCase();
    const handle = link.handle?.trim() ?? "";

    if (/^mailto:/i.test(href) || id.includes("email") || label.includes("email")) {
      const email =
        handle.includes("@") && !handle.startsWith("http")
          ? handle
          : href.replace(/^mailto:/i, "").split("?")[0];
      if (email && email.includes("@")) {
        addEntry(entries, seen, email, `mailto:${email}`, "contact");
      }
      continue;
    }

    if (/^tel:/i.test(href) || id.includes("phone") || label.includes("phone")) {
      const rawDigits = (handle || href.replace(/^tel:/i, "")).replace(/[^\d+]/g, "");
      const digits = rawDigits.replace(/^00/, "+");
      const normalized = digits.startsWith("+") ? digits : `+${digits}`;
      if (normalized.length >= 7) {
        addEntry(entries, seen, normalized, `tel:${normalized}`, "contact");
        addEntry(entries, seen, digits, `tel:${normalized}`, "contact");
        addEntry(
          entries,
          seen,
          normalized.replace(/\+\d{1,3}/, (prefix) => `${prefix} `).replace(/(\d{3})(?=\d)/g, "$1 ").trim(),
          `tel:${normalized}`,
          "contact",
        );
      }
      continue;
    }

    const bare = socialBareUrl(href);
    const isTelegram = /(?:^|\.)t\.me$/i.test(
      (() => {
        try {
          return new URL(href).hostname;
        } catch {
          return "";
        }
      })(),
    ) || id.includes("telegram");

    if (isTelegram) {
      let path = "";
      try {
        path = new URL(href).pathname.replace(/^\/+|\/+$/g, "");
      } catch {
        path = "";
      }
      const username = path.split("/")[0] || handle.replace(/^@/, "");
      if (username) {
        addEntry(entries, seen, `@${username}`, href, "social", {
          selfPromotion: true,
        });
        if (bare) {
          addEntry(entries, seen, bare, href, "social", {
            selfPromotion: true,
          });
        }
      }
      continue;
    }

    if (bare) {
      addEntry(entries, seen, bare, href, "social");
      addEntry(entries, seen, `www.${bare}`, href, "social");
      if (/^x\.com\//i.test(bare)) {
        addEntry(
          entries,
          seen,
          bare.replace(/^x\.com\//i, "twitter.com/"),
          href,
          "social",
        );
      } else if (/^twitter\.com\//i.test(bare)) {
        addEntry(
          entries,
          seen,
          bare.replace(/^twitter\.com\//i, "x.com/"),
          href,
          "social",
        );
      }
    }

    const isGithub = id.includes("github") || /github\.com/i.test(href);
    if (isGithub) {
      const usernameFromHandle = handle.startsWith("@")
        ? handle.slice(1)
        : handle && !handle.includes("/") && !handle.includes("http")
          ? handle
          : "";
      const usernameFromUrl = (() => {
        try {
          return new URL(href).pathname.split("/").filter(Boolean)[0] ?? "";
        } catch {
          return "";
        }
      })();
      const username = usernameFromHandle || usernameFromUrl;
      if (username) {
        addEntry(entries, seen, `github.com/${username}`, href, "social");
        addEntry(entries, seen, `github.com/${username}`.toLowerCase(), href, "social");
        addEntry(entries, seen, `@${username}`, href, "social");
        // Bare username only links when the surrounding text refers to GitHub,
        // so a project title like "Real1Editor" can still win by default.
        addEntry(entries, seen, username, href, "social", {
          contextPattern: /\b(?:github|repos?|repositories?|code\s*repos?|source\s*code)\b/i,
        });
      }
      continue;
    }

    // Media / profile handles such as X, Instagram, TikTok, Credly, Upwork.
    if (handle && handle.startsWith("@")) {
      addEntry(entries, seen, handle, href, "social");
    }
  }

  // Identity-level handles that may not appear in contact links.
  const videoAndCode = knowledge.identity.handles.videoAndCode;
  const videoHandle = videoAndCode.handle?.trim();
  const videoGithub = videoAndCode.urls.github?.trim();
  if (videoHandle) {
    addEntry(entries, seen, `@${videoHandle}`, videoGithub, "social");
    addEntry(entries, seen, videoHandle, videoGithub, "social", {
      contextPattern: /\b(?:github|repos?|repositories?|code\s*repos?|source\s*code)\b/i,
    });
    addEntry(
      entries,
      seen,
      `github.com/${videoHandle}`,
      videoGithub,
      "social",
    );
  }
  if (videoAndCode.urls.linktree) {
    const bare = socialBareUrl(videoAndCode.urls.linktree);
    if (bare) addEntry(entries, seen, bare, videoAndCode.urls.linktree, "social");
  }
  if (videoAndCode.urls.x) {
    const bare = socialBareUrl(videoAndCode.urls.x);
    if (bare) addEntry(entries, seen, bare, videoAndCode.urls.x, "social");
  }

  // Primary email fallback (if not already included through contact links).
  if (knowledge.contact.primaryEmail?.includes("@")) {
    addEntry(
      entries,
      seen,
      knowledge.contact.primaryEmail,
      `mailto:${knowledge.contact.primaryEmail}`,
      "contact",
    );
  }

  /* ------------------------- Credentials / issuers ------------------------ */
  const siteBase = knowledge.contact.website || knowledge.routes.website;
  for (const credential of knowledge.credentials) {
    const href = resolveVerificationHref(credential.verificationUrl, siteBase);
    if (!href) continue;

    const title = credential.title.trim();
    const baseTitle = title.split(/\s+[—–-]\s+/)[0]?.trim() ?? title;

    addEntry(entries, seen, title, href, "credential");
    if (baseTitle && baseTitle.toLowerCase() !== title.toLowerCase()) {
      addEntry(entries, seen, baseTitle, href, "credential");
    }

    // Add canonical INSA program aliases from identity data.
    if (
      credential.id === "insa-2026" ||
      /insa/i.test(title) ||
      /insa/i.test(credential.issuer)
    ) {
      const insa = knowledge.identity.insa;
      addEntry(entries, seen, insa.program, href, "credential");
      const withoutYear = insa.program.replace(/\s+\d{4}$/, "").trim();
      if (withoutYear) addEntry(entries, seen, withoutYear, href, "credential");
    }
  }

  // Longest phrase first prevents partial inner-word collisions.
  return entries.sort((a, b) => {
    const lengthDiff = b.term.length - a.term.length;
    if (lengthDiff !== 0) return lengthDiff;
    return a.href.localeCompare(b.href);
  });
}

/* ------------------------------ Compile / cache --------------------------- */

let cachedCompiled: CompiledLinkRegistry | null = null;

function compileRegistry(knowledge: PortfolioKnowledge): CompiledLinkRegistry {
  const entries = buildRegistryEntries(knowledge);

  const entriesByNormalizedTerm = new Map<string, PortfolioLinkRegistryEntry[]>();
  const variantLookup = new Map<string, string>();
  const variantSet = new Set<string>();

  for (const entry of entries) {
    const normalized = normalizeTerm(entry.term);
    const list = entriesByNormalizedTerm.get(normalized);
    if (list) list.push(entry);
    else entriesByNormalizedTerm.set(normalized, [entry]);

    // Match both the raw term and its HTML-escaped form (e.g. `&` -> `&amp;`)
    // because linkification runs on already-escaped Telegram HTML text.
    const variants = new Set<string>([
      entry.term.replace(/\s+/g, " ").trim(),
      escapeHtml(entry.term).replace(/\s+/g, " ").trim(),
    ]);
    for (const variant of variants) {
      if (!variant) continue;
      variantSet.add(variant);
      variantLookup.set(variant.toLowerCase(), normalized);
    }
  }

  const sortedVariants = [...variantSet].sort(
    (a, b) => b.length - a.length || a.localeCompare(b),
  );

  let pattern: RegExp | null = null;
  if (sortedVariants.length > 0) {
    const alternation = sortedVariants.map(escapeRegExp).join("|");
    pattern = new RegExp(
      `(?<![A-Za-z0-9_@/])(?:${alternation})(?![A-Za-z0-9_@])`,
      "gi",
    );
  }

  return {
    versionHash: knowledge.versionHash,
    entries,
    pattern,
    variantLookup,
    entriesByNormalizedTerm,
  };
}

export function buildPortfolioLinkRegistry(): PortfolioLinkRegistry {
  return getCompiledRegistry();
}

function getCompiledRegistry(): CompiledLinkRegistry {
  const knowledge = getPortfolioKnowledge();
  if (
    cachedCompiled &&
    cachedCompiled.versionHash === knowledge.versionHash
  ) {
    return cachedCompiled;
  }
  cachedCompiled = compileRegistry(knowledge);
  return cachedCompiled;
}

export function isVerifiedPortfolioHref(href: string): boolean {
  const clean = href.trim();
  if (!clean) return false;
  const registry = getCompiledRegistry();
  return registry.entries.some((entry) => entry.href === clean);
}

/* ------------------------- Business-mode request check -------------------- */

const META_LINK_QUESTION_PATTERN =
  /\b(?:why|how\s+come)\b[^.?!\n]{0,100}\b(?:say|said|mention|mentioned|send|sent|tell|told|write|wrote|emit|repeat|keep|kept|include|included)\b|\byou\s+(?:said|say|mentioned|mention|sent|send|told|keep\s+saying|kept\s+saying)\b|\bwhat\s+did\s+you\s+mean\b|\b(?:bot|assistant)\s+(?:said|say|mentioned|sent|told)\b/i;

const DIRECT_LINK_REQUEST_PATTERNS = [
  /\b(?:what(?:'s| is| are)|where(?:'s| is| can\s+i\s+find| do\s+i\s+find)|share|send|give|show|provide|drop|need|want|looking\s+for|link\s+(?:me|to)|url\s+(?:of|for)|open|paste)\b[^.?!\n]{0,80}\b(?:website|site|mini\s*app|mini-app|telegram\s+bot|bot\s+(?:handle|username|link)|handle|username|link|url)\b/i,
  /\b(?:website|site|mini\s*app|mini-app|telegram\s+bot)\s*(?:link|url|address|handle|username)\b/i,
  /\byour\s+(?:official\s+)?(?:website|site|mini\s*app|mini-app|bot\s+handle|handle|username|bot)\b/i,
  /@ashakimoBot\b/i,
  /t\.me\/ashakimoBot/i,
];

function userRequestedSelfPromoLinks(message?: string): boolean {
  const text = (message ?? "").trim();
  if (!text) return false;
  const direct = DIRECT_LINK_REQUEST_PATTERNS.some((pattern) =>
    pattern.test(text),
  );
  if (!direct) return false;
  if (!META_LINK_QUESTION_PATTERN.test(text)) return true;
  return /\b(?:share|send|give|show|provide|what(?:'s| is)|where(?:'s| is))\b[^.?!\n]{0,60}\b(?:website|mini\s*app|bot|handle|link|url)\b/i.test(
    text,
  );
}

/* ------------------------------ Linkification ---------------------------- */

function contextMatches(
  entry: PortfolioLinkRegistryEntry,
  fullText: string,
  start: number,
  end: number,
): boolean {
  if (!entry.contextPattern) return true;
  const windowStart = Math.max(0, start - 140);
  const windowEnd = Math.min(fullText.length, end + 140);
  return entry.contextPattern.test(fullText.slice(windowStart, windowEnd));
}

function chooseEntry(
  candidates: readonly PortfolioLinkRegistryEntry[],
  fullText: string,
  start: number,
  end: number,
  options: LinkifyTelegramHtmlOptions,
  explicitlyRequested: boolean,
): PortfolioLinkRegistryEntry | null {
  if (candidates.length === 0) return null;

  const allowed = candidates.filter((entry) => {
    if (
      options.businessMode &&
      entry.selfPromotion &&
      !explicitlyRequested
    ) {
      return false;
    }
    return true;
  });
  if (allowed.length === 0) return null;

  if (allowed.length === 1) {
    return contextMatches(allowed[0], fullText, start, end)
      ? allowed[0]
      : null;
  }

  const contextual = allowed.find(
    (entry) =>
      entry.contextPattern && contextMatches(entry, fullText, start, end),
  );
  if (contextual) return contextual;

  return allowed.find((entry) => !entry.contextPattern) ?? null;
}

/**
 * Turn verified portfolio entities (projects, credentials, socials, email,
 * phone) inside Telegram HTML text into clean `<a href="...">label</a>` links.
 *
 * Existing anchors, `<code>`/`<pre>` blocks, and raw URLs are protected first so
 * linkification never nests anchors or corrupts code/URL tokens. Each target
 * URL is linked at most once per message.
 */
export function linkifyTelegramHtml(
  htmlText: string,
  options: LinkifyTelegramHtmlOptions = {},
): string {
  if (typeof htmlText !== "string" || !htmlText.trim()) return htmlText;

  const compiled = getCompiledRegistry();
  if (!compiled.pattern) return htmlText;

  /* ------------------------- 1. Protect HTML & code ----------------------- */
  const protectedSegments: string[] = [];
  let marker = "\u0000LINKIFY_PROTECTED_";
  while (htmlText.includes(marker)) marker += "_";

  const protect = (segment: string): string => {
    const index = protectedSegments.length;
    protectedSegments.push(segment);
    return `${marker}${index}\u0000`;
  };

  let text = htmlText;
  // Existing anchors first.
  text = text.replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, (match) => protect(match));
  // Code blocks before inline code so nested/preformatted content stays whole.
  text = text.replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, (match) =>
    protect(match),
  );
  text = text.replace(/<code\b[^>]*>[\s\S]*?<\/code>/gi, (match) =>
    protect(match),
  );
  // Protect remaining HTML tags so linkification never enters tag attributes.
  text = text.replace(/<\/?[A-Za-z][^>]*>/g, (match) => protect(match));
  // Raw URLs (and mailto:/tel: tokens) stay untouched.
  text = text.replace(
    /(?:https?:\/\/|mailto:|tel:)[^\s<>"']+/gi,
    (match) => protect(match),
  );

  // Old-style "Name (@handle)" becomes "Name", which is then linked below to
  // the same Telegram profile so the username stays behind the blue name link.
  text = text
    .replace(/\s*\(\s*@ashakimo\s*\)/gi, "")
    .replace(/\s*（\s*@ashakimo\s*）/gi, "");

  /* ------------------------- 2. Match & linkify --------------------------- */
  const pattern = new RegExp(compiled.pattern.source, compiled.pattern.flags);
  const explicitlyRequested = userRequestedSelfPromoLinks(options.userMessage);
  const linkedHrefs = new Set<string>();
  const chunks: string[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    const matched = match[0];
    if (!matched) {
      pattern.lastIndex += 1;
      continue;
    }
    const start = match.index;
    const end = start + matched.length;
    chunks.push(text.slice(cursor, start));

    const normalized = compiled.variantLookup.get(matched.toLowerCase());
    const candidates = normalized
      ? compiled.entriesByNormalizedTerm.get(normalized) ?? []
      : [];
    const entry = chooseEntry(
      candidates,
      text,
      start,
      end,
      options,
      explicitlyRequested,
    );

    if (!entry || linkedHrefs.has(entry.href)) {
      chunks.push(matched);
    } else {
      linkedHrefs.add(entry.href);
      chunks.push(`<a href="${escapeAttr(entry.href)}">${matched}</a>`);
    }
    cursor = end;
  }
  chunks.push(text.slice(cursor));

  /* --------------------------- 3. Restore --------------------------------- */
  let result = chunks.join("");
  const placeholderPattern = new RegExp(
    `${escapeRegExp(marker)}(\\d+)\\u0000`,
    "g",
  );
  result = result.replace(placeholderPattern, (_match, index: string) => {
    return protectedSegments[Number(index)] ?? "";
  });
  return result;
}
