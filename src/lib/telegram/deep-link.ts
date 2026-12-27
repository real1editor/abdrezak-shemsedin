/**
 * Pure Telegram Mini App deep-link parsing.
 *
 * Targets can arrive through three channels:
 *   - ordinary query/hash params (`?pillar=ai`, `?project=<slug>`, `?lang=am`)
 *   - Telegram's `tgWebAppStartParam` query/hash parameter
 *   - `WebApp.initDataUnsafe.start_param` / the signed `initData` payload
 *
 * Start-param grammar used by the bot:
 *   - `project_<slug>` -> focus/open a project
 *   - `pillar_<id>`    -> focus a pillar card or open its portfolio
 *   - `hire`           -> jump to the contact / inquiry section
 *
 * Kept free of DOM/React imports so it can be shared by the provider and Node tests.
 */

import type { PillarId } from "@/data/masterPortfolio";
import { isLocaleCode, type LocaleCode } from "@/lib/telegram/i18n";

export const TELEGRAM_PILLAR_IDS: readonly PillarId[] = [
  "ece",
  "fullstack",
  "ai",
  "ml-dl",
  "data",
  "video",
  "digital-ops",
];

export type TelegramDeepLinkAction = "project" | "pillar" | "hire" | "none";

export interface TelegramDeepLinkTarget {
  project: string | null;
  pillar: PillarId | null;
  hire: boolean;
  lang: LocaleCode | null;
  action: TelegramDeepLinkAction;
  rawStartParam: string | null;
}

export type TelegramParamInput =
  | string
  | URLSearchParams
  | Record<string, string | null | undefined>;

export interface TelegramDeepLinkParseOptions {
  search?: TelegramParamInput;
  hash?: TelegramParamInput;
  startParam?: string | null;
  initDataUnsafe?: { start_param?: string | null } | null;
}

export function isPillarId(value: unknown): value is PillarId {
  return (
    typeof value === "string" &&
    (TELEGRAM_PILLAR_IDS as readonly string[]).includes(value)
  );
}

export function normalizeProjectSlug(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const slug = value.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug)) return null;
  return slug;
}

export function normalizeLocaleParam(value: unknown): LocaleCode | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (isLocaleCode(normalized)) return normalized;
  const prefix = normalized.split(/[-_]/)[0];
  if (isLocaleCode(prefix)) return prefix;
  return null;
}

function toParams(input?: TelegramParamInput): URLSearchParams {
  if (!input) return new URLSearchParams();
  if (input instanceof URLSearchParams) return new URLSearchParams(input);
  if (typeof input === "string") {
    const trimmed = input.trim();
    const cleaned =
      trimmed.startsWith("?") || trimmed.startsWith("#")
        ? trimmed.slice(1)
        : trimmed;
    return new URLSearchParams(cleaned);
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    if (typeof value === "string") params.set(key, value);
  }
  return params;
}

function firstNonEmpty(values: Array<string | null | undefined>): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }
  return null;
}

function startParamFromInitData(encodedInitData: string | null): string | null {
  if (!encodedInitData) return null;
  try {
    const params = new URLSearchParams(encodedInitData);
    return params.get("start_param");
  } catch {
    return null;
  }
}

function emptyTarget(rawStartParam: string | null = null): TelegramDeepLinkTarget {
  return {
    project: null,
    pillar: null,
    hire: false,
    lang: null,
    action: "none",
    rawStartParam,
  };
}

function isTruthyParam(value: string | null): boolean {
  if (value === null) return false;
  const normalized = value.trim().toLowerCase();
  return !["0", "false", "no", "off"].includes(normalized);
}

/**
 * Parse a Telegram `start_param` / `tgWebAppStartParam` string.
 * Supports `project_<slug>`, `pillar_<id>`, `hire`, plus `key=value` forms.
 */
