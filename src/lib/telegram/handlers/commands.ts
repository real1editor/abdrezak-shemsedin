/**
 * Command and free-text message handlers for the Telegram portfolio bot.
 */

import type { TelegramMessage } from "../client";
import { TELEGRAM_BUSINESS_OWNER_ID } from "../config";
import { isLocaleCode, t, type LocaleCode } from "../i18n";
import {
  clearAiHistory,
  clearLeadCapture,
  getLeadCapture,
  resolveUserLocale,
  setUserLocale,
} from "../session";
import {
  contactView,
  credentialsView,
  languageUpdatedView,
  languageView,
  mainMenuKeyboard,
  pillarsView,
  projectsView,
  servicesView,
  welcomeView,
} from "../views";
import { sendMessage, targetFromMessage, type HandlerTarget } from "../ui";
import { handleAiTwinTurn } from "./ai";
import {
  handleLeadCancel,
  handleLeadTextInput,
  startLeadCaptureFlow,
} from "./lead-capture";
import { handleMediaMessage } from "./media";

export interface ParsedCommand {
  command: string;
  args: string[];
}

export function parseCommand(text: string): ParsedCommand | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith("/")) return null;
  const [raw, ...args] = trimmed.split(/\s+/);
  const command = raw.slice(1).split("@")[0]?.toLowerCase() ?? "";
  if (!command) return null;
  return { command, args };
}

export async function handleIncomingMessage(
  message: TelegramMessage,
): Promise<void> {
  // Never reply to Abdrezak's own manual replies inside a Business chat.
  if (
    message.business_connection_id &&
    message.from?.id === TELEGRAM_BUSINESS_OWNER_ID
  ) {
    return;
  }

  const target = targetFromMessage(message);
  if (!target) return;

  const locale = resolveUserLocale(target.userId, target.languageCode);
  const text = typeof message.text === "string" ? message.text.trim() : "";

  if (text) {
    if (text.startsWith("/")) {
      await handleCommand(target, locale, text);
      return;
    }

    const activeLead = getLeadCapture(target.userId);
    if (activeLead) {
      await handleLeadTextInput(target, locale, activeLead, text);
      return;
    }

    // Free-text (outside /hire lead capture) -> grounded streaming AI Twin.
    await handleAiTwinTurn({
      target,
      locale,
      userMessage: text,
    });
    return;
  }

  // Voice notes, audio, photos, and documents -> multimodal media handler.
  await handleMediaMessage(message, target, locale);
}

export async function handleCommand(
  target: HandlerTarget,
  initialLocale: LocaleCode,
  rawText: string,
): Promise<void> {
  const parsed = parseCommand(rawText);
  if (!parsed) return;
  const { command, args } = parsed;
  let locale = initialLocale;

  if (command === "cancel") {
    await handleLeadCancel(target, locale, { fromCommand: true });
    return;
  }

  // Any navigation/command leaves an in-progress lead flow so the user is
  // never trapped in a text-input step.
  if (getLeadCapture(target.userId)) {
    clearLeadCapture(target.userId);
  }

  switch (command) {
    case "start":
    case "menu":
    case "help": {
      const view = welcomeView(locale, target.firstName, {
        businessMode: Boolean(target.businessConnectionId),
      });
      await sendMessage(target, view.text, view.replyMarkup, {
        parseMode: "HTML",
      });
      return;
    }
    case "portfolio": {
      const view = pillarsView(locale);
      await sendMessage(target, view.text, view.replyMarkup, {
        parseMode: "HTML",
      });
      return;
    }
    case "projects": {
      const view = projectsView(locale, 0);
      await sendMessage(target, view.text, view.replyMarkup, {
        parseMode: "HTML",
      });
      return;
    }
    case "services": {
      const view = servicesView(locale);
      await sendMessage(target, view.text, view.replyMarkup, {
        parseMode: "HTML",
      });
      return;
    }
    case "credentials":
    case "creds": {
      const view = credentialsView(locale);
      await sendMessage(target, view.text, view.replyMarkup, {
        parseMode: "HTML",
      });
      return;
    }
    case "contact": {
      const view = contactView(locale);
      await sendMessage(target, view.text, view.replyMarkup, {
        parseMode: "HTML",
      });
      return;
    }
    case "language": {
      const requested = args[0]?.toLowerCase();
      if (requested && isLocaleCode(requested)) {
        locale = setUserLocale(target.userId, requested);
        const view = languageUpdatedView(locale);
        await sendMessage(target, view.text, view.replyMarkup, {
          parseMode: "HTML",
        });
        return;
      }
      const view = languageView(locale);
      await sendMessage(target, view.text, view.replyMarkup, {
        parseMode: "HTML",
      });
      return;
    }
    case "hire":
    case "request":
    case "service": {
      await startLeadCaptureFlow(target, locale);
      return;
    }
    case "clear":
    case "reset": {
      clearAiHistory(target.userId);
      const copy = t(locale);
      await sendMessage(target, copy.ai.cleared, mainMenuKeyboard(locale));
      return;
    }
    default: {
      const copy = t(locale);
      await sendMessage(target, copy.unknownCommand, mainMenuKeyboard(locale));
    }
  }
}
