/**
 * Inline keyboard callback handlers for the Telegram portfolio bot.
 *
 * `answerCallbackQuery` is always sent first so Telegram clears the loading
 * spinner even if subsequent editing or delivery fails.
 */

import { isLocaleCode, t } from "../i18n";
import {
  resolveUserLocale,
  setUserLocale,
} from "../session";
import {
  contactView,
  credentialsView,
  languageUpdatedView,
  languageView,
  pillarDetailView,
  pillarsView,
  projectBySlugView,
  projectsView,
  servicesView,
  welcomeView,
  type ViewContent,
} from "../views";
import {
  answerCallbackQuerySafe,
  callbackMessageId,
  editOrSendMessage,
  targetFromCallback,
  type TelegramCallbackQuery,
} from "../ui";
import {
  handleLeadCancel,
  handleLeadCategorySelection,
  handleLeadUseUsername,
  startLeadCaptureFlow,
} from "./lead-capture";

export async function handleCallbackQuery(
  callbackQuery: TelegramCallbackQuery,
): Promise<void> {
  // Always clear Telegram's loading spinner as the very first action.
  await answerCallbackQuerySafe(callbackQuery.id);

  const data = (callbackQuery.data ?? "").trim();
  if (!data) return;

  const target = targetFromCallback(callbackQuery);
  if (!target) return;

  const locale = resolveUserLocale(target.userId, target.languageCode);
  const messageId = callbackMessageId(callbackQuery);

  const respond = async (view: ViewContent): Promise<void> => {
    await editOrSendMessage(target, messageId, view.text, view.replyMarkup, {
      parseMode: "HTML",
    });
  };

  if (data.startsWith("lang:")) {
    const requested = data.slice("lang:".length).trim().toLowerCase();
    if (!isLocaleCode(requested)) return;
    const newLocale = setUserLocale(target.userId, requested);
    await respond(languageUpdatedView(newLocale));
    return;
  }

  if (data.startsWith("pillar:")) {
    const pillarId = data.slice("pillar:".length);
    const view = pillarDetailView(locale, pillarId);
    await respond(view ?? pillarsView(locale));
    return;
  }

  if (data.startsWith("prj:")) {
    if (data.startsWith("prj:page:")) {
      const parsed = Number.parseInt(data.slice("prj:page:".length), 10);
      const page = Number.isFinite(parsed) ? parsed : 0;
      await respond(projectsView(locale, page));
      return;
    }
    if (data.startsWith("prj:s:")) {
      const slug = data.slice("prj:s:".length);
      const view = projectBySlugView(locale, slug);
      await respond(view ?? projectsView(locale, 0));
      return;
    }
    if (data === "prj:list") {
      await respond(projectsView(locale, 0));
      return;
    }
  }

  if (data.startsWith("lead:")) {
    if (data.startsWith("lead:cat:")) {
      const category = data.slice("lead:cat:".length);
      await handleLeadCategorySelection(target, locale, category, messageId);
      return;
    }
    if (data === "lead:useusername") {
      await handleLeadUseUsername(target, locale, messageId);
      return;
    }
    if (data === "lead:cancel") {
      await handleLeadCancel(target, locale, { messageId });
      return;
    }
    if (data === "lead:start") {
      await startLeadCaptureFlow(target, locale, { messageId });
      return;
    }
  }

  switch (data) {
    case "nav:home":
      await respond(
        welcomeView(locale, target.firstName, {
          businessMode: Boolean(target.businessConnectionId),
        }),
      );
      return;
    case "nav:pillars":
      await respond(pillarsView(locale));
      return;
    case "nav:projects":
      await respond(projectsView(locale, 0));
      return;
    case "nav:services":
      await respond(servicesView(locale));
      return;
    case "nav:credentials":
      await respond(credentialsView(locale));
      return;
    case "nav:contact":
      await respond(contactView(locale));
      return;
    case "nav:language":
      await respond(languageView(locale));
      return;
    case "nav:hire":
      await startLeadCaptureFlow(target, locale, { messageId });
      return;
    case "noop":
    default:
      return;
  }
}

/** Exposed for localized callback toast text when needed by the route. */
export function localizedRateLimitToast(localeCode?: string): string {
  if (isLocaleCode(localeCode)) return t(localeCode).rateLimited;
  return t("en").rateLimited;
}
