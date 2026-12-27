/**
 * Lightweight, resilient per-user conversation state store.
 *
 * - Stores language preference and multi-step lead-capture state.
 * - Lazy TTL cleanup keeps memory bounded in long-lived server processes.
 * - Serverless instances can cold-start between updates, so all navigation
 *   callbacks carry their own context in `callback_data`; if in-memory state is
 *   missing, handlers reconstruct what they can and gracefully prompt a restart
 *   for text-only steps.
 */

import {
  DEFAULT_LOCALE,
  detectLocaleFromTelegram,
  isLocaleCode,
  type LocaleCode,
} from "./i18n";

export type LeadServiceCategory =
  | "web"
  | "ai"
  | "network"
  | "creative"
  | "other";

export const LEAD_SERVICE_CATEGORIES: readonly LeadServiceCategory[] = [
  "web",
  "ai",
  "network",
  "creative",
  "other",
];

export function isLeadServiceCategory(
  value: unknown,
): value is LeadServiceCategory {
  return (
    typeof value === "string" &&
    (LEAD_SERVICE_CATEGORIES as readonly string[]).includes(value)
  );
}

export type LeadCaptureStep = "choose_category" | "project_scope" | "contact";

export interface LeadCaptureState {
  step: LeadCaptureStep;
  serviceCategory?: LeadServiceCategory;
  projectScope?: string;
  contactHandle?: string;
}

export interface AiChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface StoredLeadCapture extends LeadCaptureState {
  updatedAt: number;
}

interface StoredAiHistory {
  messages: AiChatMessage[];
  updatedAt: number;
}

interface StoredSession {
  userId: string;
  locale?: LocaleCode;
  leadCapture?: StoredLeadCapture;
  aiHistory?: StoredAiHistory;
  updatedAt: number;
}

/** Whole-session TTL (language preference etc.). */
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
/** Lead-capture state TTL — abandoned flows expire quickly. */
export const LEAD_CAPTURE_TTL_MS = 30 * 60 * 1000;
/** Rolling AI chat memory TTL — short-term follow-up context. */
export const AI_HISTORY_TTL_MS = 30 * 60 * 1000;
/** Keep the last 8 turns (user + assistant = 16 messages). */
export const MAX_AI_HISTORY_MESSAGES = 16;
const MAX_TRACKED_SESSIONS = 1000;

const sessions = new Map<string, StoredSession>();

function sessionKey(userId: number | string): string {
  return String(userId);
}

function pruneExpired(now = Date.now()): void {
  for (const [key, session] of sessions) {
    if (now - session.updatedAt > SESSION_TTL_MS) {
      sessions.delete(key);
      continue;
    }
    if (
      session.leadCapture &&
      now - session.leadCapture.updatedAt > LEAD_CAPTURE_TTL_MS
    ) {
      delete session.leadCapture;
    }
    if (
      session.aiHistory &&
      now - session.aiHistory.updatedAt > AI_HISTORY_TTL_MS
    ) {
      delete session.aiHistory;
    }
  }
}

function ensureSession(userId: number | string, now = Date.now()): StoredSession {
  const key = sessionKey(userId);
  if (sessions.size > MAX_TRACKED_SESSIONS) pruneExpired(now);
  let session = sessions.get(key);
  if (!session) {
    session = { userId: key, updatedAt: now };
    sessions.set(key, session);
  }
  return session;
}

function toPublicLead(lead: StoredLeadCapture): LeadCaptureState {
  return {
    step: lead.step,
    serviceCategory: lead.serviceCategory,
    projectScope: lead.projectScope,
    contactHandle: lead.contactHandle,
  };
}

/* ------------------------------- Language --------------------------------- */

/**
 * Resolve the effective locale for a user. On first contact the Telegram
 * `language_code` is auto-detected and persisted; afterwards any explicit
 * `/language` choice wins.
 */
export function resolveUserLocale(
  userId: number | string,
  telegramLanguageCode?: string | null,
): LocaleCode {
  const now = Date.now();
  pruneExpired(now);
  const session = ensureSession(userId, now);
  if (session.locale && isLocaleCode(session.locale)) {
    return session.locale;
  }
  const detected = detectLocaleFromTelegram(telegramLanguageCode);
  session.locale = detected;
  session.updatedAt = now;
  return detected;
}

export function setUserLocale(
  userId: number | string,
  locale: LocaleCode,
): LocaleCode {
  const now = Date.now();
  pruneExpired(now);
  const session = ensureSession(userId, now);
  session.locale = isLocaleCode(locale) ? locale : DEFAULT_LOCALE;
  session.updatedAt = now;
  return session.locale;
}

export function getStoredLocale(userId: number | string): LocaleCode | undefined {
  pruneExpired();
  const session = sessions.get(sessionKey(userId));
  if (!session || !session.locale || !isLocaleCode(session.locale)) {
    return undefined;
  }
  return session.locale;
}

