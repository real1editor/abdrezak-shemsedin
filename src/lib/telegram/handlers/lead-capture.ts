/**
 * In-chat "Hire / Request Service" lead-capture flow.
 *
 * Steps:
 *   1. Choose a service category (inline buttons)
 *   2. Describe the project brief / scope (free text)
 *   3. Share a contact handle / email / phone (free text or Telegram @username)
 *
 * On completion the lead is forwarded as an HTML alert card to the admin chat
 * (`TELEGRAM_ADMIN_CHAT_ID || TELEGRAM_CHAT_ID`) with one-tap reply links.
 */

import { callTelegram } from "../client";
import { escapeHtml, resolveAdminChatId } from "../config";
import {
  LOCALE_DISPLAY_NAMES,
  formatMessage,
  t,
  type LocaleCode,
} from "../i18n";
import {
  clearLeadCapture,
  getLeadCapture,
  isLeadServiceCategory,
  setLeadCaptureCategory,
  setLeadCaptureContact,
  setLeadCaptureScope,
  startLeadCapture,
  type LeadCaptureState,
  type LeadServiceCategory,
} from "../session";
import {
  completedName,
  leadCancelKeyboard,
  leadCategoryView,
  leadContactKeyboard,
  leadContactView,
  leadScopeView,
  mainMenuKeyboard,
} from "../views";
import {
  editOrSendMessage,
  sendMessage,
  type HandlerTarget,
} from "../ui";

const MIN_TEXT_LENGTH = 3;
const MAX_SCOPE_LENGTH = 4000;
const MAX_CONTACT_LENGTH = 300;

const ADMIN_SERVICE_LABELS: Record<LeadServiceCategory, string> = {
  web: "Web / Mini App",
  ai: "AI Agent / Bot",
  network: "Networking / Engineering",
  creative: "Creative / Video",
  other: "Other",
};

/* --------------------------------- Flow ----------------------------------- */

export async function startLeadCaptureFlow(
  target: HandlerTarget,
  locale: LocaleCode,
  options: { messageId?: number } = {},
): Promise<void> {
  clearLeadCapture(target.userId);
  startLeadCapture(target.userId);
  const view = leadCategoryView(locale);
  await editOrSendMessage(
    target,
    options.messageId,
    view.text,
    view.replyMarkup,
  );
}

export async function handleLeadCategorySelection(
  target: HandlerTarget,
  locale: LocaleCode,
  rawCategory: string,
  messageId?: number,
): Promise<void> {
  const copy = t(locale);
  if (!isLeadServiceCategory(rawCategory)) {
    const view = leadCategoryView(locale);
    await editOrSendMessage(
      target,
      messageId,
      `${copy.lead.invalidCategory}\n\n${view.text}`,
      view.replyMarkup,
    );
    return;
  }

  setLeadCaptureCategory(target.userId, rawCategory);
  const view = leadScopeView(locale, rawCategory);
  await editOrSendMessage(target, messageId, view.text, view.replyMarkup);
}

export async function handleLeadTextInput(
  target: HandlerTarget,
  locale: LocaleCode,
  lead: LeadCaptureState,
  text: string,
): Promise<void> {
  const copy = t(locale);
  const trimmed = text.trim();

  if (lead.step === "choose_category" || !lead.serviceCategory) {
    const view = leadCategoryView(locale);
    await sendMessage(target, view.text, view.replyMarkup);
    return;
  }

  if (lead.step === "project_scope") {
    if (
      trimmed.length < MIN_TEXT_LENGTH ||
      trimmed.length > MAX_SCOPE_LENGTH
    ) {
      await sendMessage(
        target,
        copy.lead.invalidScope,
        leadCancelKeyboard(locale),
      );
      return;
    }
    const updated = setLeadCaptureScope(target.userId, trimmed);
    if (!updated || !updated.serviceCategory) {
      await sendMessage(target, copy.lead.expired, mainMenuKeyboard(locale));
      return;
    }
    const view = leadContactView(
      locale,
      updated.serviceCategory,
      trimmed,
      target.username,
    );
    await sendMessage(target, view.text, view.replyMarkup);
    return;
  }

  // lead.step === "contact"
  if (
    trimmed.length < MIN_TEXT_LENGTH ||
    trimmed.length > MAX_CONTACT_LENGTH
  ) {
    await sendMessage(
      target,
      copy.lead.invalidContact,
      leadContactKeyboard(locale, target.username),
    );
    return;
  }

  const updated = setLeadCaptureContact(target.userId, trimmed);
  if (
    !updated ||
    !updated.serviceCategory ||
    !updated.projectScope
  ) {
    await sendMessage(target, copy.lead.expired, mainMenuKeyboard(locale));
    return;
  }

  await completeLeadCapture(target, locale, {
    category: updated.serviceCategory,
    scope: updated.projectScope,
    contact: trimmed,
  });
}

