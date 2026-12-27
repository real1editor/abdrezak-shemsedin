/**
 * Authenticated Telegram Mini App API.
 *
 * Every request must carry the Mini App's signed `initData` (in the JSON body
 * or `x-telegram-init-data` header). The signature is verified server-side
 * with the bot token before any action runs.
 *
 * Supported actions:
 *   - `sync_locale`      persist the verified user's preferred language
 *   - `submit_inquiry`   forward a structured lead card to the admin chat
 *   - `knowledge_status` expose the live portfolio versionHash + counts
 */

import { resolveAdminChatId } from "@/lib/telegram/config";
import { sendAdminLeadAlert } from "@/lib/telegram/handlers/lead-capture";
import { isLocaleCode, type LocaleCode } from "@/lib/telegram/i18n";
import { portfolioKnowledge } from "@/lib/telegram/portfolio-knowledge";
import { checkRateLimit } from "@/lib/telegram/rate-limit";
import {
  isLeadServiceCategory,
  resolveUserLocale,
  setUserLocale,
  type LeadServiceCategory,
} from "@/lib/telegram/session";
import type { HandlerTarget } from "@/lib/telegram/ui";
import { verifyTelegramInitData } from "@/lib/telegram/verify-init-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_SCOPE_LENGTH = 4000;
const MAX_CONTACT_LENGTH = 300;
const MIN_TEXT_LENGTH = 3;

const SUPPORTED_WEBAPP_ACTIONS = [
  "sync_locale",
  "submit_inquiry",
  "knowledge_status",
] as const;

type WebAppAction = (typeof SUPPORTED_WEBAPP_ACTIONS)[number];

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...extraHeaders },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(
  source: Record<string, unknown>,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }
  return undefined;
}

/**
 * Map free-form Mini App service labels onto the bot's lead categories.
 * Unknown labels fall back to "other" rather than rejecting a valid inquiry.
 */
function normalizeInquiryCategory(raw?: string): LeadServiceCategory {
  if (!raw) return "other";
  const normalized = raw.trim().toLowerCase();
  if (isLeadServiceCategory(normalized)) return normalized;
  if (/web|full.?stack|mini.?app|mobile|site|frontend|backend/.test(normalized)) {
    return "web";
  }
  if (/\bai\b|agent|bot|ml|machine|automation|llm/.test(normalized)) {
    return "ai";
  }
  if (/network|system|ece|infra|engineering|hardware/.test(normalized)) {
    return "network";
  }
  if (/video|creative|motion|design|studio|edit/.test(normalized)) {
    return "creative";
  }
  return "other";
}

