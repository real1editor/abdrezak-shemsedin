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
  userExplicitlyRequestedLinks,
  type AiMediaAttachment,
} from "../ai-twin";
import { t, type LocaleCode } from "../i18n";
import { getPortfolioKnowledge } from "../portfolio-knowledge";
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

/** Detect questions about the INSA Cyber Talent credential/experience. */
export function isInsaTopicQuestion(message: string): boolean {
  return /\binsa\b|information\s+network\s+security|\bcyber\s+talent\b/i.test(
    message,
  );
}

/**
 * Deterministic, knowledge-grounded INSA answer used when the provider errors,
 * blocks, or returns an empty reply for an INSA question. This prevents the
 * generic "temporarily unavailable" fallback on a topic with verified facts.
 */
export function buildInsaTopicReply(): string {
  const { identity } = getPortfolioKnowledge();
  const insa = identity.insa;
  const record = insa.record;
  const exercises = record.exercises.map((exercise) => exercise.title);
  return [
    `I'm a graduate of the ${insa.program} in the ${insa.track} track (${record.date}).`,
    `It included hands-on labs and exercises: ${exercises.join(", ")}.`,
    `Cohort: selected from ${record.cohort.applicants} applicants and completed as one of ${record.cohort.graduates} graduates.`,
    `I also presented a seminar titled "${record.seminar.title}".`,
    `Academic background: ${identity.education.summary}`,
  ].join("\n\n");
}

export async function handleAiTwinTurn(
  options: AiTwinTurnOptions,
): Promise<void> {
  const { target, locale } = options;
  const copy = t(locale);
  const explicitlyRequested = userExplicitlyRequestedLinks(options.userMessage);
  const insaQuestion = isInsaTopicQuestion(options.userMessage);

  if (!resolveAiConfig()) {
    if (insaQuestion) {
      const insaReply = buildInsaTopicReply();
      await sendMessage(target, insaReply, mainMenuKeyboard(locale));
      return;
    }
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
    const payload = formatAiForTelegram(text, 3400, explicitlyRequested);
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

    let finalText = (reply || cumulative).trim();
    if (!finalText) {
      throw new Error("AI provider returned an empty reply.");
    }

    let finalPayload = formatAiForTelegram(
      finalText,
      3700,
      explicitlyRequested,
    );
    if (!finalPayload.text && insaQuestion) {
      finalText = buildInsaTopicReply();
      finalPayload = formatAiForTelegram(finalText, 3700, false);
    }
    if (!finalPayload.text) {
      throw new Error("AI provider returned an empty reply.");
    }

    const keyboard = buildAiTwinKeyboard(effectiveLocale, {
      query: `${options.userMessage}\n${options.historyText ?? ""}`,
      reply: finalText,
      forceHire: options.forceHire,
      leadCategory: options.leadCategory,
      forceProjectSlug: options.forceProjectSlug,
    });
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
    if (insaQuestion) {
      const insaReply = buildInsaTopicReply();
      const insaPayload = formatAiForTelegram(insaReply, 3700, false);
      await editWithFallback(
        target,
        messageId,
        insaPayload,
        mainMenuKeyboard(effectiveLocale),
        effectiveCopy.ai.unavailable,
      );
      appendAiHistory(target.userId, [
        {
          role: "user",
          content: (options.historyText ?? options.userMessage).slice(0, 4000),
        },
        { role: "assistant", content: insaReply.slice(0, 4000) },
      ]);
      return;
    }
    await editMessageTextSafe(
      target,
      messageId,
      effectiveCopy.ai.unavailable,
      mainMenuKeyboard(effectiveLocale),
    );
  }
}
