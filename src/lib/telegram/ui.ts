/**
 * Shared Telegram delivery helpers and update/target types used by handlers.
 */

import {
  TelegramApiError,
  callTelegram,
  type TelegramMessage,
  type TelegramReplyMarkup,
  type TelegramUser,
} from "./client";
import { businessSafeWebAppUrl } from "./config";

export interface TelegramCallbackQuery {
  id: string;
  from: TelegramUser;
  message?: TelegramMessage;
  data?: string;
  chat_instance?: string;
  [key: string]: unknown;
}

export interface TelegramInlineQuery {
  id: string;
  from: TelegramUser;
  query: string;
  offset: string;
  [key: string]: unknown;
}

export interface TelegramBusinessConnection {
  id?: string;
  user?: TelegramUser;
  user_chat_id?: number;
  date?: number;
  can_reply?: boolean;
  is_enabled?: boolean;
  [key: string]: unknown;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  edited_message?: TelegramMessage;
  business_message?: TelegramMessage;
  edited_business_message?: TelegramMessage;
  business_connection?: TelegramBusinessConnection;
  callback_query?: TelegramCallbackQuery;
  inline_query?: TelegramInlineQuery;
  [key: string]: unknown;
}

export interface MessageFormatOptions {
  parseMode?: "HTML" | "MarkdownV2" | "Markdown" | (string & {});
  disableLinkPreview?: boolean;
}

export interface HandlerTarget {
  chatId: number | string;
  userId: number;
  firstName: string;
  lastName?: string;
  username?: string;
  languageCode?: string;
  messageThreadId?: number;
  chatType?: string;
  businessConnectionId?: string;
}

function readBusinessConnectionId(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = (value as { business_connection_id?: unknown })
    .business_connection_id;
  return typeof raw === "string" && raw.trim() ? raw.trim() : undefined;
}

export function targetFromMessage(message: TelegramMessage): HandlerTarget | null {
  const from = message.from;
  if (!from) return null;
  const threadId =
    typeof message.message_thread_id === "number"
      ? message.message_thread_id
      : undefined;
  const businessConnectionId = readBusinessConnectionId(message);
  return {
    chatId: message.chat.id,
    userId: from.id,
    firstName: from.first_name || "",
    lastName: from.last_name,
    username: from.username,
    languageCode: from.language_code,
    messageThreadId: threadId,
    chatType: message.chat.type,
    ...(businessConnectionId ? { businessConnectionId } : {}),
  };
}

export function targetFromCallback(
  callbackQuery: TelegramCallbackQuery,
): HandlerTarget | null {
  const from = callbackQuery.from;
  if (!from) return null;
  const message = callbackQuery.message;
  const threadId =
    message && typeof message.message_thread_id === "number"
      ? message.message_thread_id
      : undefined;
  const businessConnectionId =
    readBusinessConnectionId(callbackQuery) ??
    readBusinessConnectionId(message);
  return {
    chatId: message?.chat?.id ?? from.id,
    userId: from.id,
    firstName: from.first_name || "",
    lastName: from.last_name,
    username: from.username,
    languageCode: from.language_code,
    messageThreadId: threadId,
    chatType: message?.chat?.type,
    ...(businessConnectionId ? { businessConnectionId } : {}),
  };
}

export function callbackMessageId(
  callbackQuery: TelegramCallbackQuery,
): number | undefined {
  const message = callbackQuery.message;
  return message && typeof message.message_id === "number"
    ? message.message_id
    : undefined;
}

function threadFields(
  target: HandlerTarget,
): { message_thread_id?: number } {
  return target.messageThreadId !== undefined
    ? { message_thread_id: target.messageThreadId }
    : {};
}

function businessFields(
  target: HandlerTarget,
): { business_connection_id?: string } {
  return target.businessConnectionId
    ? { business_connection_id: target.businessConnectionId }
    : {};
}

/**
 * Telegram Business Mode rejects `web_app` buttons with BUTTON_TYPE_INVALID.
 * Swap them for regular URL buttons while preserving every other button type.
 * Portfolio Mini App targets become direct Telegram Mini App links so they
 * still open inside Telegram when Business Mode is active.
 */
