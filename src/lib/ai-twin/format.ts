/**
 * Client-safe formatting + link sanitization for the web AI Twin.
 *
 * This module intentionally has NO server/node-only imports so it can be used
 * by both the API route / web engine and the browser component.
 *
 * Contract:
 *  - Only https:, mailto:, and tel: links are rendered as <a> elements.
 *  - Raw Markdown links [label](target), duplicate parenthetical URLs, and
 *    stray ")-" artifacts are always removed.
 *  - Replies default to scannable bullet-list mode with first-person voice,
 *    Feb 2027 WSU ECE graduation framing, and INSA Cyber Talent positioning.
 *  - Formatting is idempotent so streamed chunks and finalized replies can be
 *    sanitized safely more than once.
 */

export type WebLinkRef = {
  term: string;
  href: string;
  kind?: string;
};

const ALLOWED_PROTOCOLS = new Set(["https:", "mailto:", "tel:"]);

const SAFE_LINK_CLASS =
  "text-amber-200/90 underline decoration-amber-300/35 underline-offset-2 hover:text-amber-100 transition-colors";

const ALLOWED_INLINE_TAG = /<(\/?)(b|strong|em|code)>/gi;

export const WEB_REPLY_OPENING =
  "Here's what I know about my work and background — I'm an ECE graduate from Wolaita Sodo University with graduation in February 2027, and an INSA Cyber Talent alum building digital services.";

const LEGACY_OPENING_LINE =
  /^(?:Here's what I know about my work and background:[^\n]*|In short, I'm an ECE graduate[^\n]*|Let me share some highlights from my portfolio:)\n+/i;

const EMOJIS = ["💼", "💬", "📞", "🌐", "✉️"];

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function decodeBasicEntities(value: string): string {
  return value.replace(
    /&(amp|lt|gt|quot|#39|#x27|nbsp);/gi,
    (_match, entity: string) => {
      switch (entity.toLowerCase()) {
        case "amp":
          return "&";
        case "lt":
          return "<";
        case "gt":
          return ">";
        case "quot":
          return '"';
        case "#39":
        case "#x27":
          return "'";
        case "nbsp":
          return " ";
        default:
          return _match;
      }
    },
  );
}

export function isAllowedUrlScheme(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(trimmed);
    return ALLOWED_PROTOCOLS.has(url.protocol.toLowerCase());
  } catch {
    return false;
  }
}

function safeAnchor(labelHtml: string, href: string): string {
  return (
    '<a href="' +
    escapeHtml(href.trim()) +
    '" class="' +
    SAFE_LINK_CLASS +
    '" target="_blank" rel="noopener noreferrer">' +
    labelHtml +
    "</a>"
  );
}

function stripTags(value: string): string {
  return value.replace(/<[^>]*>/g, "");
}

function normalizeWorkingText(input: string): string {
  let working = input;

  // Drop duplicate parenthetical URLs such as " (mailto:me@x.com)" or
  // " (https://example.com)" that models append after a link label.
  working = working.replace(
    /\s*\(\s*(?:https:\/\/|mailto:|tel:)[^()\s]*\s*\)/gi,
    "",
  );

  // Remove a raw duplicate URL immediately after an already-linked token.
  working = working.replace(
    /(\u0000WEBTOK_\d+\u0000)[ \t]*(?:https:\/\/|mailto:|tel:)[^\s<>"']+/gi,
    "$1",
  );

  // Remove dangling ")-" artifacts (e.g. "[label](url)-" leftovers) while
  // keeping ordinary closing parentheses intact.
  working = working.replace(/\)\s*-\s*/g, ") ");
  working = working.replace(/-\s*\)/g, ")");
  working = working.replace(
    /(\u0000WEBTOK_\d+\u0000)[ \t]*-[ \t]*/g,
    "$1 ",
  );
  working = working.replace(/\(\s*\)/g, "");
  working = working.replace(/\[\s*\]/g, "");

  // Collapse horizontal whitespace only — never collapse newlines, so list
  // replies stay scannable instead of turning into one paragraph.
  working = working.replace(/[ \t]{2,}/g, " ");
  working = working.replace(/[ \t]+\n/g, "\n");
  working = working.replace(/\n{3,}/g, "\n\n");

  return working.trim();
}