export function parseTelegramStartParam(
  raw?: string | null,
): TelegramDeepLinkTarget {
  if (typeof raw !== "string") return emptyTarget();
  const cleaned = raw.trim();
  if (!cleaned) return emptyTarget();

  let decoded = cleaned;
  try {
    decoded = decodeURIComponent(cleaned);
  } catch {
    decoded = cleaned;
  }

  const lower = decoded.toLowerCase();
  if (lower === "hire") {
    return { ...emptyTarget(cleaned), hire: true, action: "hire" };
  }

  if (lower.startsWith("project_")) {
    const project = normalizeProjectSlug(decoded.slice("project_".length));
    if (project) {
      return { ...emptyTarget(cleaned), project, action: "project" };
    }
    return emptyTarget(cleaned);
  }

  if (lower.startsWith("pillar_")) {
    const candidate = decoded.slice("pillar_".length).trim().toLowerCase();
    if (isPillarId(candidate)) {
      return { ...emptyTarget(cleaned), pillar: candidate, action: "pillar" };
    }
    return emptyTarget(cleaned);
  }

  if (decoded.includes("=")) {
    const params = new URLSearchParams(decoded);
    const project = normalizeProjectSlug(params.get("project"));
    const pillarCandidate = params.get("pillar")?.trim().toLowerCase() ?? null;
    const pillar = isPillarId(pillarCandidate) ? pillarCandidate : null;
    const hire = isTruthyParam(params.get("hire"));
    const lang = normalizeLocaleParam(params.get("lang"));
    const action: TelegramDeepLinkAction = project
      ? "project"
      : pillar
        ? "pillar"
        : hire
          ? "hire"
          : "none";
    return {
      project,
      pillar,
      hire,
      lang,
      action,
      rawStartParam: cleaned,
    };
  }

  return emptyTarget(cleaned);
}

/**
 * Parse deep-link targets from URL query/hash params and Telegram start params.
 * Explicit query targets (`?project=`, `?pillar=`) take precedence over start
 * parameters, while `hire` and `lang` combine across all sources.
 */
export function parseTelegramDeepLink(
  options: TelegramDeepLinkParseOptions = {},
): TelegramDeepLinkTarget {
  const searchParams = toParams(options.search);
  const hashParams = toParams(options.hash);

  const queryProject = normalizeProjectSlug(
    searchParams.get("project") ?? hashParams.get("project"),
  );
  const queryPillarCandidate = (
    searchParams.get("pillar") ??
    hashParams.get("pillar") ??
    ""
  )
    .trim()
    .toLowerCase();
  const queryPillar = isPillarId(queryPillarCandidate)
    ? queryPillarCandidate
    : null;
  const queryLang = normalizeLocaleParam(
    searchParams.get("lang") ?? hashParams.get("lang"),
  );
  const queryHire = isTruthyParam(
    searchParams.get("hire") ?? hashParams.get("hire"),
  );

  const embeddedInitData =
    searchParams.get("tgWebAppData") ?? hashParams.get("tgWebAppData");
  const rawStartParam = firstNonEmpty([
    options.startParam,
    options.initDataUnsafe?.start_param,
    searchParams.get("tgWebAppStartParam"),
    hashParams.get("tgWebAppStartParam"),
    startParamFromInitData(embeddedInitData),
  ]);
  const start = parseTelegramStartParam(rawStartParam);

  const hasExplicitQueryTarget = Boolean(queryProject || queryPillar);
  const project =
    queryProject ?? (hasExplicitQueryTarget ? null : start.project);
  const pillar =
    queryPillar ?? (hasExplicitQueryTarget ? null : start.pillar);
  const hire = queryHire || start.hire;
  const lang = queryLang ?? start.lang;

  const action: TelegramDeepLinkAction = project
    ? "project"
    : pillar
      ? "pillar"
      : hire
        ? "hire"
        : "none";

  return {
    project,
    pillar,
    hire,
    lang,
    action,
    rawStartParam,
  };
}