export function businessSafeReplyMarkup(
  replyMarkup: TelegramReplyMarkup | undefined,
  isBusiness: boolean,
): TelegramReplyMarkup | undefined {
  if (!replyMarkup || !isBusiness) return replyMarkup;
  const rows = (replyMarkup as { inline_keyboard?: unknown }).inline_keyboard;
  if (!Array.isArray(rows)) return replyMarkup;

  const nextRows = rows
    .map((row) => {
      if (!Array.isArray(row)) return row;
      const nextRow: unknown[] = [];
      for (const button of row) {
        if (!button || typeof button !== "object" || Array.isArray(button)) {
          nextRow.push(button);
          continue;
        }
        const record = button as Record<string, unknown>;
        const isWebApp =
          Boolean(record.web_app) && typeof record.web_app === "object";

        // Drop the inline "Ask @ashakimoBot" URL button from business replies;
        // Telegram Business Mode should keep only Mini App / Hire actions.
        const label = typeof record.text === "string" ? record.text : "";
        if (
          !isWebApp &&
          typeof record.url === "string" &&
          label.includes("@ashakimoBot")
        ) {
          continue;
        }

        if (!isWebApp) {
          nextRow.push(record);
          continue;
        }

        const webApp = record.web_app as { url?: unknown };
        const rawUrl = typeof webApp.url === "string" ? webApp.url : undefined;
        const url = businessSafeWebAppUrl(rawUrl);
        const next: Record<string, unknown> = { ...record, url };
        delete next.web_app;
        nextRow.push(next);
      }
      return nextRow;
    })
    .filter((row) => !Array.isArray(row) || row.length > 0);

  return { ...replyMarkup, inline_keyboard: nextRows };
}

export async function sendMessage(
  target: HandlerTarget,
  text: string,
  replyMarkup?: TelegramReplyMarkup,
  options: MessageFormatOptions = {},
): Promise<TelegramMessage> {
  const markup = businessSafeReplyMarkup(
    replyMarkup,
    Boolean(target.businessConnectionId),
  );
  return callTelegram("sendMessage", {
    chat_id: target.chatId,
    text,
    ...threadFields(target),
    ...businessFields(target),
    ...(options.parseMode ? { parse_mode: options.parseMode } : {}),
    ...(options.disableLinkPreview
      ? { link_preview_options: { is_disabled: true } }
      : {}),
    ...(markup ? { reply_markup: markup } : {}),
  });
}

/**
 * Edit an existing bot message, falling back to a fresh message when the edit
 * target is gone. "message is not modified" is treated as a no-op.
 */
export async function editOrSendMessage(
  target: HandlerTarget,
  messageId: number | undefined,
  text: string,
  replyMarkup?: TelegramReplyMarkup,
  options: MessageFormatOptions = {},
): Promise<void> {
  if (messageId === undefined) {
    await sendMessage(target, text, replyMarkup, options);
    return;
  }
  const markup = businessSafeReplyMarkup(
    replyMarkup,
    Boolean(target.businessConnectionId),
  );
  try {
    await callTelegram("editMessageText", {
      chat_id: target.chatId,
      message_id: messageId,
      ...businessFields(target),
      text,
      ...(options.parseMode ? { parse_mode: options.parseMode } : {}),
      ...(options.disableLinkPreview
        ? { link_preview_options: { is_disabled: true } }
        : {}),
      ...(markup ? { reply_markup: markup } : {}),
    });
  } catch (error) {
    if (
      error instanceof TelegramApiError &&
      /message is not modified/i.test(error.description)
    ) {
      return;
    }
    await sendMessage(target, text, replyMarkup, options);
  }
}

/**
 * Best-effort live edit used during token streaming. Never sends a duplicate
 * message if an intermediate edit fails; the final edit reconciles the text.
 */
export async function editMessageTextSafe(
  target: HandlerTarget,
  messageId: number,
  text: string,
  replyMarkup?: TelegramReplyMarkup,
  options: MessageFormatOptions = {},
): Promise<boolean> {
  const markup = businessSafeReplyMarkup(
    replyMarkup,
    Boolean(target.businessConnectionId),
  );
  try {
    await callTelegram(
      "editMessageText",
      {
        chat_id: target.chatId,
        message_id: messageId,
        ...businessFields(target),
        text,
        ...(options.parseMode ? { parse_mode: options.parseMode } : {}),
        ...(options.disableLinkPreview
          ? { link_preview_options: { is_disabled: true } }
          : {}),
        ...(markup ? { reply_markup: markup } : {}),
      },
      { retries: 0 },
    );
    return true;
  } catch (error) {
    if (
      error instanceof TelegramApiError &&
      /message is not modified/i.test(error.description)
    ) {
      return true;
    }
    return false;
  }
}

/** Best-effort chat action (typing indicator); never blocks the reply flow. */
export async function sendChatActionSafe(
  target: HandlerTarget,
  action: string = "typing",
): Promise<void> {
  try {
    await callTelegram(
      "sendChatAction",
      {
        chat_id: target.chatId,
        action,
        ...threadFields(target),
        ...businessFields(target),
      },
      { retries: 0 },
    );
  } catch (error) {
    console.error(
      "[telegram] sendChatAction failed:",
      error instanceof Error ? error.message : error,
    );
  }
}

export async function answerCallbackQuerySafe(
  callbackQueryId: string,
  text?: string,
): Promise<void> {
  try {
    await callTelegram(
      "answerCallbackQuery",
      {
        callback_query_id: callbackQueryId,
        ...(text ? { text: text.slice(0, 200) } : {}),
      },
      { retries: 0 },
    );
  } catch (error) {
    // Answering is best-effort; the callback itself still needs to be handled.
    console.error(
      "[telegram] answerCallbackQuery failed:",
      error instanceof Error ? error.message : error,
    );
  }
}
