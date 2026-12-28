import { createHash, timingSafeEqual } from "node:crypto";
import {
  TelegramError,
  callTelegram,
  type TelegramAllowedUpdate,
  type TelegramBotCommand,
} from "@/lib/telegram/client";
import {
  TELEGRAM_MINI_APP_URL,
  resolveAdminChatId,
} from "@/lib/telegram/config";
import { portfolioKnowledge } from "@/lib/telegram/portfolio-knowledge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const WEBHOOK_URL = "https://abdrezak-shemsedin.vercel.app/api/telegram";
const MINI_APP_URL = TELEGRAM_MINI_APP_URL;

const ALLOWED_UPDATES: TelegramAllowedUpdate[] = [
  "message",
  "edited_message",
  "callback_query",
  "inline_query",
  "chosen_inline_result",
  "business_connection",
  "business_message",
  "edited_business_message",
];

type LocaleCode = "en" | "am" | "ar" | "zh";

interface LocalizedProfile {
  languageCode: LocaleCode;
  description: string;
  shortDescription: string;
  commands: TelegramBotCommand[];
}

const LOCALIZED_PROFILES: LocalizedProfile[] = [
  {
    languageCode: "en",
    description:
      "AI twin & Mini App of Abdrezak Shemsedin (@ashakimo) — digital services (ECE & INSA Cyber Talent background). Ask by text or voice, search inline, or open the portfolio.",
    shortDescription:
      "ECE & INSA Cyber Talent alum · Digital services & engineering. Ask by text/voice or open the Mini App.",
    commands: [
      { command: "start", description: "Start the AI twin" },
      { command: "portfolio", description: "Open portfolio links" },
      { command: "services", description: "Explore digital services" },
      { command: "projects", description: "Browse projects" },
      { command: "contact", description: "Contact Abdrezak" },
      { command: "language", description: "Change language" },
    ],
  },
  {
    languageCode: "am",
    description:
      "የአብድረዛቅ ሸምሰዲን (@ashakimo) የAI መንትያ እና ሚኒ አፕ — ዲጂታል አገልግሎቶች (የECE እና የINSA ሳይበር ታለንት ዳራ)። በጽሑፍ ወይም በድምጽ ይጠይቁ፣ ኢንላይን ይፈልጉ፣ ወይም ፖርትፎሊዮውን ይክፈቱ።",
    shortDescription:
      "የECE እና INSA ሳይበር ታለንት ተመራቂ · ዲጂታል አገልግሎቶች እና ምህንድስና። በጽሑፍ/ድምጽ ይጠይቁ ወይም ሚኒ አፑን ይክፈቱ።",
    commands: [
      { command: "start", description: "የAI መንትያውን ይጀምሩ" },
      { command: "portfolio", description: "የፖርትፎሊዮ አገናኞችን ይክፈቱ" },
      { command: "services", description: "ዲጂታል አገልግሎቶችን ይመልከቱ" },
      { command: "projects", description: "ፕሮጀክቶችን ያስሱ" },
      { command: "contact", description: "አብድረዛቅን ያግኙ" },
      { command: "language", description: "ቋንቋ ይቀይሩ" },
    ],
  },
  {
    languageCode: "ar",
    description:
      "التوأم الذكي والتطبيق المصغر لعبد الرزاق شمس الدين (@ashakimo) — خدمات رقمية (خلفية في هندسة الحاسوب والاتصالات وبرنامج INSA للمواهب السيبرانية). اسأل نصًا أو صوتًا، ابحث مباشرة، أو افتح المعرض.",
    shortDescription:
      "خريج ECE وبرنامج INSA للمواهب السيبرانية · خدمات رقمية وهندسة. اسأل نصًا/صوتيًا أو افتح التطبيق المصغر.",
    commands: [
      { command: "start", description: "ابدأ التوأم الذكي" },
      { command: "portfolio", description: "افتح روابط المعرض" },
      { command: "services", description: "استكشف الخدمات الرقمية" },
      { command: "projects", description: "تصفح المشاريع" },
      { command: "contact", description: "تواصل مع عبد الرزاق" },
      { command: "language", description: "تغيير اللغة" },
    ],
  },
  {
    languageCode: "zh",
    description:
      "阿布德雷扎克·谢姆塞丁 (@ashakimo) AI 分身与小程序 — 数字服务（具备 ECE 与 INSA 网络人才背景）。支持文字或语音提问、内联搜索，或打开作品集。",
    shortDescription:
      "ECE 与 INSA 网络人才校友 · 数字服务与工程。支持文字/语音提问或打开小程序。",
    commands: [
      { command: "start", description: "启动 AI 分身" },
      { command: "portfolio", description: "打开作品集链接" },
      { command: "services", description: "探索数字服务" },
      { command: "projects", description: "浏览项目" },
      { command: "contact", description: "联系阿布德雷扎克" },
      { command: "language", description: "切换语言" },
    ],
  },
];