/* ------------------------------ Lead capture ------------------------------ */

export function getLeadCapture(
  userId: number | string,
): LeadCaptureState | undefined {
  const now = Date.now();
  pruneExpired(now);
  const session = sessions.get(sessionKey(userId));
  if (!session?.leadCapture) return undefined;
  if (now - session.leadCapture.updatedAt > LEAD_CAPTURE_TTL_MS) {
    delete session.leadCapture;
    return undefined;
  }
  return toPublicLead(session.leadCapture);
}

export function startLeadCapture(
  userId: number | string,
  category?: LeadServiceCategory,
): LeadCaptureState {
  const now = Date.now();
  pruneExpired(now);
  const session = ensureSession(userId, now);
  const lead: StoredLeadCapture = category
    ? { step: "project_scope", serviceCategory: category, updatedAt: now }
    : { step: "choose_category", updatedAt: now };
  session.leadCapture = lead;
  session.updatedAt = now;
  return toPublicLead(lead);
}

export function setLeadCaptureCategory(
  userId: number | string,
  category: LeadServiceCategory,
): LeadCaptureState {
  const now = Date.now();
  pruneExpired(now);
  const session = ensureSession(userId, now);
  const current = session.leadCapture;
  const next: StoredLeadCapture = {
    step: "project_scope",
    serviceCategory: category,
    projectScope: current?.projectScope,
    contactHandle: current?.contactHandle,
    updatedAt: now,
  };
  session.leadCapture = next;
  session.updatedAt = now;
  return toPublicLead(next);
}

export function setLeadCaptureScope(
  userId: number | string,
  projectScope: string,
): LeadCaptureState | undefined {
  const now = Date.now();
  pruneExpired(now);
  const session = sessions.get(sessionKey(userId));
  if (!session?.leadCapture) return undefined;
  if (now - session.leadCapture.updatedAt > LEAD_CAPTURE_TTL_MS) {
    delete session.leadCapture;
    return undefined;
  }
  session.leadCapture = {
    ...session.leadCapture,
    step: "contact",
    projectScope,
    updatedAt: now,
  };
  session.updatedAt = now;
  return toPublicLead(session.leadCapture);
}

export function setLeadCaptureContact(
  userId: number | string,
  contactHandle: string,
): LeadCaptureState | undefined {
  const now = Date.now();
  pruneExpired(now);
  const session = sessions.get(sessionKey(userId));
  if (!session?.leadCapture) return undefined;
  if (now - session.leadCapture.updatedAt > LEAD_CAPTURE_TTL_MS) {
    delete session.leadCapture;
    return undefined;
  }
  session.leadCapture = {
    ...session.leadCapture,
    contactHandle,
    updatedAt: now,
  };
  session.updatedAt = now;
  return toPublicLead(session.leadCapture);
}

export function clearLeadCapture(userId: number | string): boolean {
  const session = sessions.get(sessionKey(userId));
  if (!session?.leadCapture) return false;
  delete session.leadCapture;
  session.updatedAt = Date.now();
  return true;
}

/* ----------------------------- AI conversation ---------------------------- */

export function getAiHistory(userId: number | string): AiChatMessage[] {
  const now = Date.now();
  pruneExpired(now);
  const session = sessions.get(sessionKey(userId));
  const history = session?.aiHistory;
  if (!history) return [];
  if (now - history.updatedAt > AI_HISTORY_TTL_MS) {
    delete session?.aiHistory;
    return [];
  }
  return history.messages.map((message) => ({
    role: message.role,
    content: message.content,
  }));
}

export function appendAiHistory(
  userId: number | string,
  entries: readonly AiChatMessage[],
): AiChatMessage[] {
  if (entries.length === 0) return getAiHistory(userId);
  const now = Date.now();
  pruneExpired(now);
  const session = ensureSession(userId, now);
  const existing =
    session.aiHistory && now - session.aiHistory.updatedAt <= AI_HISTORY_TTL_MS
      ? session.aiHistory.messages
      : [];
  const merged = [...existing, ...entries]
    .filter(
      (message) =>
        (message.role === "user" || message.role === "assistant") &&
        typeof message.content === "string" &&
        message.content.length > 0,
    )
    .slice(-MAX_AI_HISTORY_MESSAGES);
  session.aiHistory = { messages: merged, updatedAt: now };
  session.updatedAt = now;
  return getAiHistory(userId);
}

export function clearAiHistory(userId: number | string): boolean {
  const session = sessions.get(sessionKey(userId));
  if (!session?.aiHistory) return false;
  delete session.aiHistory;
  session.updatedAt = Date.now();
  return true;
}

/** Test helper: wipe all in-memory sessions. */
export function clearAllSessions(): void {
  sessions.clear();
}