interface TokenizedHtml {
  working: string;
  restore: (value: string) => string;
}

/**
 * Convert untrusted text/HTML into a tokenized safe fragment.
 * Existing safe <a> anchors and inline formatting tags become opaque tokens so
 * later text transforms can never corrupt URLs, attributes, or markup.
 */
function tokenizeSafeHtml(
  input: string,
  links: readonly WebLinkRef[] = [],
): TokenizedHtml {
  const tokens: string[] = [];
  const stash = (html: string): string => {
    const index = tokens.length;
    tokens.push(html);
    return `\u0000WEBTOK_${index}\u0000`;
  };

  let working = input.replace(/\r\n?/g, "\n");

  // 1. Preserve/canonicalize existing anchors only if their scheme is allowed.
  working = working.replace(
    /<a\b([^>]*)>([\s\S]*?)<\/a>/gi,
    (_match, attrsRaw: string, innerRaw: string) => {
      const attrs = String(attrsRaw);
      const hrefMatch = attrs.match(
        /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i,
      );
      const rawHref =
        hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? "";
      const href = decodeBasicEntities(rawHref).trim();
      const labelText = decodeBasicEntities(stripTags(String(innerRaw)));
      const safeLabel = escapeHtml(labelText);
      if (isAllowedUrlScheme(href)) {
        return stash(safeAnchor(safeLabel, href));
      }
      return stash(safeLabel);
    },
  );

  // 2. Preserve our own safe inline formatting tags.
  working = working.replace(ALLOWED_INLINE_TAG, (match) => stash(match.toLowerCase()));

  // 3. Decode then re-escape remaining text exactly once. This makes already
  //    sanitized HTML idempotent while neutralizing any raw HTML from a model.
  working = escapeHtml(decodeBasicEntities(working));

  // 4. Convert Markdown links [label](target) to allowlisted anchors.
  working = working.replace(
    /\[([^\]\n]+)\]\(\s*<?((?:[^()\s>]|\([^()\n]*\))+)>?\s*\)/g,
    (_match, labelRaw: string, targetRaw: string) => {
      const label = String(labelRaw).replace(/[\]\)]+$/, "").trim();
      const target = decodeBasicEntities(String(targetRaw)).trim();
      if (isAllowedUrlScheme(target)) {
        return stash(safeAnchor(label, target));
      }
      return label;
    },
  );

  // Remove parenthetical duplicate URLs now that Markdown links are anchors.
  working = normalizeWorkingText(working);

  // 5a. Linkify bare email addresses as mailto: anchors.
  working = working.replace(
    /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
    (match) => {
      const href = `mailto:${match}`;
      if (!isAllowedUrlScheme(href)) return match;
      return stash(safeAnchor(match, href));
    },
  );

  // 5. Linkify any remaining bare allowlisted URLs.
  working = working.replace(
    /(https:\/\/[^\s<>"']+|mailto:[^\s<>"']+|tel:[^\s<>"']+)/gi,
    (match) => {
      const trailingMatch = match.match(/[.,;:!?]+$/);
      const trailing = trailingMatch ? trailingMatch[0] : "";
      let core = trailing ? match.slice(0, -trailing.length) : match;
      // Balance a trailing ')' that belongs to surrounding prose.
      while (core.endsWith(")") && !core.includes("(")) {
        core = core.slice(0, -1);
      }
      const href = decodeBasicEntities(core);
      if (!isAllowedUrlScheme(href)) return match;
      return stash(safeAnchor(core, href)) + trailing;
    },
  );

  // 6. Optionally linkify verified portfolio terms outside existing anchors/tags.
  if (links.length > 0) {
    const uniqueLinks = links
      .filter((link) => isAllowedUrlScheme(link.href) && link.term.trim().length >= 3)
      .sort((a, b) => b.term.length - a.term.length);
    const seenHrefs = new Set<string>();
    const byHref = uniqueLinks.filter((link) => {
      if (seenHrefs.has(link.href)) return false;
      seenHrefs.add(link.href);
      return true;
    });

    if (byHref.length > 0) {
      const parts = working.split(/(\u0000WEBTOK_\d+\u0000)/g);
      working = parts
        .map((part) => {
          if (!part || part.startsWith("\u0000WEBTOK_")) return part;
          let segment = part;
          for (const link of byHref) {
            const escapedTerm = escapeRegExp(escapeHtml(link.term.trim()));
            const pattern = new RegExp(
              `(^|[^\\w@])(${escapedTerm})(?![\\w])`,
              "gi",
            );
            segment = segment.replace(
              pattern,
              (_m, prefix: string, matched: string) =>
                `${prefix}${stash(safeAnchor(matched, link.href))}`,
            );
          }
          return segment;
        })
        .join("");
    }
  }

  const restore = (value: string): string =>
    value.replace(/\u0000WEBTOK_(\d+)\u0000/g, (_match, index: string) => {
      return tokens[Number(index)] ?? "";
    });

  return { working, restore };
}

