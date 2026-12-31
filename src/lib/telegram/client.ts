/**
 * Zero-dependency, typed Telegram Bot API client.
 *
 * - Server-side only: reads TELEGRAM_BOT_TOKEN from the environment.
 * - Known Bot API methods are strongly typed; any newer/future Bot API method
 *   can be called through the generic string-method overload.
 * - Includes per-request timeouts, bounded retries for transient failures
 *   (network errors, timeouts, HTTP 429/5xx) and secret-safe error handling.
 */

const DEFAULT_API_BASE_URL = "https://api.telegram.org";
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_RETRIES = 2;
const DEFAULT_RETRY_BASE_DELAY_MS = 400;
const MAX_RETRY_DELAY_MS = 5_000;
const MAX_RETRY_AFTER_MS = 30_000;
const MAX_ERROR_TEXT_LENGTH = 400;
const MAX_RETRIES_LIMIT = 5;

/* ------------------------------ API primitives ----------------------------- */

export type TelegramAllowedUpdate =
  | "message"
  | "edited_message"
  | "channel_post"
  | "edited_channel_post"
  | "business_connection"
  | "business_message"
  | "edited_business_message"
  | "deleted_business_messages"
  | "message_reaction"
  | "message_reaction_count"
  | "inline_query"
  | "chosen_inline_result"
  | "callback_query"
  | "shipping_query"
  | "pre_checkout_query"
  | "purchased_paid_media"
  | "poll"
  | "poll_answer"
  | "my_chat_member"
  | "chat_member"
  | "chat_join_request"
  | "chat_boost"
  | "removed_chat_boost";

export interface TelegramUser {
  id: number;
  is_bot: boolean;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
  added_to_attachment_menu?: boolean;
  can_join_groups?: boolean;
  can_read_all_group_messages?: boolean;
  supports_inline_queries?: boolean;
  can_connect_to_business?: boolean;
  has_main_web_app?: boolean;
}

export interface TelegramChat {
  id: number;
  type: "private" | "group" | "supergroup" | "channel";
  title?: string;
  username?: string;
  first_name?: string;
  last_name?: string;
  [key: string]: unknown;
}

export interface TelegramMessage {
  message_id: number;
  date: number;
  chat: TelegramChat;
  from?: TelegramUser;
  text?: string;
  business_connection_id?: string;
  [key: string]: unknown;
}

export interface TelegramWebAppInfo {
  url: string;
}

export type TelegramMenuButton =
  | { type: "default" }
  | { type: "commands" }
  | {
      type: "web_app";
      text: string;
      web_app: TelegramWebAppInfo;
    };

export interface TelegramBotCommand {
  command: string;
  description: string;
}

export interface TelegramBotCommandScope {
  type: string;
  chat_id?: number | string;
  user_id?: number;
  [key: string]: unknown;
}

export interface TelegramWebhookInfo {
  url: string;
  has_custom_certificate: boolean;
  pending_update_count: number;
  ip_address?: string;
  last_error_date?: number;
  last_error_message?: string;
  last_synchronization_error_date?: number;
  max_connections?: number;
  allowed_updates?: TelegramAllowedUpdate[];
}

export interface TelegramFile {
  file_id: string;
  file_unique_id: string;
  file_size?: number;
  file_path?: string;
}

export interface TelegramInlineQueryResult {
  type: string;
  id: string;
  [key: string]: unknown;
}

export type TelegramChatAction =
  | "typing"
  | "upload_photo"
  | "record_video"
  | "upload_video"
  | "record_voice"
  | "upload_voice"
  | "upload_document"
  | "choose_sticker"
  | "find_location"
  | "record_video_note"
  | "upload_video_note"
  | (string & {});

export interface TelegramResponseParameters {
  migrate_to_chat_id?: number;
  retry_after?: number;
  [key: string]: unknown;
}

export type TelegramReplyMarkup = Record<string, unknown>;

/** Base payload with an open index signature so new optional Bot API fields stay accepted. */
export interface TelegramBasePayload {
  [key: string]: unknown;
}

/* ------------------------------- Payloads --------------------------------- */

export interface TelegramSetWebhookPayload extends TelegramBasePayload {
  url: string;
  secret_token?: string;
  allowed_updates?: readonly TelegramAllowedUpdate[];
  drop_pending_updates?: boolean;
  max_connections?: number;
  ip_address?: string;
}

export interface TelegramDeleteWebhookPayload extends TelegramBasePayload {
  drop_pending_updates?: boolean;
}

export type TelegramGetWebhookInfoPayload = Record<string, never>;

