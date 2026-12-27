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

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  edited_message?: TelegramMessage;
  business_message?: TelegramMessage;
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
}

export function targetFromMessage(message: TelegramMessage): HandlerTarget | null {
  const from = message.from;
  if (!from) return null;
  const threadId =
    typeof message.message_thread_id === "number"
      ? message.message_thread_id
      : undefined;
  return {
    chatId: message.chat.id,
    userId: from.id,
    firstName: from.first_name || "",
    lastName: from.last_name,
    username: from.username,
    languageCode: from.language_code,
    messageThreadId: threadId,
    chatType: message.chat.type,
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
  return {
    chatId: message?.chat?.id ?? from.id,
    userId: from.id,
    firstName: from.first_name || "",
    lastName: from.last_name,
    username: from.username,
    languageCode: from.language_code,
    messageThreadId: threadId,
    chatType: message?.chat?.type,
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

export async function sendMessage(
  target: HandlerTarget,
  text: string,
  replyMarkup?: TelegramReplyMarkup,
  options: MessageFormatOptions = {},
): Promise<TelegramMessage> {
  return callTelegram("sendMessage", {
    chat_id: target.chatId,
    text,
    ...threadFields(target),
    ...(options.parseMode ? { parse_mode: options.parseMode } : {}),
    ...(options.disableLinkPreview
      ? { link_preview_options: { is_disabled: true } }
      : {}),
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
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
  try {
    await callTelegram("editMessageText", {
      chat_id: target.chatId,
      message_id: messageId,
      text,
      ...(options.parseMode ? { parse_mode: options.parseMode } : {}),
      ...(options.disableLinkPreview
        ? { link_preview_options: { is_disabled: true } }
        : {}),
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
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
  try {
    await callTelegram(
      "editMessageText",
      {
        chat_id: target.chatId,
        message_id: messageId,
        text,
        ...(options.parseMode ? { parse_mode: options.parseMode } : {}),
        ...(options.disableLinkPreview
          ? { link_preview_options: { is_disabled: true } }
          : {}),
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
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