/**
 * Sanitize a reply/message fragment for dangerous innerHTML rendering.
 * Preserves safe anchors/inline tags, converts allowlisted Markdown links,
 * strips duplicate parenthetical URLs and ")-" artifacts, and optionally
 * linkifies verified portfolio terms.
 */
export function renderSafeWebHtml(
  text: string,
  links: readonly WebLinkRef[] = [],
): string {
  if (!text) return "";
  const { working, restore } = tokenizeSafeHtml(text, links);
  return restore(normalizeWorkingText(working));
}

function bulletizeBody(body: string, restore: (value: string) => string): string {
  const items: string[] = [];
  const lines = body.split("\n");

  for (const line of lines) {
    let cleaned = line.trim();
    if (!cleaned) continue;
    cleaned = cleaned
      .replace(/^[-*•]\s*/, "")
      .replace(/^(?:[\u{1F300}-\u{1FAFF}\u2600-\u27BF]\uFE0F?)\s*/u, "")
      .trim();
    if (!cleaned) continue;
    if (/^[\s\-—–•*:;,./|]+$/.test(cleaned)) continue;

    const sentences = cleaned
      .split(/(?<=[.!?])\s+/)
      .map((sentence) => sentence.trim())
      .filter(Boolean);

    for (const sentence of sentences) {
      if (/^[\s\-—–•*:;,./|]+$/.test(sentence)) continue;
      items.push(sentence);
    }
  }

  const bullets = items.map((item, index) => {
    const emoji = EMOJIS[index % EMOJIS.length];
    const labeled = item.match(
      /^([A-Z][A-Za-z0-9&'’()\- ]{2,28}?)\s*(?::|\s+—|\s+–|\s+-\s+)\s*(.+)$/,
    );
    if (labeled && labeled[2]) {
      return `• <b>${labeled[1].trim()}</b> ${emoji} ${labeled[2].trim()}`;
    }
    return `• ${emoji} ${item}`;
  });

  if (bullets.length === 0) return WEB_REPLY_OPENING;
  return `${WEB_REPLY_OPENING}\n\n${restore(bullets.join("\n"))}`;
}

/**
 * Format a raw model reply for the web AI Twin.
 * Always returns scannable list mode with first-person voice, Feb 2027 WSU ECE
 * graduation framing, and INSA Cyber Talent positioning, with only allowlisted
 * links rendered as real <a> elements. Idempotent on its own output.
 */
export function formatWebAiReply(raw: string): string {
  const input = (raw ?? "").replace(/\r\n?/g, "\n").trim();
  if (!input) return WEB_REPLY_OPENING;

  // Idempotency fast-path: already formatted output only needs safe cleanup.
  if (input.startsWith(WEB_REPLY_OPENING)) {
    const { working, restore } = tokenizeSafeHtml(input);
    return restore(normalizeWorkingText(working));
  }

  const { working, restore } = tokenizeSafeHtml(input);
  const body = normalizeWorkingText(working).replace(LEGACY_OPENING_LINE, "").trim();

  if (!body) return WEB_REPLY_OPENING;
  return bulletizeBody(body, restore);
}