export interface TelegramSetMyDescriptionPayload extends TelegramBasePayload {
  description?: string;
  language_code?: string;
}

export interface TelegramSetMyShortDescriptionPayload extends TelegramBasePayload {
  short_description?: string;
  language_code?: string;
}

export interface TelegramSetMyCommandsPayload extends TelegramBasePayload {
  commands: readonly TelegramBotCommand[];
  scope?: TelegramBotCommandScope;
  language_code?: string;
}

export interface TelegramSetChatMenuButtonPayload extends TelegramBasePayload {
  chat_id?: number | string;
  menu_button: TelegramMenuButton;
}

export interface TelegramSendMessagePayload extends TelegramBasePayload {
  chat_id: number | string;
  text: string;
  message_thread_id?: number;
  business_connection_id?: string;
  parse_mode?: "HTML" | "MarkdownV2" | "Markdown" | (string & {});
  entities?: readonly Record<string, unknown>[];
  link_preview_options?: Record<string, unknown>;
  disable_notification?: boolean;
  protect_content?: boolean;
  allow_paid_broadcast?: boolean;
  message_effect_id?: string;
  reply_parameters?: Record<string, unknown>;
  reply_markup?: TelegramReplyMarkup;
}

export interface TelegramEditMessageTextPayload extends TelegramBasePayload {
  chat_id?: number | string;
  message_id?: number;
  inline_message_id?: string;
  business_connection_id?: string;
  text: string;
  parse_mode?: "HTML" | "MarkdownV2" | "Markdown" | (string & {});
  entities?: readonly Record<string, unknown>[];
  link_preview_options?: Record<string, unknown>;
  reply_markup?: TelegramReplyMarkup;
}

export interface TelegramAnswerCallbackQueryPayload extends TelegramBasePayload {
  callback_query_id: string;
  text?: string;
  show_alert?: boolean;
  url?: string;
  cache_time?: number;
}

export interface TelegramAnswerInlineQueryPayload extends TelegramBasePayload {
  inline_query_id: string;
  results: readonly TelegramInlineQueryResult[];
  cache_time?: number;
  is_personal?: boolean;
  next_offset?: string;
  button?: Record<string, unknown>;
}

export interface TelegramSendChatActionPayload extends TelegramBasePayload {
  chat_id: number | string;
  action: TelegramChatAction;
  message_thread_id?: number;
  business_connection_id?: string;
}

export interface TelegramGetFilePayload extends TelegramBasePayload {
  file_id: string;
}

/** Maps known Bot API methods to their payload and result types. */
export interface TelegramMethodMap {
  setWebhook: { payload: TelegramSetWebhookPayload; result: true };
  deleteWebhook: { payload: TelegramDeleteWebhookPayload; result: true };
  getWebhookInfo: { payload: TelegramGetWebhookInfoPayload; result: TelegramWebhookInfo };
  setMyDescription: { payload: TelegramSetMyDescriptionPayload; result: true };
  setMyShortDescription: { payload: TelegramSetMyShortDescriptionPayload; result: true };
  setMyCommands: { payload: TelegramSetMyCommandsPayload; result: true };
  setChatMenuButton: { payload: TelegramSetChatMenuButtonPayload; result: true };
  sendMessage: { payload: TelegramSendMessagePayload; result: TelegramMessage };
  editMessageText: { payload: TelegramEditMessageTextPayload; result: TelegramMessage | true };
  answerCallbackQuery: { payload: TelegramAnswerCallbackQueryPayload; result: true };
  answerInlineQuery: { payload: TelegramAnswerInlineQueryPayload; result: true };
  sendChatAction: { payload: TelegramSendChatActionPayload; result: true };
  getFile: { payload: TelegramGetFilePayload; result: TelegramFile };
}

export type TelegramKnownMethod = keyof TelegramMethodMap;

/* --------------------------------- Errors --------------------------------- */

export class TelegramError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "TelegramError";
    this.code = code;
  }
}

export class TelegramConfigError extends TelegramError {
  constructor(message = "TELEGRAM_BOT_TOKEN is not configured.") {
    super("TELEGRAM_CONFIG_ERROR", message);
    this.name = "TelegramConfigError";
  }
}

export class TelegramApiError extends TelegramError {
  readonly method: string;
  readonly errorCode: number;
  readonly description: string;
  readonly parameters?: TelegramResponseParameters;
  readonly retryAfter?: number;

  constructor(
    method: string,
    errorCode: number,
    description: string,
    parameters?: TelegramResponseParameters,
    retryAfter?: number,
  ) {
    super(
      "TELEGRAM_API_ERROR",
      `Telegram ${method} failed (${errorCode}): ${description}`,
    );
    this.name = "TelegramApiError";
    this.method = method;
    this.errorCode = errorCode;
    this.description = description;
    this.parameters = parameters;
    this.retryAfter = retryAfter;
  }

