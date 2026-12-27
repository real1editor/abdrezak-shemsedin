/**
 * Strict server-side Telegram Mini App `initData` verification.
 *
 * Telegram signs the URL-encoded `initData` payload with HMAC-SHA256 using a
 * secret derived from the bot token:
 *
 *   secret_key = HMAC_SHA256(key = "WebAppData", data = bot_token)
 *   hash       = HMAC_SHA256(key = secret_key, data = data_check_string)
 *
 * where `data_check_string` is every field except `hash`, sorted by key, joined
 * with `\n`. This module validates that signature with a timing-safe comparison
 * and rejects stale (replayed) or future-dated payloads via `auth_date`.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

const DEFAULT_MAX_AGE_SECONDS = 24 * 60 * 60;
const MAX_FUTURE_SKEW_SECONDS = 60;
const MAX_INIT_DATA_LENGTH = 16_384;

export interface TelegramInitDataUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
  photo_url?: string;
  allows_write_to_pm?: boolean;
  added_to_attachment_menu?: boolean;
  [key: string]: unknown;
}

export interface VerifiedTelegramInitData {
  user: TelegramInitDataUser;
  authDate: number;
  queryId?: string;
  startParam?: string;
  chatInstance?: string;
  chatType?: string;
  canSendAfter?: number;
  receiver?: string;
  signature?: string;
  fields: Record<string, string>;
}

export type TelegramInitDataErrorCode =
  | "missing_bot_token"
  | "missing_init_data"
  | "invalid_init_data"
  | "missing_hash"
  | "invalid_hash"
  | "hash_mismatch"
  | "missing_auth_date"
  | "invalid_auth_date"
  | "expired_auth_date"
  | "future_auth_date"
  | "missing_user"
  | "invalid_user";

export type TelegramInitDataVerificationResult =
  | { valid: true; data: VerifiedTelegramInitData }
  | { valid: false; code: TelegramInitDataErrorCode; error: string };

function failure(
  code: TelegramInitDataErrorCode,
  error: string,
): TelegramInitDataVerificationResult {
  return { valid: false, code, error };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Build the canonical `data_check_string` used by Telegram's HMAC signature.
 * Duplicate keys are rejected separately by the verifier.
 */
export function buildInitDataCheckString(
  params: URLSearchParams | Record<string, string>,
): string {
  const entries =
    params instanceof URLSearchParams
      ? [...params.entries()]
      : Object.entries(params);
  return entries
    .filter(([key]) => key !== "hash")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
}

/** Derive Telegram's signing key from the bot token. */
export function deriveInitDataSecretKey(botToken: string): Buffer {
  return createHmac("sha256", "WebAppData").update(botToken, "utf8").digest();
}

/** Compute the hex HMAC-SHA256 signature for a `data_check_string`. */
export function computeInitDataHash(
  dataCheckString: string,
  botToken: string,
): string {
  return createHmac("sha256", deriveInitDataSecretKey(botToken))
    .update(dataCheckString, "utf8")
    .digest("hex");
}

function timingSafeHexEqual(provided: string, expected: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(provided)) return false;
  const providedBytes = Buffer.from(provided.toLowerCase(), "hex");
  const expectedBytes = Buffer.from(expected.toLowerCase(), "hex");
  if (providedBytes.length !== expectedBytes.length) return false;
  return timingSafeEqual(providedBytes, expectedBytes);
}

/**
 * Validate Telegram Mini App `initData`.
 *
 * @param initData Raw `WebApp.initData` string (URL-encoded query payload).
 * @param botToken Telegram bot token used to derive the HMAC secret.
 * @param maxAgeSeconds Maximum allowed age of `auth_date` (default 24 hours).
 */
