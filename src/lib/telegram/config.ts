/**
 * Shared Telegram integration configuration helpers.
 *
 * Kept side-effect free so it can be imported by server actions, handlers, and
 * tests without pulling in any framework code.
 */

export const MINI_APP_URL = "https://abdrezak-shemsedin.vercel.app";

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