  get retryable(): boolean {
    return this.errorCode === 429 || this.errorCode >= 500;
  }
}

export class TelegramNetworkError extends TelegramError {
  readonly method: string;

  constructor(method: string, message: string) {
    super("TELEGRAM_NETWORK_ERROR", `Telegram ${method} network error: ${message}`);
    this.name = "TelegramNetworkError";
    this.method = method;
  }
}

export class TelegramTimeoutError extends TelegramError {
  readonly method: string;
  readonly timeoutMs: number;

  constructor(method: string, timeoutMs: number) {
    super("TELEGRAM_TIMEOUT", `Telegram ${method} timed out after ${timeoutMs}ms.`);
    this.name = "TelegramTimeoutError";
    this.method = method;
    this.timeoutMs = timeoutMs;
  }
}

export class TelegramAbortError extends TelegramError {
  readonly method: string;

  constructor(method: string) {
    super("TELEGRAM_ABORTED", `Telegram ${method} request was aborted.`);
    this.name = "TelegramAbortError";
    this.method = method;
  }
}

/* -------------------------------- Options --------------------------------- */

export interface TelegramCallOptions {
  /** Per-attempt timeout in milliseconds (default: 10s). */
  timeoutMs?: number;
  /** Number of retries after the first attempt, 0-5 (default: 2). */
  retries?: number;
  /** Base exponential backoff delay in milliseconds (default: 400ms). */
  retryDelayMs?: number;
  /** Optional abort signal for the entire call, including retries. */
  signal?: AbortSignal;
  /** Override API origin (useful for tests or a self-hosted Bot API server). */
  baseUrl?: string;
}

/* ------------------------------- Public API ------------------------------- */

export function callTelegram(
  method: "setWebhook",
  payload: TelegramSetWebhookPayload,
  options?: TelegramCallOptions,
): Promise<true>;
export function callTelegram(
  method: "deleteWebhook",
  payload: TelegramDeleteWebhookPayload,
  options?: TelegramCallOptions,
): Promise<true>;
export function callTelegram(
  method: "getWebhookInfo",
  payload?: TelegramGetWebhookInfoPayload,
  options?: TelegramCallOptions,
): Promise<TelegramWebhookInfo>;
export function callTelegram(
  method: "setMyDescription",
  payload: TelegramSetMyDescriptionPayload,
  options?: TelegramCallOptions,
): Promise<true>;
export function callTelegram(
  method: "setMyShortDescription",
  payload: TelegramSetMyShortDescriptionPayload,
  options?: TelegramCallOptions,
): Promise<true>;
export function callTelegram(
  method: "setMyCommands",
  payload: TelegramSetMyCommandsPayload,
  options?: TelegramCallOptions,
): Promise<true>;
export function callTelegram(
  method: "setChatMenuButton",
  payload: TelegramSetChatMenuButtonPayload,
  options?: TelegramCallOptions,
): Promise<true>;
export function callTelegram(
  method: "sendMessage",
  payload: TelegramSendMessagePayload,
  options?: TelegramCallOptions,
): Promise<TelegramMessage>;
export function callTelegram(
  method: "editMessageText",
  payload: TelegramEditMessageTextPayload,
  options?: TelegramCallOptions,
): Promise<TelegramMessage | true>;
export function callTelegram(
  method: "answerCallbackQuery",
  payload: TelegramAnswerCallbackQueryPayload,
  options?: TelegramCallOptions,
): Promise<true>;
export function callTelegram(
  method: "answerInlineQuery",
  payload: TelegramAnswerInlineQueryPayload,
  options?: TelegramCallOptions,
): Promise<true>;
export function callTelegram(
  method: "sendChatAction",
  payload: TelegramSendChatActionPayload,
  options?: TelegramCallOptions,
): Promise<true>;
export function callTelegram(
  method: "getFile",
  payload: TelegramGetFilePayload,
  options?: TelegramCallOptions,
): Promise<TelegramFile>;
/**
 * Generic/extensible overload for any current or future Bot API method.
 * Example: `callTelegram<MyResult>("customMethod", { ... })`.
 */
export function callTelegram<T = unknown>(
  method: string,
  payload?: Record<string, unknown>,
  options?: TelegramCallOptions,
): Promise<T>;
export function callTelegram(
  method: string,
  payload: Record<string, unknown> = {},
  options: TelegramCallOptions = {},
): Promise<unknown> {
  return callTelegramInternal(method, payload, options);
}

