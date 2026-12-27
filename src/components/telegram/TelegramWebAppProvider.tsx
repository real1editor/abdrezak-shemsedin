"use client";

/**
 * Telegram Mini App runtime bridge.
 *
 * - Detects whether the page is genuinely running inside Telegram (the SDK
 *   script also loads in normal browsers, so `initData`/launch markers are
 *   required before enabling any Telegram behaviour).
 * - Calls `WebApp.ready()` + `WebApp.expand()` and maps Telegram's
 *   `colorScheme`/`themeParams` onto the portfolio's curated dark/light themes
 *   without touching regular-browser styling.
 * - Wires the native BackButton (sub-routes + registered modal handlers),
 *   optional MainButton/haptic helpers, and deep-link parsing/focusing from
 *   both URL params and Telegram `start_param`.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { detectLocaleFromTelegram, type LocaleCode } from "@/lib/telegram/i18n";
import type { LeadServiceCategory } from "@/lib/telegram/session";
import {
  parseTelegramDeepLink,
  type TelegramDeepLinkTarget,
} from "@/lib/telegram/deep-link";

/* ------------------------------ WebApp types ------------------------------ */

export interface TelegramWebAppUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
  photo_url?: string;
  allows_write_to_pm?: boolean;
  added_to_attachment_menu?: boolean;
}

export type TelegramColorScheme = "light" | "dark";

export interface TelegramBackButton {
  isVisible?: boolean;
  show?: () => void;
  hide?: () => void;
  onClick?: (callback: () => void) => void;
  offClick?: (callback: () => void) => void;
}

export interface TelegramMainButtonParams {
  text?: string;
  color?: string;
  text_color?: string;
  is_active?: boolean;
  is_visible?: boolean;
  is_progress_visible?: boolean;
}

export interface TelegramMainButton {
  text?: string;
  isVisible?: boolean;
  isActive?: boolean;
  setText?: (text: string) => void;
  show?: () => void;
  hide?: () => void;
  enable?: () => void;
  disable?: () => void;
  showProgress?: (leaveActive?: boolean) => void;
  hideProgress?: () => void;
  onClick?: (callback: () => void) => void;
  offClick?: (callback: () => void) => void;
  setParams?: (params: TelegramMainButtonParams) => void;
}

export interface TelegramHapticFeedback {
  impactOccurred?: (
    style: "light" | "medium" | "heavy" | "rigid" | "soft",
  ) => void;
  notificationOccurred?: (type: "error" | "success" | "warning") => void;
  selectionChanged?: () => void;
}