export async function handleLeadUseUsername(
  target: HandlerTarget,
  locale: LocaleCode,
  messageId?: number,
): Promise<void> {
  const copy = t(locale);
  const lead = getLeadCapture(target.userId);
  if (
    !target.username ||
    !lead ||
    !lead.serviceCategory ||
    !lead.projectScope
  ) {
    await editOrSendMessage(
      target,
      messageId,
      copy.lead.expired,
      mainMenuKeyboard(locale),
    );
    return;
  }

  const contact = `@${target.username}`;
  setLeadCaptureContact(target.userId, contact);
  await completeLeadCapture(target, locale, {
    category: lead.serviceCategory,
    scope: lead.projectScope,
    contact,
  });
}

export async function handleLeadCancel(
  target: HandlerTarget,
  locale: LocaleCode,
  options: { messageId?: number; fromCommand?: boolean } = {},
): Promise<void> {
  const copy = t(locale);
  const hadActive = clearLeadCapture(target.userId);

  if (!hadActive && options.fromCommand) {
    await sendMessage(target, copy.nothingToCancel, mainMenuKeyboard(locale));
    return;
  }

  const text = copy.lead.cancelled;
  if (options.messageId !== undefined) {
    await editOrSendMessage(target, options.messageId, text, mainMenuKeyboard(locale));
  } else {
    await sendMessage(target, text, mainMenuKeyboard(locale));
  }
}

async function completeLeadCapture(
  target: HandlerTarget,
  locale: LocaleCode,
  data: {
    category: LeadServiceCategory;
    scope: string;
    contact: string;
  },
): Promise<void> {
  clearLeadCapture(target.userId);

  await sendAdminLeadAlert({
    target,
    locale,
    category: data.category,
    scope: data.scope,
    contact: data.contact,
  });

  const copy = t(locale);
  const confirmation = formatMessage(copy.lead.completed, {
    name: completedName(locale, target.firstName),
  });
  await sendMessage(target, confirmation, mainMenuKeyboard(locale));
}

/* ------------------------------ Admin alert ------------------------------- */

export interface LeadAlertInput {
  target: HandlerTarget;
  locale: LocaleCode;
  category: LeadServiceCategory;
  scope: string;
  contact: string;
}

export function buildAdminLeadAlertText(input: LeadAlertInput): string {
  const { target, locale, category, scope, contact } = input;
  const fullName =
    [target.firstName, target.lastName]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(" ") || "Telegram user";
  const username = target.username?.trim();
  const localeName = LOCALE_DISPLAY_NAMES[locale] ?? locale;

  const replyLinks: string[] = [
    `<a href="tg://user?id=${target.userId}">Message on Telegram</a>`,
  ];
  if (username) {
    const encodedUsername = encodeURIComponent(username);
    replyLinks.push(
      `<a href="https://t.me/${encodedUsername}">t.me/${escapeHtml(username)}</a>`,
    );
  }

  return [
    "🔔 <b>New Service Request</b>",
    "",
    `<b>Client:</b> ${escapeHtml(fullName)}`,
    `<b>Telegram ID:</b> <code>${target.userId}</code>`,
    `<b>Username:</b> ${username ? `@${escapeHtml(username)}` : "—"}`,
    `<b>Language:</b> ${escapeHtml(localeName)} (${locale})`,
    "",
    `<b>Service:</b> ${escapeHtml(ADMIN_SERVICE_LABELS[category])}`,
    `<b>Scope:</b>\n${escapeHtml(scope)}`,
    `<b>Contact:</b> ${escapeHtml(contact)}`,
    "",
    `<b>Reply directly:</b> ${replyLinks.join(" · ")}`,
  ].join("\n");
}

export async function sendAdminLeadAlert(
  input: LeadAlertInput,
): Promise<boolean> {
  const adminChatId = resolveAdminChatId();
  if (!adminChatId) {
    console.error(
      "[telegram] TELEGRAM_ADMIN_CHAT_ID / TELEGRAM_CHAT_ID is not configured; lead alert skipped.",
    );
    return false;
  }

  try {
    await callTelegram("sendMessage", {
      chat_id: adminChatId,
      text: buildAdminLeadAlertText(input),
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
    });
    return true;
  } catch (error) {
    console.error(
      "[telegram] Failed to forward lead alert to admin chat:",
      error instanceof Error ? error.message : error,
    );
    return false;
  }
}