interface SyncStep {
  key: string;
  method: string;
  label: string;
  run: () => Promise<unknown>;
}

interface SyncStepResult {
  key: string;
  method: string;
  label: string;
  ok: boolean;
  error?: string;
}

interface LastSyncSummary {
  status: "ok" | "partial" | "failed";
  syncedAt: string;
  versionHash: string;
  succeeded: number;
  failed: number;
  steps: SyncStepResult[];
}

let lastSync: LastSyncSummary | null = null;

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function safeEqual(a: string, b: string): boolean {
  const aHash = createHash("sha256").update(a, "utf8").digest();
  const bHash = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(aHash, bHash);
}

function isAuthorized(request: Request, setupSecret: string): boolean {
  const provided: string[] = [];

  const xSetupSecret = request.headers.get("x-setup-secret")?.trim();
  if (xSetupSecret) provided.push(xSetupSecret);

  const authorization = request.headers.get("authorization")?.trim();
  if (authorization) {
    const match = /^Bearer\s+(.+)$/i.exec(authorization);
    if (match?.[1]) provided.push(match[1].trim());
  }

  return provided.some((candidate) => safeEqual(candidate, setupSecret));
}

function buildSyncSteps(webhookSecret: string): SyncStep[] {
  const steps: SyncStep[] = [
    {
      key: "webhook",
      method: "setWebhook",
      label: "Register webhook",
      run: () =>
        callTelegram("setWebhook", {
          url: WEBHOOK_URL,
          secret_token: webhookSecret,
          allowed_updates: ALLOWED_UPDATES,
        }),
    },
  ];

  for (const profile of LOCALIZED_PROFILES) {
    const lang =
      profile.languageCode === "en" ? undefined : profile.languageCode;

    steps.push({
      key: `description:${profile.languageCode}`,
      method: "setMyDescription",
      label: `Bot description (${profile.languageCode})`,
      run: () =>
        callTelegram(
          "setMyDescription",
          lang
            ? { description: profile.description, language_code: lang }
            : { description: profile.description },
        ),
    });

    steps.push({
      key: `short_description:${profile.languageCode}`,
      method: "setMyShortDescription",
      label: `Bot short description (${profile.languageCode})`,
      run: () =>
        callTelegram(
          "setMyShortDescription",
          lang
            ? { short_description: profile.shortDescription, language_code: lang }
            : { short_description: profile.shortDescription },
        ),
    });

    steps.push({
      key: `commands:${profile.languageCode}`,
      method: "setMyCommands",
      label: `Bot commands (${profile.languageCode})`,
      run: () =>
        callTelegram(
          "setMyCommands",
          lang
            ? { commands: profile.commands, language_code: lang }
            : { commands: profile.commands },
        ),
    });
  }

  steps.push({
    key: "menu_button",
    method: "setChatMenuButton",
    label: "Chat menu button (Portfolio Mini App)",
    run: () =>
      callTelegram("setChatMenuButton", {
        menu_button: {
          type: "web_app",
          text: "Portfolio",
          web_app: { url: MINI_APP_URL },
        },
      }),
  });

  return steps;
}