export async function POST(request: Request): Promise<Response> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) {
    return jsonResponse(
      { ok: false, error: "TELEGRAM_BOT_TOKEN is not configured." },
      500,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON payload." }, 400);
  }
  if (!isRecord(rawBody)) {
    return jsonResponse({ ok: false, error: "Invalid request payload." }, 400);
  }

  const body = rawBody;
  const initData =
    readString(body, "initData") ??
    request.headers.get("x-telegram-init-data")?.trim() ??
    "";
  if (!initData) {
    return jsonResponse({ ok: false, error: "Unauthorized." }, 401);
  }

  const verification = verifyTelegramInitData(initData, botToken);
  if (!verification.valid) {
    return jsonResponse(
      {
        ok: false,
        error: "Unauthorized.",
        reason: verification.error,
      },
      401,
    );
  }
  const auth = verification.data;

  const actionRaw = readString(body, "action");
  if (!actionRaw) {
    return jsonResponse(
      {
        ok: false,
        error: `Missing action. Supported actions: ${SUPPORTED_WEBAPP_ACTIONS.join(", ")}.`,
      },
      400,
    );
  }
  const action = actionRaw.toLowerCase() as WebAppAction;
  if (!SUPPORTED_WEBAPP_ACTIONS.includes(action)) {
    return jsonResponse(
      {
        ok: false,
        error: `Unsupported action. Supported actions: ${SUPPORTED_WEBAPP_ACTIONS.join(", ")}.`,
      },
      400,
    );
  }

  const rateLimit = checkRateLimit(`webapp:${auth.user.id}`);
  if (!rateLimit.allowed) {
    return jsonResponse(
      { ok: false, error: "Too many requests. Please try again shortly." },
      429,
      { "Retry-After": String(Math.ceil(rateLimit.retryAfterMs / 1000)) },
    );
  }

  const payload = isRecord(body.payload) ? body.payload : body;
  const localeFromPayload = readString(payload, "locale", "lang", "language");

  switch (action) {
    case "sync_locale": {
      const candidate = localeFromPayload?.toLowerCase();
      if (!candidate || !isLocaleCode(candidate)) {
        return jsonResponse(
          {
            ok: false,
            error: "Invalid locale. Supported locales: en, am, ar, zh.",
          },
          400,
        );
      }
      const locale: LocaleCode = setUserLocale(auth.user.id, candidate);
      return jsonResponse({
        ok: true,
        action: "sync_locale",
        locale,
        user: {
          id: auth.user.id,
          username: auth.user.username ?? null,
        },
      });
    }

    case "submit_inquiry": {
      const scope = readString(
        payload,
        "scope",
        "message",
        "brief",
        "description",
      );
      if (
        !scope ||
        scope.length < MIN_TEXT_LENGTH ||
        scope.length > MAX_SCOPE_LENGTH
      ) {
        return jsonResponse(
          {
            ok: false,
            error: `Inquiry scope must be between ${MIN_TEXT_LENGTH} and ${MAX_SCOPE_LENGTH} characters.`,
          },
          400,
        );
      }

      const username = auth.user.username?.trim();
      const contact =
        readString(payload, "contact", "email", "phone", "handle") ??
        (username ? `@${username}` : undefined);
      if (
        !contact ||
        contact.length < MIN_TEXT_LENGTH ||
        contact.length > MAX_CONTACT_LENGTH
      ) {
        return jsonResponse(
          {
            ok: false,
            error: `Contact must be between ${MIN_TEXT_LENGTH} and ${MAX_CONTACT_LENGTH} characters.`,
          },
          400,
        );
      }

      const category = normalizeInquiryCategory(
        readString(payload, "category", "service", "serviceCategory", "project"),
      );

      let locale: LocaleCode;
      if (localeFromPayload && isLocaleCode(localeFromPayload.toLowerCase())) {
        locale = localeFromPayload.toLowerCase() as LocaleCode;
      } else {
        locale = resolveUserLocale(auth.user.id, auth.user.language_code);
      }

      const target: HandlerTarget = {
        chatId: auth.user.id,
        userId: auth.user.id,
        firstName: auth.user.first_name?.trim() || "Telegram user",
        lastName: auth.user.last_name,
        username,
        languageCode: auth.user.language_code,
      };

      const forwarded = await sendAdminLeadAlert({
        target,
        locale,
        category,
        scope,
        contact,
      });
      if (!forwarded) {
        return jsonResponse(
          {
            ok: false,
            error: resolveAdminChatId()
              ? "Unable to forward the inquiry to the admin chat."
              : "Admin chat is not configured.",
          },
          resolveAdminChatId() ? 502 : 503,
        );
      }

      return jsonResponse({
        ok: true,
        action: "submit_inquiry",
        forwarded: true,
        category,
        locale,
      });
    }

    case "knowledge_status": {
      return jsonResponse({
        ok: true,
        action: "knowledge_status",
        versionHash: portfolioKnowledge.versionHash,
        schemaVersion: portfolioKnowledge.schemaVersion,
        hashAlgorithm: portfolioKnowledge.hashAlgorithm,
        counts: {
          pillars: portfolioKnowledge.pillars.length,
          projects: portfolioKnowledge.projects.length,
          credentials: portfolioKnowledge.credentials.length,
          featuredCredentials: portfolioKnowledge.credentialSummary.featured,
          archivedCredentials: portfolioKnowledge.credentialSummary.archived,
          vaultCredentials: portfolioKnowledge.credentialSummary.vaultOnly,
        },
        credentialSummary: portfolioKnowledge.credentialSummary,
      });
    }
  }
}
