/**
 * Channel-agnostic AI Twin engine for the web API.
 *
 * Reuses the grounded engine functions from the Telegram adapter:
 *   - getPortfolioKnowledge()
 *   - buildSystemPrompt()
 *   - sanitizeAiReply()
 *   - buildPortfolioLinkRegistry() (from linkifier.ts)
 *
 * Configures the AI twin's persona and applies link restraint rules
 * appropriate for a web channel (no unrequested CTA links on casual greetings).
 */

import { getPortfolioKnowledge } from "@/lib/telegram/portfolio-knowledge";
import { buildSystemPrompt } from "@/lib/telegram/ai-twin";
import { sanitizeAiReply } from "@/lib/telegram/ai-twin";
import { buildPortfolioLinkRegistry } from "@/lib/telegram/linkifier";

// ---------------------------------------------------------------------------
// Web persona configuration
// ---------------------------------------------------------------------------

/**
 * Official AI twin identity facts, used to build the system prompt.
 */
const WEB_PERSONA = {
  name: "Abdrezak Shemsedin",
  handle: "@ashakimo",
  title: "Official AI twin of Abdrezak Shemsedin",
  graduation: "February 2027",
  university: "Wolaita Sodo University",
  stream: "Electrical & Computer Engineering (Computer Stream)",
  insa: "INSA Cyber Talent Summer Camp 2026 (Development & Emerging Technologies track)",
};

// Build the system prompt once per deployment (same logic as Telegram, but
// with web-specific persona phrasing).
const WEB_SYSTEM_PROMPT = buildSystemPrompt("en", {
  hasAttachment: false,
  businessMode: false,
});

// ---------------------------------------------------------------------------
// Casual-greeting link restraint
// ---------------------------------------------------------------------------

/**
 * Returns true when the user's message is a casual greeting ("hi", "hello",
 * "ok", "thanks") so that we deliberately do NOT inject unrequested website,
 * Mini App, or @ashakimo CTA links.
 */
function isCasualGreeting(message: string): boolean {
  const lower = message.trim().toLowerCase();
  return /^(hi|hello|ok|thanks)\b/.test(lower);
}

/**
 * Determines whether link injection should be enabled for the given message.
 * On casual greetings, links are restrained (explicitlyRequested = false)
 * so we don't spam the visitor with CTAs they didn't ask for.
 */
function shouldInjectLinks(message: string): boolean {
  // If the user explicitly asks about website, Mini App, or handle, inject.
  if (
    /(?:website|mini app|mini-app|bot|handle|link|url|@ashakimo)/i.test(
      message,
    )
  ) {
    return true;
  }
  // On casual greetings, restrain links.
  if (isCasualGreeting(message)) {
    return false;
  }
  // Otherwise, allow link injection (visitor asked for project info, etc.).
  return true;
}

// ---------------------------------------------------------------------------
// Public API: chat reply
// ---------------------------------------------------------------------------

/**
 * Core reply logic: build system prompt, send to LLM, sanitize, and return.
 *
 * This is the channel-agnostic heart of the AI twin.  The Telegram handler
 * (`src/lib/telegram/ai-twin.ts`) uses `streamAiTwinReply()` which includes
 * provider failover; the web engine reuses the same helpers but applies
 * web-specific link restraint.
 */
export async function webAiTwinReply({
  message,
  locale = "en",
  history,
  explicitlyRequested = false,
}: {
  message: string;
  locale?: "en" | "am" | "ar" | "zh";
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  explicitlyRequested?: boolean;
}): Promise<{
  reply: string;
  links: Array<{ term: string; href: string; kind: string }>;
  versionHash: string;
}> {
  // Build the request object reusing the Telegram engine types/patterns.
  const request = {
    locale,
    message,
    history,
    attachment: undefined,
    userName: undefined,
    businessMode: false,
  } as const;

  // Resolve the provider chain (Gemini → OpenAI fallbacks).
  const { resolveAiConfig, resolveAiProviderChain } = await import(
    "@/lib/telegram/ai-twin"
  );
  const chain = resolveAiProviderChain();

  let rawReply = "";
  if (chain.length === 0) {
    rawReply = "No AI provider is configured. Set GEMINI_API_KEY or OPENAI_API_KEY.";
  } else {
    try {
      rawReply = await import("@/lib/telegram/ai-twin").then((mod) =>
        mod.streamAiTwinReply(request as any),
      );
    } catch (err) {
      rawReply = `All AI providers failed. ${err instanceof Error ? err.message : err}`;
    }
  }

  // Sanitize the reply.
  // When explicitlyRequested is false (default for web), sanitizeAiReply will
  // strip unverified website/Mini App/bot mentions unless the visitor asked.
  const sanitized = sanitizeAiReply(rawReply, explicitlyRequested);

  // Extract link references from the sanitized reply using the portfolio
  // link registry.  We walk the registry entries and check which ones appear
  // in the reply text.
  const registry = buildPortfolioLinkRegistry();
  const linkedEntities = registry.entries
    .filter(
      (entry) =>
        entry.term.toLowerCase().includes(sanitized.toLowerCase()) ||
        sanitized.toLowerCase().includes(entry.term.toLowerCase()),
    )
    .map((entry) => ({
      term: entry.term,
      href: entry.href,
      kind: entry.kind,
    }));

  // Remove duplicate hrefs while preserving order.
  const seen = new Set<string>();
  const uniqueLinks = linkedEntities.filter(
    (l) => !seen.has(l.href) && seen.add(l.href),
  );

  return {
    reply: sanitized,
    links: uniqueLinks,
    versionHash: getPortfolioKnowledge().versionHash,
  };
}

// ---------------------------------------------------------------------------
// Convenience: formatted reply for web (plain text, no HTML anchors leaked)
// ---------------------------------------------------------------------------

/**
 * Format the AI twin reply for the web channel.  Strips any raw bracketed
 * `[Label](url)` patterns and ensures the reply is safe for direct text
 * display or for running through a separate HTML sanitizer.
 */
export function formatWebAiReply(raw: string): string {
  // Strip any leftover raw Markdown/bracket links that might have escaped
  // the sanitizer — we only want verified portfolio anchors.
  let text = raw.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, target) => {
    // Only keep verified portfolio links; drop everything else.
    if (target.startsWith("https://abdrezak-shemsedin.vercel.app") || target.startsWith("https://t.me/ashakimoBot")) {
      return `[${label}](${target})`;
    }
    return "";
  });
  // Collapse multiple spaces.
  text = text.replace(/\s{2,}/g, " ").trim();
  return text;
}

// ---------------------------------------------------------------------------
// Export the persona and helper for use by the API route
// ---------------------------------------------------------------------------

export { WEB_PERSONA, WEB_SYSTEM_PROMPT, isCasualGreeting, shouldInjectLinks };