function safeStepError(error: unknown): string {
  if (error instanceof TelegramError) {
    return error.message.slice(0, 300);
  }
  return "Unexpected error during Telegram sync step.";
}

export async function GET(): Promise<Response> {
  const configured = {
    botToken: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim()),
    webhookSecret: Boolean(process.env.TELEGRAM_WEBHOOK_SECRET?.trim()),
    setupSecret: Boolean(process.env.TELEGRAM_SETUP_SECRET?.trim()),
    adminChatId: Boolean(resolveAdminChatId()),
  };
  const syncReady =
    configured.botToken && configured.webhookSecret && configured.setupSecret;

  const syncStatus = lastSync
    ? lastSync.versionHash === portfolioKnowledge.versionHash
      ? lastSync.status
      : "stale"
    : "not_run_in_this_runtime";

  return jsonResponse({
    ok: true,
    service: "telegram-sync",
    versionHash: portfolioKnowledge.versionHash,
    knowledge: {
      schemaVersion: portfolioKnowledge.schemaVersion,
      pillars: portfolioKnowledge.pillars.length,
      projects: portfolioKnowledge.projects.length,
      credentials: portfolioKnowledge.credentials.length,
    },
    configured,
    syncReady,
    syncStatus,
    webhook: {
      url: WEBHOOK_URL,
      allowedUpdates: ALLOWED_UPDATES,
      miniAppUrl: MINI_APP_URL,
    },
    lastSync: lastSync
      ? {
          status: lastSync.status,
          syncedAt: lastSync.syncedAt,
          versionHash: lastSync.versionHash,
          succeeded: lastSync.succeeded,
          failed: lastSync.failed,
        }
      : null,
  });
}

export async function POST(request: Request): Promise<Response> {
  const setupSecret = process.env.TELEGRAM_SETUP_SECRET?.trim();
  if (!setupSecret) {
    return jsonResponse(
      { ok: false, error: "TELEGRAM_SETUP_SECRET is not configured." },
      500,
    );
  }

  if (!isAuthorized(request, setupSecret)) {
    return jsonResponse({ ok: false, error: "Unauthorized." }, 401);
  }

  const missing: string[] = [];
  if (!process.env.TELEGRAM_BOT_TOKEN?.trim()) missing.push("TELEGRAM_BOT_TOKEN");

  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ?? "";
  if (!webhookSecret) missing.push("TELEGRAM_WEBHOOK_SECRET");

  if (missing.length > 0) {
    return jsonResponse(
      {
        ok: false,
        error: `Missing Telegram configuration: ${missing.join(", ")}.`,
      },
      500,
    );
  }

  const steps = buildSyncSteps(webhookSecret);
  const results: SyncStepResult[] = [];

  for (const step of steps) {
    try {
      await step.run();
      results.push({
        key: step.key,
        method: step.method,
        label: step.label,
        ok: true,
      });
    } catch (error) {
      results.push({
        key: step.key,
        method: step.method,
        label: step.label,
        ok: false,
        error: safeStepError(error),
      });
    }
  }

  const succeeded = results.filter((result) => result.ok).length;
  const failed = results.length - succeeded;
  const ok = failed === 0;
  const syncedAt = new Date().toISOString();

  lastSync = {
    status: ok ? "ok" : succeeded > 0 ? "partial" : "failed",
    syncedAt,
    versionHash: portfolioKnowledge.versionHash,
    succeeded,
    failed,
    steps: results,
  };

  return jsonResponse(
    {
      ok,
      service: "telegram-sync",
      versionHash: portfolioKnowledge.versionHash,
      syncedAt,
      webhookUrl: WEBHOOK_URL,
      totals: {
        total: results.length,
        succeeded,
        failed,
      },
      steps: results,
      ...(ok ? {} : { error: "One or more Telegram sync steps failed." }),
    },
    ok ? 200 : 502,
  );
}