export interface TelegramWebApp {
  initData?: string;
  initDataUnsafe?: {
    user?: TelegramWebAppUser;
    start_param?: string;
    query_id?: string;
    auth_date?: number;
    hash?: string;
    chat_type?: string;
    chat_instance?: string;
    [key: string]: unknown;
  };
  platform?: string;
  version?: string;
  colorScheme?: string;
  themeParams?: Record<string, string>;
  isExpanded?: boolean;
  viewportHeight?: number;
  BackButton?: TelegramBackButton;
  MainButton?: TelegramMainButton;
  HapticFeedback?: TelegramHapticFeedback;
  ready?: () => void;
  expand?: () => void;
  close?: () => void;
  onEvent?: (event: string, callback: () => void) => void;
  offEvent?: (event: string, callback: () => void) => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  openLink?: (url: string, options?: Record<string, unknown>) => void;
  openTelegramLink?: (url: string) => void;
  sendData?: (data: string) => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

/* ------------------------------ Provider API ------------------------------ */

export interface TelegramMainButtonControls {
  setText(text: string): void;
  show(): void;
  hide(): void;
  enable(): void;
  disable(): void;
  showProgress(leaveActive?: boolean): void;
  hideProgress(): void;
  setParams(params: TelegramMainButtonParams): void;
  onClick(handler: () => void): () => void;
}

export interface TelegramHapticControls {
  impactOccurred(
    style?: "light" | "medium" | "heavy" | "rigid" | "soft",
  ): void;
  notificationOccurred(type?: "error" | "success" | "warning"): void;
  selectionChanged(): void;
}

export interface TelegramInquiryInput {
  category?: LeadServiceCategory | string;
  scope: string;
  contact?: string;
}

export interface TelegramKnowledgeStatus {
  ok: true;
  action: "knowledge_status";
  versionHash: string;
  schemaVersion: number;
  hashAlgorithm: string;
  counts: {
    pillars: number;
    projects: number;
    credentials: number;
    featuredCredentials: number;
    archivedCredentials: number;
    vaultCredentials: number;
  };
  credentialSummary: {
    total: number;
    featured: number;
    archived: number;
    vaultOnly: number;
  };
}

export interface TelegramWebAppContextValue {
  /** True only when the page was launched inside Telegram (valid launch data). */
  isTelegramWebApp: boolean;
  /** True once the SDK script has been detected (in or outside Telegram). */
  isReady: boolean;
  webApp: TelegramWebApp | null;
  user: TelegramWebAppUser | null;
  startParam: string | null;
  colorScheme: TelegramColorScheme;
  themeParams: Record<string, string>;
  initData: string;
  locale: LocaleCode | null;
  deepLink: TelegramDeepLinkTarget;
  focusDeepLink(target?: Partial<TelegramDeepLinkTarget>): boolean;
  registerBackHandler(handler: (() => void) | null): () => void;
  mainButton: TelegramMainButtonControls;
  hapticFeedback: TelegramHapticControls;
  request<T = Record<string, unknown>>(
    action: string,
    payload?: Record<string, unknown>,
  ): Promise<T>;
  syncLocale(locale: LocaleCode): Promise<{ ok: true; locale: LocaleCode }>;
  submitInquiry(
    input: TelegramInquiryInput,
  ): Promise<{ ok: true; forwarded: boolean; category: LeadServiceCategory }>;
  fetchKnowledgeStatus(): Promise<TelegramKnowledgeStatus>;
}

const TelegramWebAppContext =
  createContext<TelegramWebAppContextValue | null>(null);

/* --------------------------------- Helpers -------------------------------- */

function safeCall(fn: () => void): void {
  try {
    fn();
  } catch {
    // Telegram SDK methods throw in older clients / outside Telegram; ignore.
  }
}

function isRunningInsideTelegram(webApp: TelegramWebApp): boolean {
  if (typeof webApp.initData === "string" && webApp.initData.trim().length > 0) {
    return true;
  }
  if (
    webApp.initDataUnsafe?.user &&
    typeof webApp.initDataUnsafe.user.id === "number"
  ) {
    return true;
  }
  if (typeof window === "undefined") return false;
  const hash = window.location.hash ?? "";
  const search = window.location.search ?? "";
  const launchMarker = /(?:^|[#?&])(?:tgWebAppData|tgWebAppPlatform)=/;
  return launchMarker.test(hash) || launchMarker.test(search);
}

function extractUser(webApp: TelegramWebApp): TelegramWebAppUser | null {
  const direct = webApp.initDataUnsafe?.user;
  if (direct && typeof direct.id === "number") return direct;

  const rawInitData = webApp.initData?.trim();
  if (!rawInitData) return null;
  try {
    const rawUser = new URLSearchParams(rawInitData).get("user");
    if (!rawUser) return null;
    const parsed = JSON.parse(rawUser) as TelegramWebAppUser;
    return parsed && typeof parsed.id === "number" ? parsed : null;
  } catch {
    return null;
  }
}

function extractStartParam(webApp: TelegramWebApp): string | null {
  const direct = webApp.initDataUnsafe?.start_param;
  if (typeof direct === "string" && direct.trim().length > 0) {
    return direct.trim();
  }
  const rawInitData = webApp.initData?.trim();
  if (!rawInitData) return null;
  try {
    const value = new URLSearchParams(rawInitData).get("start_param");
    return value && value.trim().length > 0 ? value.trim() : null;
  } catch {
    return null;
  }
}

function initialDeepLink(): TelegramDeepLinkTarget {
  if (typeof window === "undefined") return parseTelegramDeepLink({});
  return parseTelegramDeepLink({
    search: window.location.search,
    hash: window.location.hash,
  });
}

function chromeColor(scheme: TelegramColorScheme): string {
  return scheme === "light" ? "#ede9e1" : "#12100e";
}

function scrollAndFocus(element: Element | null): boolean {
  if (!(element instanceof HTMLElement)) return false;
  element.scrollIntoView({ behavior: "smooth", block: "center" });
  if (!element.hasAttribute("tabindex")) {
    element.setAttribute("tabindex", "-1");
  }
  try {
    element.focus({ preventScroll: true });
  } catch {
    // Older WebViews may not support focus options.
    element.focus();
  }
  return true;
}

/* -------------------------------- Provider -------------------------------- */

export function TelegramWebAppProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() ?? "/";

  const webAppRef = useRef<TelegramWebApp | null>(null);
  const customBackHandlerRef = useRef<(() => void) | null>(null);
  const lastSyncedLocaleRef = useRef<string | null>(null);

  const [webApp, setWebApp] = useState<TelegramWebApp | null>(null);
  const [isTelegramWebApp, setIsTelegramWebApp] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [user, setUser] = useState<TelegramWebAppUser | null>(null);
  const [sdkStartParam, setSdkStartParam] = useState<string | null>(null);
  const [colorScheme, setColorScheme] = useState<TelegramColorScheme>("dark");
  const [themeParams, setThemeParams] = useState<Record<string, string>>({});
  const [deepLink, setDeepLink] =
    useState<TelegramDeepLinkTarget>(initialDeepLink);
  const [hasCustomBackHandler, setHasCustomBackHandler] = useState(false);

  /* --------------------------- SDK bootstrap --------------------------- */

  useEffect(() => {
    let cancelled = false;
    let detach: (() => void) | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;
    let timeout: ReturnType<typeof setTimeout> | null = null;

    const stopWaiting = () => {
      if (poll) {
        clearInterval(poll);
        poll = null;
      }
      if (timeout) {
        clearTimeout(timeout);
        timeout = null;
      }
    };

    const attach = (instance: TelegramWebApp): void => {
      if (cancelled) return;

      if (!isRunningInsideTelegram(instance)) {
        // The SDK also defines window.Telegram.WebApp in regular browsers.
        // Do not call ready()/expand() or alter theme/DOM outside Telegram.
        setIsReady(true);
        return;
      }

      webAppRef.current = instance;
      safeCall(() => instance.ready?.());
      safeCall(() => instance.expand?.());

      const initialScheme: TelegramColorScheme =
        instance.colorScheme === "light" ? "light" : "dark";
      safeCall(() => instance.setHeaderColor?.(chromeColor(initialScheme)));
      safeCall(() =>
        instance.setBackgroundColor?.(chromeColor(initialScheme)),
      );

      const handleThemeChanged = () => {
        if (cancelled) return;
        const nextScheme: TelegramColorScheme =
          instance.colorScheme === "light" ? "light" : "dark";
        setColorScheme(nextScheme);
        setThemeParams({ ...(instance.themeParams ?? {}) });
        safeCall(() => instance.setHeaderColor?.(chromeColor(nextScheme)));
        safeCall(() =>
          instance.setBackgroundColor?.(chromeColor(nextScheme)),
        );
      };
      safeCall(() => instance.onEvent?.("themeChanged", handleThemeChanged));
      detach = () => {
        safeCall(() =>
          instance.offEvent?.("themeChanged", handleThemeChanged),
        );
      };

      setWebApp(instance);
      setIsTelegramWebApp(true);
      setUser(extractUser(instance));
      setSdkStartParam(extractStartParam(instance));
      setColorScheme(initialScheme);
      setThemeParams({ ...(instance.themeParams ?? {}) });
      setIsReady(true);
    };

    const tryAttach = (): boolean => {
      if (cancelled) return true;
      const instance =
        typeof window !== "undefined" ? window.Telegram?.WebApp : undefined;
      if (!instance) return false;
      attach(instance);
      return true;
    };

    if (tryAttach()) {
      // SDK was already loaded before hydration.
    } else {
      poll = setInterval(() => {
        if (tryAttach()) stopWaiting();
      }, 100);
      timeout = setTimeout(() => {
        stopWaiting();
        if (!cancelled) setIsReady(true);
      }, 15_000);
    }

    return () => {
      cancelled = true;
      stopWaiting();
      detach?.();
    };
  }, []);

  /* ------------------------ Deep-link synchronisation ------------------- */

  useEffect(() => {
    const update = () => {
      setDeepLink(
        parseTelegramDeepLink({
          search: window.location.search,
          hash: window.location.hash,
          startParam: sdkStartParam,
        }),
      );
    };
    update();
    window.addEventListener("popstate", update);
    window.addEventListener("hashchange", update);
    return () => {
      window.removeEventListener("popstate", update);
      window.removeEventListener("hashchange", update);
    };
  }, [pathname, sdkStartParam]);

  /* ------------------------------ Theme sync ---------------------------- */

  useEffect(() => {
    if (!isTelegramWebApp) return;
    const root = document.documentElement;
    const previousTheme = root.getAttribute("data-theme");
    const appliedVars: string[] = [];

    root.setAttribute("data-telegram-webapp", "true");
    root.setAttribute("data-telegram-color-scheme", colorScheme);
    // Map Telegram's scheme onto the portfolio's curated dark/light palettes
    // (keeps the warm editorial aesthetic instead of raw Telegram colours).
    root.setAttribute("data-theme", colorScheme);

    for (const [key, value] of Object.entries(themeParams)) {
      if (typeof value !== "string") continue;
      if (!/^[#(),.%\sa-zA-Z0-9-]+$/.test(value)) continue;
      const cssVar = `--tg-theme-${key.replace(/_/g, "-")}`;
      root.style.setProperty(cssVar, value);
      appliedVars.push(cssVar);
    }

    return () => {
      root.removeAttribute("data-telegram-webapp");
      root.removeAttribute("data-telegram-color-scheme");
      for (const cssVar of appliedVars) {
        root.style.removeProperty(cssVar);
      }
      if (previousTheme !== null) {
        root.setAttribute("data-theme", previousTheme);
      } else {
        root.removeAttribute("data-theme");
      }
    };
  }, [isTelegramWebApp, colorScheme, themeParams]);

  /* ------------------------------- Locale ------------------------------- */

  const locale: LocaleCode | null = useMemo(() => {
    if (deepLink.lang) return deepLink.lang;
    if (isTelegramWebApp) {
      return detectLocaleFromTelegram(user?.language_code);
    }
    return null;
  }, [deepLink.lang, isTelegramWebApp, user?.language_code]);

  /* ----------------------------- WebApp API ----------------------------- */

  const request = useCallback(
    async <T = Record<string, unknown>>(
      action: string,
      payload: Record<string, unknown> = {},
    ): Promise<T> => {
      const initData = webAppRef.current?.initData?.trim() ?? "";
      if (!initData) {
        throw new Error("Telegram initData is unavailable outside the Mini App.");
      }
      const response = await fetch("/api/telegram/webapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ initData, action, payload }),
        cache: "no-store",
      });
      let data: unknown = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }
      const record =
        data && typeof data === "object" ? (data as Record<string, unknown>) : null;
      if (!response.ok || !record || record.ok !== true) {
        const message =
          record && typeof record.error === "string"
            ? record.error
            : `Telegram Mini App request failed (${response.status}).`;
        throw new Error(message);
      }
      return record as T;
    },
    [],
  );

  const syncLocale = useCallback(
    async (nextLocale: LocaleCode) => {
      return request<{ ok: true; locale: LocaleCode }>("sync_locale", {
        locale: nextLocale,
      });
    },
    [request],
  );

  const submitInquiry = useCallback(
    async (input: TelegramInquiryInput) => {
      return request<{
        ok: true;
        forwarded: boolean;
        category: LeadServiceCategory;
      }>("submit_inquiry", {
        category: input.category,
        scope: input.scope,
        contact: input.contact,
      });
    },
    [request],
  );

  const fetchKnowledgeStatus = useCallback(
    () => request<TelegramKnowledgeStatus>("knowledge_status"),
    [request],
  );

  // Persist `?lang=` / deep-link language preference once per session.
  useEffect(() => {
    if (!isTelegramWebApp || !deepLink.lang) return;
    if (lastSyncedLocaleRef.current === deepLink.lang) return;
    lastSyncedLocaleRef.current = deepLink.lang;
    void syncLocale(deepLink.lang).catch((error: unknown) => {
      console.warn(
        "[telegram] Failed to sync Mini App locale:",
        error instanceof Error ? error.message : error,
      );
    });
  }, [isTelegramWebApp, deepLink.lang, syncLocale]);

  /* ------------------------------ BackButton ---------------------------- */

  const registerBackHandler = useCallback(
    (handler: (() => void) | null) => {
      customBackHandlerRef.current = handler;
      setHasCustomBackHandler(Boolean(handler));
      return () => {
        if (customBackHandlerRef.current === handler) {
          customBackHandlerRef.current = null;
          setHasCustomBackHandler(false);
        }
      };
    },
    [],
  );

  const isSubView = pathname !== "/" && pathname !== "";

  useEffect(() => {
    if (!isTelegramWebApp) return;
    const backButton = webAppRef.current?.BackButton;
    if (!backButton) return;

    const visible = isSubView || hasCustomBackHandler;
    const handleBack = () => {
      safeCall(() =>
        webAppRef.current?.HapticFeedback?.selectionChanged?.(),
      );
      if (customBackHandlerRef.current) {
        customBackHandlerRef.current();
        return;
      }
      if (isSubView) {
        if (window.history.length > 1) router.back();
        else router.push("/");
      }
    };

    safeCall(() => (visible ? backButton.show?.() : backButton.hide?.()));
    if (visible) {
      safeCall(() => backButton.onClick?.(handleBack));
    }
    return () => {
      safeCall(() => backButton.offClick?.(handleBack));
    };
  }, [isTelegramWebApp, isSubView, hasCustomBackHandler, router]);

  /* -------------------------- Deep-link focus --------------------------- */

  const focusDeepLink = useCallback(
    (override?: Partial<TelegramDeepLinkTarget>): boolean => {
      const target: TelegramDeepLinkTarget = { ...deepLink, ...override };
      if (target.project) {
        const element = document.querySelector(
          `[data-project-slug="${target.project}"]`,
        );
        return scrollAndFocus(element);
      }
      if (target.pillar) {
        const element = document.querySelector(
          `[data-pillar-slug="${target.pillar}"]`,
        );
        return scrollAndFocus(element);
      }
      if (target.hire) {
        const contact = document.getElementById("contact");
        if (!contact) return false;
        contact.scrollIntoView({ behavior: "smooth", block: "start" });
        return true;
      }
      return false;
    },
    [deepLink],
  );

  useEffect(() => {
    if (deepLink.action === "none") return;
    let cancelled = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const run = () => {
      if (cancelled) return;

      if (deepLink.action === "project" && deepLink.project) {
        if (focusDeepLink()) return;
        if (pathname !== "/") {
          router.replace(`/?project=${encodeURIComponent(deepLink.project)}`);
          return;
        }
        if (attempts < 20) {
          attempts += 1;
          timer = setTimeout(run, 150);
        }
        return;
      }

      if (deepLink.action === "pillar" && deepLink.pillar) {
        const pillar = deepLink.pillar;
        const matchesRoute =
          pathname === `/${pillar}` || pathname === `/pillars/${pillar}`;
        if (!matchesRoute && focusDeepLink()) return;
        if (matchesRoute) {
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        if (pathname !== "/") {
          router.replace(`/pillars/${pillar}`);
          return;
        }
        if (attempts < 20) {
          attempts += 1;
          timer = setTimeout(run, 150);
          return;
        }
        router.replace(`/pillars/${pillar}`);
        return;
      }

      if (deepLink.hire) {
        if (focusDeepLink()) return;
        if (pathname !== "/") {
          router.replace("/?hire=1");
          return;
        }
        if (attempts < 20) {
          attempts += 1;
          timer = setTimeout(run, 150);
        }
      }
    };

    run();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [deepLink, pathname, focusDeepLink, router]);

  /* ------------------------- MainButton / Haptics ----------------------- */

  const mainButton = useMemo<TelegramMainButtonControls>(
    () => ({
      setText(text) {
        safeCall(() => webAppRef.current?.MainButton?.setText?.(text));
      },
      show() {
        safeCall(() => webAppRef.current?.MainButton?.show?.());
      },
      hide() {
        safeCall(() => webAppRef.current?.MainButton?.hide?.());
      },
      enable() {
        safeCall(() => webAppRef.current?.MainButton?.enable?.());
      },
      disable() {
        safeCall(() => webAppRef.current?.MainButton?.disable?.());
      },
      showProgress(leaveActive) {
        safeCall(() =>
          webAppRef.current?.MainButton?.showProgress?.(leaveActive),
        );
      },
      hideProgress() {
        safeCall(() => webAppRef.current?.MainButton?.hideProgress?.());
      },
      setParams(params) {
        safeCall(() => webAppRef.current?.MainButton?.setParams?.(params));
      },
      onClick(handler) {
        const button = webAppRef.current?.MainButton;
        if (!button?.onClick) return () => {};
        safeCall(() => button.onClick?.(handler));
        return () => {
          safeCall(() => webAppRef.current?.MainButton?.offClick?.(handler));
        };
      },
    }),
    [],
  );

  const hapticFeedback = useMemo<TelegramHapticControls>(
    () => ({
      impactOccurred(style = "light") {
        safeCall(() =>
          webAppRef.current?.HapticFeedback?.impactOccurred?.(style),
        );
      },
      notificationOccurred(type = "success") {
        safeCall(() =>
          webAppRef.current?.HapticFeedback?.notificationOccurred?.(type),
        );
      },
      selectionChanged() {
        safeCall(() =>
          webAppRef.current?.HapticFeedback?.selectionChanged?.(),
        );
      },
    }),
    [],
  );

  const contextValue = useMemo<TelegramWebAppContextValue>(
    () => ({
      isTelegramWebApp,
      isReady,
      webApp,
      user,
      startParam: deepLink.rawStartParam ?? sdkStartParam,
      colorScheme,
      themeParams,
      initData: webApp?.initData ?? "",
      locale,
      deepLink,
      focusDeepLink,
      registerBackHandler,
      mainButton,
      hapticFeedback,
      request,
      syncLocale,
      submitInquiry,
      fetchKnowledgeStatus,
    }),
    [
      isTelegramWebApp,
      isReady,
      webApp,
      user,
      deepLink,
      sdkStartParam,
      colorScheme,
      themeParams,
      locale,
      focusDeepLink,
      registerBackHandler,
      mainButton,
      hapticFeedback,
      request,
      syncLocale,
      submitInquiry,
      fetchKnowledgeStatus,
    ],
  );

  return (
    <TelegramWebAppContext.Provider value={contextValue}>
      {children}
    </TelegramWebAppContext.Provider>
  );
}

export function useTelegramWebApp(): TelegramWebAppContextValue {
  const context = useContext(TelegramWebAppContext);
  if (!context) {
    throw new Error(
      "useTelegramWebApp must be used inside <TelegramWebAppProvider>.",
    );
  }
  return context;
}