/* ------------------------------ Implementation ---------------------------- */

async function callTelegramInternal<T>(
  method: string,
  payload: Record<string, unknown>,
  options: TelegramCallOptions,
): Promise<T> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) throw new TelegramConfigError();

  const baseUrl = (options.baseUrl ?? DEFAULT_API_BASE_URL).replace(/\/+$/, "");
  const retries = clampInt(options.retries, DEFAULT_RETRIES, 0, MAX_RETRIES_LIMIT);
  const baseDelayMs = clampInt(options.retryDelayMs, DEFAULT_RETRY_BASE_DELAY_MS, 0, 10_000);

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await requestOnce<T>(method, payload, options, token, baseUrl);
    } catch (error) {
      if (!isRetryable(error) || attempt >= retries) throw error;
      if (options.signal?.aborted) throw new TelegramAbortError(method);

      const delayMs = retryDelay(error, attempt, baseDelayMs);
      if (delayMs > 0) await sleep(delayMs);
    }
  }

  throw new TelegramError("TELEGRAM_UNKNOWN_ERROR", `Telegram ${method} failed.`);
}

async function requestOnce<T>(
  method: string,
  payload: Record<string, unknown>,
  options: TelegramCallOptions,
  token: string,
  baseUrl: string,
): Promise<T> {
  if (options.signal?.aborted) throw new TelegramAbortError(method);

  const timeoutMs = clampInt(options.timeoutMs, DEFAULT_TIMEOUT_MS, 1, 120_000);
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (options.signal) {
    options.signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  let status = 0;
  let rawText = "";

  try {
    const response = await fetch(
      `${baseUrl}/bot${token}/${encodeURIComponent(method)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
        cache: "no-store",
      },
    );
    status = response.status;
    rawText = await response.text();
  } catch (error) {
    if (timedOut) throw new TelegramTimeoutError(method, timeoutMs);
    if (options.signal?.aborted) throw new TelegramAbortError(method);
    const message = error instanceof Error ? error.message : String(error);
    throw new TelegramNetworkError(method, redact(message, token));
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", onExternalAbort);
  }

  let parsed: unknown = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }

  if (isRecord(parsed)) {
    if (parsed.ok === true) {
      return parsed.result as T;
    }

    if (parsed.ok === false) {
      const errorSource = isRecord(parsed.error) ? parsed.error : {};
      const errorCode =
        typeof parsed.error_code === "number"
          ? parsed.error_code
          : typeof (errorSource as { code?: unknown }).code === "number"
            ? (errorSource as { code: number }).code
            : status || 502;
      const descriptionSource =
        typeof parsed.description === "string"
          ? parsed.description
          : typeof (errorSource as { message?: unknown }).message === "string"
            ? (errorSource as { message: string }).message
            : undefined;
      const description = descriptionSource
        ? redact(descriptionSource, token)
        : `Telegram request failed with HTTP ${status}.`;
      const parameters = isRecord(parsed.parameters)
        ? (parsed.parameters as TelegramResponseParameters)
        : undefined;
      const retryAfter =
        typeof parameters?.retry_after === "number" && parameters.retry_after >= 0
          ? parameters.retry_after
          : undefined;

      throw new TelegramApiError(
        method,
        errorCode,
        description.slice(0, MAX_ERROR_TEXT_LENGTH),
        parameters,
        retryAfter,
      );
    }
  }

  const snippet = rawText ? redact(rawText, token).slice(0, MAX_ERROR_TEXT_LENGTH) : "";
  throw new TelegramApiError(
    method,
    status || 502,
    `Unexpected Telegram response${snippet ? `: ${snippet}` : "."}`,
  );
}

function isRetryable(error: unknown): boolean {
  if (error instanceof TelegramApiError) return error.retryable;
  return (
    error instanceof TelegramNetworkError || error instanceof TelegramTimeoutError
  );
}

function retryDelay(error: unknown, attempt: number, baseDelayMs: number): number {
  if (
    error instanceof TelegramApiError &&
    typeof error.retryAfter === "number" &&
    error.retryAfter >= 0
  ) {
    return Math.min(error.retryAfter * 1000, MAX_RETRY_AFTER_MS);
  }
  return Math.min(baseDelayMs * 2 ** attempt, MAX_RETRY_DELAY_MS);
}

function clampInt(
  value: number | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Remove the bot token from any text before it reaches logs or thrown errors. */
function redact(text: string, token: string): string {
  if (!token) return text;
  return text.split(token).join("[REDACTED]").split(encodeURIComponent(token)).join("[REDACTED]");
}
