/**
 * Telegram-facing AI Twin conversation runner.
 *
 * Handles progressive streaming UX: sends a typing chat action immediately,
 * posts a placeholder message, throttles `editMessageText` updates while tokens
 * stream in, then finalizes with formatted HTML + a contextual inline keyboard.
 * Rolling short-term memory is persisted in the per-user session store.
 */

import {
  buildAiTwinKeyboard,
  detectReplyLocale,
  formatAiForTelegram,
  resolveAiConfig,
  streamAiTwinReply,
  type AiMediaAttachment,
} from "../ai-twin";
import { t, type LocaleCode } from "../i18n";
import {
  appendAiHistory,
  getAiHistory,
  type LeadServiceCategory,
} from "../session";
import {
  editMessageTextSafe,
  sendChatActionSafe,
  sendMessage,
  type HandlerTarget,
} from "../ui";
import { mainMenuKeyboard } from "../views";

/** Minimum gap between progressive Telegram edits to avoid 429s. */
export const STREAM_EDIT_INTERVAL_MS = 900;

export interface AiTwinTurnOptions {
  target: HandlerTarget;
  locale: LocaleCode;
  /** Text sent to the model (may include attachment instructions). */
  userMessage: string;
  /** Text stored in rolling chat memory for the user's turn. */
  historyText?: string;
  attachment?: AiMediaAttachment;
  forceHire?: boolean;
  leadCategory?: LeadServiceCategory;
  forceProjectSlug?: string;
  unconfiguredFallback?: "freeText" | "aiUnavailable";
  skipChatAction?: boolean;
}

async function editWithFallback(
  target: HandlerTarget,
  messageId: number,
  payload: { text: string; parseMode?: "HTML" },
  replyMarkup: ReturnType<typeof buildAiTwinKeyboard> | ReturnType<typeof mainMenuKeyboard> | undefined,
  copyText: string,
): Promise<void> {
  const formatOptions = payload.parseMode
    ? { parseMode: payload.parseMode, disableLinkPreview: true }
    : { disableLinkPreview: true };
  const edited = await editMessageTextSafe(
    target,
    messageId,
    payload.text,
    replyMarkup,
    formatOptions,
  );
  if (!edited) {
    await sendMessage(target, payload.text || copyText, replyMarkup, formatOptions);
  }
}

export async function handleAiTwinTurn(
  options: AiTwinTurnOptions,
): Promise<void> {
  const { target, locale } = options;
  const copy = t(locale);

  if (!resolveAiConfig()) {
    const fallback =
      options.unconfiguredFallback === "aiUnavailable"
        ? copy.ai.unavailable
        : copy.freeText;
    await sendMessage(target, fallback, mainMenuKeyboard(locale));
    return;
  }

  if (!options.skipChatAction) {
    await sendChatActionSafe(target, "typing");
  }

  const history = getAiHistory(target.userId);
  const effectiveLocale = detectReplyLocale(
    locale,
    `${options.userMessage}\n${options.attachment?.text ?? ""}`,
  );
  const effectiveCopy = t(effectiveLocale);

  const placeholder = await sendMessage(target, effectiveCopy.ai.thinking);
  const messageId = placeholder.message_id;

  let cumulative = "";
  let lastEditAt = 0;
  let lastEditedText = "";

  const pushProgress = async (text: string, force = false): Promise<void> => {
    const payload = formatAiForTelegram(text, 3400);
    if (!payload.text || payload.text === lastEditedText) return;
    const now = Date.now();
    if (!force && now - lastEditAt < STREAM_EDIT_INTERVAL_MS) return;
    lastEditAt = now;
    lastEditedText = payload.text;
    await editMessageTextSafe(
      target,
      messageId,
      payload.text,
      undefined,
      payload.parseMode
        ? { parseMode: payload.parseMode, disableLinkPreview: true }
        : { disableLinkPreview: true },
    );
  };

  try {
    const reply = await streamAiTwinReply(
      {
        locale: effectiveLocale,
        message: options.userMessage,
        history,
        attachment: options.attachment,
        userName: target.firstName,
        businessMode: Boolean(target.businessConnectionId),
      },
      {
        onDelta: async (text) => {
          cumulative = text;
          await pushProgress(text);
        },
      },
    );

    const finalText = (reply || cumulative).trim();
    if (!finalText) {
      throw new Error("AI provider returned an empty reply.");
    }

    const keyboard = buildAiTwinKeyboard(effectiveLocale, {
      query: `${options.userMessage}\n${options.historyText ?? ""}`,
      reply: finalText,
      forceHire: options.forceHire,
      leadCategory: options.leadCategory,
      forceProjectSlug: options.forceProjectSlug,
    });
    const finalPayload = formatAiForTelegram(finalText, 3700);
    lastEditedText = finalPayload.text;
    await editWithFallback(
      target,
      messageId,
      finalPayload,
      keyboard,
      effectiveCopy.ai.unavailable,
    );

    appendAiHistory(target.userId, [
      {
        role: "user",
        content: (options.historyText ?? options.userMessage).slice(0, 4000),
      },
      { role: "assistant", content: finalText.slice(0, 4000) },
    ]);
  } catch (error) {
    console.error(
      "[telegram] AI twin reply failed:",
      error instanceof Error ? error.message : error,
    );
    await editMessageTextSafe(
      target,
      messageId,
      effectiveCopy.ai.unavailable,
      mainMenuKeyboard(effectiveLocale),
    );
  }
}