export function verifyTelegramInitData(
  initData: string,
  botToken: string,
  maxAgeSeconds = DEFAULT_MAX_AGE_SECONDS,
): TelegramInitDataVerificationResult {
  if (typeof botToken !== "string" || !botToken.trim()) {
    return failure("missing_bot_token", "Telegram bot token is not configured.");
  }
  if (typeof initData !== "string" || !initData.trim()) {
    return failure("missing_init_data", "Telegram initData is missing.");
  }

  const trimmed = initData.trim();
  if (trimmed.length > MAX_INIT_DATA_LENGTH) {
    return failure("invalid_init_data", "Telegram initData is too large.");
  }

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(trimmed);
  } catch {
    return failure("invalid_init_data", "Telegram initData is malformed.");
  }

  // Reject duplicate keys so an attacker cannot smuggle two values past the
  // canonical check-string builder and the field reader.
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (seen.has(key)) {
      return failure(
        "invalid_init_data",
        "Telegram initData contains duplicate fields.",
      );
    }
    seen.add(key);
  }

  const providedHash = params.get("hash")?.trim();
  if (!providedHash) {
    return failure("missing_hash", "Telegram initData hash is missing.");
  }
  if (!/^[0-9a-f]{64}$/i.test(providedHash)) {
    return failure("invalid_hash", "Telegram initData hash is malformed.");
  }

  const dataCheckString = buildInitDataCheckString(params);
  const expectedHash = computeInitDataHash(dataCheckString, botToken.trim());
  if (!timingSafeHexEqual(providedHash, expectedHash)) {
    return failure("hash_mismatch", "Telegram initData signature is invalid.");
  }

  const authDateRaw = params.get("auth_date")?.trim();
  if (!authDateRaw) {
    return failure("missing_auth_date", "Telegram initData auth_date is missing.");
  }
  if (!/^\d+$/.test(authDateRaw)) {
    return failure(
      "invalid_auth_date",
      "Telegram initData auth_date is invalid.",
    );
  }

  const authDate = Number(authDateRaw);
  if (!Number.isSafeInteger(authDate) || authDate <= 0) {
    return failure(
      "invalid_auth_date",
      "Telegram initData auth_date is invalid.",
    );
  }

  const effectiveMaxAge =
    Number.isFinite(maxAgeSeconds) && maxAgeSeconds > 0
      ? maxAgeSeconds
      : DEFAULT_MAX_AGE_SECONDS;
  const nowSeconds = Math.floor(Date.now() / 1000);
  const ageSeconds = nowSeconds - authDate;

  // Staleness / replay protection: only freshly signed payloads are accepted.
  if (ageSeconds > effectiveMaxAge) {
    return failure(
      "expired_auth_date",
      "Telegram initData has expired. Reopen the Mini App to continue.",
    );
  }
  if (ageSeconds < -MAX_FUTURE_SKEW_SECONDS) {
    return failure(
      "future_auth_date",
      "Telegram initData auth_date is in the future.",
    );
  }

  const userRaw = params.get("user");
  if (!userRaw) {
    return failure("missing_user", "Telegram initData user is missing.");
  }

  let parsedUser: unknown;
  try {
    parsedUser = JSON.parse(userRaw);
  } catch {
    return failure("invalid_user", "Telegram initData user is malformed.");
  }
  if (
    !isPlainRecord(parsedUser) ||
    typeof parsedUser.id !== "number" ||
    !Number.isFinite(parsedUser.id) ||
    parsedUser.id <= 0
  ) {
    return failure("invalid_user", "Telegram initData user is invalid.");
  }

  const fields: Record<string, string> = {};
  for (const [key, value] of params.entries()) {
    fields[key] = value;
  }

  const queryId = params.get("query_id") ?? undefined;
  const startParam = params.get("start_param") ?? undefined;
  const chatInstance = params.get("chat_instance") ?? undefined;
  const chatType = params.get("chat_type") ?? undefined;
  const signature = params.get("signature") ?? undefined;
  const receiver = params.get("receiver") ?? undefined;
  const canSendAfterRaw = params.get("can_send_after");
  const canSendAfter =
    canSendAfterRaw && /^\d+$/.test(canSendAfterRaw)
      ? Number(canSendAfterRaw)
      : undefined;

  return {
    valid: true,
    data: {
      user: parsedUser as TelegramInitDataUser,
      authDate,
      ...(queryId ? { queryId } : {}),
      ...(startParam ? { startParam } : {}),
      ...(chatInstance ? { chatInstance } : {}),
      ...(chatType ? { chatType } : {}),
      ...(canSendAfter !== undefined ? { canSendAfter } : {}),
      ...(receiver ? { receiver } : {}),
      ...(signature ? { signature } : {}),
      fields,
    },
  };
}
