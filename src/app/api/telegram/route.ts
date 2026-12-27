import { createHash, timingSafeEqual } from "node:crypto";
import { TELEGRAM_BUSINESS_OWNER_ID } from "@/lib/telegram/config";
import { handleCallbackQuery } from "@/lib/telegram/handlers/callbacks";
import { handleIncomingMessage } from "@/lib/telegram/handlers/commands";
import { handleInlineQuery } from "@/lib/telegram/handlers/inline";
import { checkRateLimit } from "@/lib/telegram/rate-limit";
import {
  answerCallbackQuerySafe,
  type TelegramCallbackQuery,
  type TelegramUpdate,
} from "@/lib/telegram/ui";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

/** Timing-safe secret comparison (hash both values so lengths never leak). */
function safeEqual(a: string, b: string): boolean {
  const aHash = createHash("sha256").update(a, "utf8").digest();
  const bHash = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(aHash, bHash);
}

function rateLimitKey(update: TelegramUpdate): string | null {
  const callbackFromId = update.callback_query?.from?.id;
  if (typeof callbackFromId === "number") return `user:${callbackFromId}`;
  const inlineFromId = update.inline_query?.from?.id;
  if (typeof inlineFromId === "number") return `user:${inlineFromId}`;
  const message =
    update.message ??
    update.edited_message ??
    update.business_message ??
    update.edited_business_message;
  if (typeof message?.from?.id === "number") return `user:${message.from.id}`;
  if (typeof message?.chat?.id === "number") return `chat:${message.chat.id}`;
  return null;
}

async function dispatchUpdate(update: TelegramUpdate): Promise<void> {
  if (update.business_connection) {
    const connection = update.business_connection;
    console.log(
      `[telegram] business_connection update: id=${
        typeof connection.id === "string" ? connection.id : "unknown"
      }, enabled=${String(connection.is_enabled ?? "unknown")}`,
    );
    return;
  }
  if (update.inline_query) {
    await handleInlineQuery(update.inline_query);
    return;
  }
  if (update.callback_query) {
    await handleCallbackQuery(update.callback_query);
    return;
  }
  const message =
    update.message ??
    update.edited_message ??
    update.business_message ??
    update.edited_business_message;
  if (message) {
    await handleIncomingMessage(message);
  }
}

function callbackQueryOf(
  update: TelegramUpdate,
): TelegramCallbackQuery | undefined {
  return update.callback_query;
}

export async function POST(request: Request): Promise<Response> {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!expectedSecret) {
    console.error("[telegram] TELEGRAM_WEBHOOK_SECRET is not configured.");
    return jsonResponse(
      { ok: false, error: "Webhook secret is not configured." },
      500,
    );
  }

  const providedSecret =
    request.headers.get("x-telegram-bot-api-secret-token")?.trim() ?? "";
  if (!providedSecret || !safeEqual(providedSecret, expectedSecret)) {
    return jsonResponse({ ok: false, error: "Unauthorized." }, 401);
  }

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON payload." }, 400);
  }

  if (!update || typeof update !== "object" || Array.isArray(update)) {
    return jsonResponse({ ok: false, error: "Invalid update payload." }, 400);
  }

  // Never reply to Abdrezak's own manual Business replies (would loop).
  const businessMessage =
    update.business_message ?? update.edited_business_message;
  if (businessMessage?.from?.id === TELEGRAM_BUSINESS_OWNER_ID) {
    return jsonResponse({ ok: true, ignored: true });
  }

  const key = rateLimitKey(update);
  if (key) {
    const decision = checkRateLimit(key);
    if (!decision.allowed) {
      console.warn(
        `[telegram] rate limited ${key}; retry in ${decision.retryAfterMs}ms.`,
      );
      const callbackQuery = callbackQueryOf(update);
      if (callbackQuery) {
        await answerCallbackQuerySafe(callbackQuery.id);
      }
      return jsonResponse({ ok: true, rateLimited: true });
    }
  }

  try {
    await dispatchUpdate(update);
  } catch (error) {
    console.error(
      "[telegram] webhook handler error:",
      error instanceof Error ? error.message : error,
    );
    const callbackQuery = callbackQueryOf(update);
    if (callbackQuery) {
      await answerCallbackQuerySafe(callbackQuery.id);
    }
  }

  return jsonResponse({ ok: true });
}
