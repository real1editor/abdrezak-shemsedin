/**
 * Shared Telegram integration configuration helpers.
 *
 * Kept side-effect free so it can be imported by server actions, handlers, and
 * tests without pulling in any framework code.
 */

/** Public portfolio website URL (only for links explicitly labeled as the website). */
export const WEBSITE_URL = "https://abdrezak-shemsedin.vercel.app";

/** Backwards-compatible alias for the public portfolio website URL. */
export const MINI_APP_URL = WEBSITE_URL;

/** Direct Telegram Mini App link used for every Mini App button and link. */
export const TELEGRAM_MINI_APP_URL = "https://t.me/ashakimoBot/abdrezak";

/** Build the shared Telegram Mini App link. There are no per-project Mini Apps. */
export function telegramMiniAppUrl(): string {
  return TELEGRAM_MINI_APP_URL;
}

/** Bot deep link used by inline fallback buttons to tag Business-originated starts. */
export const TELEGRAM_BOT_START_URL = "https://t.me/ashakimoBot?start=from_business";

/**
 * Convert a portfolio `web_app` URL into a plain Telegram URL button target.
 * All portfolio Mini App URLs open the single shared Mini App entry point;
 * unrelated URLs are left untouched.
 */
export function businessSafeWebAppUrl(rawUrl?: string): string {
  const candidate = rawUrl?.trim();
  if (!candidate) return TELEGRAM_MINI_APP_URL;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return candidate;
  }

  const portfolioOrigin = new URL(WEBSITE_URL).origin;
  if (parsed.origin !== portfolioOrigin) return candidate;
  if (parsed.pathname && parsed.pathname !== "/") return candidate;

  return TELEGRAM_MINI_APP_URL;
}

/** Abdrezak's personal Telegram user ID (used to ignore his own Business replies). */
export const TELEGRAM_BUSINESS_OWNER_ID = 6103310477;

/**
 * Resolve the admin chat that receives lead alerts and notifications.
 * Matches the portfolio contact action convention:
 * `TELEGRAM_ADMIN_CHAT_ID || TELEGRAM_CHAT_ID`.
 */
export function resolveAdminChatId(): string | undefined {
  const adminId = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim();
  if (adminId) return adminId;
  const fallbackId = process.env.TELEGRAM_CHAT_ID?.trim();
  return fallbackId || undefined;
}

/** Escape user-controlled text before embedding it in Telegram HTML mode. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
