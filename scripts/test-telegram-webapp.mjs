/**
 * Automated tests for Milestone 4 Telegram Mini App support.
 *
 * Covers:
 *   - strict HMAC-SHA256 initData verification (valid, tampered, wrong token,
 *     malformed, expired, future-dated, replay-window maxAge)
 *   - POST /api/telegram/webapp auth rejection (401), knowledge_status,
 *     sync_locale, and submit_inquiry forwarding to the admin chat
 *   - deep-link parsing from query params, tgWebAppStartParam, and
 *     Telegram start_param values (`project_*`, `pillar_*`, `hire`)
 */

import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { register } from "node:module";

const BOT_TOKEN = "123456:WEBAPP_TEST_TOKEN";
process.env.TELEGRAM_BOT_TOKEN = BOT_TOKEN;
process.env.TELEGRAM_ADMIN_CHAT_ID = "-1001234567890";
process.env.TELEGRAM_CHAT_ID = "-1009999999999";

register(new URL("./ts-test-loader.mjs", import.meta.url).href);

const { POST } = await import("../src/app/api/telegram/webapp/route.ts");
const {
  buildInitDataCheckString,
  computeInitDataHash,
  verifyTelegramInitData,
} = await import("../src/lib/telegram/verify-init-data.ts");
const {
  parseTelegramDeepLink,
  parseTelegramStartParam,
} = await import("../src/lib/telegram/deep-link.ts");
const { portfolioKnowledge } = await import(
  "../src/lib/telegram/portfolio-knowledge.ts"
);
const { getStoredLocale } = await import("../src/lib/telegram/session.ts");
const { resetRateLimits } = await import("../src/lib/telegram/rate-limit.ts");

const RESET = "\x1b[0m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";

/* ----------------------------- Test utilities ---------------------------- */

const calls = [];

globalThis.fetch = async (url, init = {}) => {
  const urlString = String(url);
  const method = urlString.split("/").pop();
  const payload =
    typeof init.body === "string" ? JSON.parse(init.body) : {};
  calls.push({ method, payload });

  let result = true;
  if (method === "sendMessage") {
    const chatIdRaw = payload.chat_id;
    const chatId =
      typeof chatIdRaw === "number"
        ? chatIdRaw
        : Number.parseInt(String(chatIdRaw), 10) || 1;
    result = {
      message_id: 7000 + calls.length,
      date: Math.floor(Date.now() / 1000),
      chat: { id: chatId, type: "private" },
      text: payload.text,
    };
  }
  return new Response(JSON.stringify({ ok: true, result }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
};

function resetCalls() {
  calls.length = 0;
  resetRateLimits();
}

function signInitData({
  user,
  authDate = Math.floor(Date.now() / 1000),
  queryId = "AAHdF6IQAAAAAN0XohDhrOrc",
  startParam,
  botToken = BOT_TOKEN,
  extra = {},
}) {
  const fields = {
    auth_date: String(authDate),
    query_id: queryId,
    user: JSON.stringify(user),
    ...(startParam ? { start_param: startParam } : {}),
    ...extra,
  };
  const dataCheckString = buildInitDataCheckString(fields);
  const secretKey = createHmac("sha256", "WebAppData")
    .update(botToken, "utf8")
    .digest();
  const hash = createHmac("sha256", secretKey)
    .update(dataCheckString, "utf8")
    .digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

const sampleUser = {
  id: 4242,
  is_bot: false,
  first_name: "Web",
  last_name: "Tester",
  username: "webtester",
  language_code: "am",
};

async function postWebApp(body, headers = {}) {
  return POST(
    new Request("https://abdrezak-shemsedin.vercel.app/api/telegram/webapp", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

function findSendMessage() {
  return calls.find((call) => call.method === "sendMessage");
}

/* --------------------------------- Runner --------------------------------- */

const failures = [];
let passed = 0;

async function test(name, fn) {
  resetCalls();
  try {
    await fn();
    passed += 1;
    console.log(`${GREEN}✓${RESET} ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.log(`${RED}✗${RESET} ${name}`);
    console.error(error);
  }
}

/* --------------------------------- Tests ---------------------------------- */

await test("verifies a valid HMAC-SHA256 signed initData payload", () => {
  const initData = signInitData({
    user: sampleUser,
    startParam: "project_enough",
  });
  const result = verifyTelegramInitData(initData, BOT_TOKEN);
  assert.equal(result.valid, true, result.valid ? "" : result.error);
  if (result.valid) {
    assert.equal(result.data.user.id, sampleUser.id);
    assert.equal(result.data.user.username, sampleUser.username);
    assert.equal(result.data.user.language_code, "am");
    assert.equal(result.data.startParam, "project_enough");
    assert.ok(result.data.authDate > 0);
  }
});

await test("rejects tampered, wrong-token, malformed, and missing-hash initData", () => {
  const initData = signInitData({ user: sampleUser });
  const params = new URLSearchParams(initData);
  const originalHash = params.get("hash");
  assert.ok(originalHash);

  // Tamper with a signed field while keeping the old hash.
  const tampered = new URLSearchParams(initData);
  tampered.set(
    "user",
    JSON.stringify({ ...sampleUser, id: 999999, username: "attacker" }),
  );
  const tamperedResult = verifyTelegramInitData(
    tampered.toString(),
    BOT_TOKEN,
  );
  assert.equal(tamperedResult.valid, false);
  if (!tamperedResult.valid) {
    assert.equal(tamperedResult.code, "hash_mismatch");
  }

  // Wrong bot token.
  const wrongToken = verifyTelegramInitData(initData, "999:OTHER_TOKEN");
  assert.equal(wrongToken.valid, false);
  if (!wrongToken.valid) {
    assert.equal(wrongToken.code, "hash_mismatch");
  }

  // Tampered hash itself (malformed hex length).
  const badHash = new URLSearchParams(initData);
  badHash.set("hash", "deadbeef");
  const badHashResult = verifyTelegramInitData(badHash.toString(), BOT_TOKEN);
  assert.equal(badHashResult.valid, false);
  if (!badHashResult.valid) {
    assert.equal(badHashResult.code, "invalid_hash");
  }

  // Missing hash.
  const noHash = new URLSearchParams(initData);
  noHash.delete("hash");
  const noHashResult = verifyTelegramInitData(noHash.toString(), BOT_TOKEN);
  assert.equal(noHashResult.valid, false);
  if (!noHashResult.valid) {
    assert.equal(noHashResult.code, "missing_hash");
  }

  // Empty / malformed input.
  assert.equal(verifyTelegramInitData("", BOT_TOKEN).valid, false);
  assert.equal(verifyTelegramInitData("not-a-valid-payload", BOT_TOKEN).valid, false);
  assert.equal(verifyTelegramInitData(initData, "").valid, false);

  // The canonical check string sorts keys and excludes `hash`.
  const fields = { b: "2", a: "1", hash: "ignored" };
  assert.equal(buildInitDataCheckString(fields), "a=1\nb=2");
  const expectedHash = computeInitDataHash("a=1\nb=2", BOT_TOKEN);
  assert.match(expectedHash, /^[0-9a-f]{64}$/);
});

await test("rejects expired and future-dated initData with maxAge protection", () => {
  const now = Math.floor(Date.now() / 1000);

  const expired = signInitData({
    user: sampleUser,
    authDate: now - 86400 - 5,
  });
  const expiredResult = verifyTelegramInitData(expired, BOT_TOKEN);
  assert.equal(expiredResult.valid, false);
  if (!expiredResult.valid) {
    assert.equal(expiredResult.code, "expired_auth_date");
  }

  // Custom maxAge threshold (default is 86400 seconds).
  const older = signInitData({ user: sampleUser, authDate: now - 120 });
  assert.equal(verifyTelegramInitData(older, BOT_TOKEN, 60).valid, false);
  assert.equal(verifyTelegramInitData(older, BOT_TOKEN, 300).valid, true);

  // Far-future auth_date is rejected even when correctly signed.
  const future = signInitData({ user: sampleUser, authDate: now + 600 });
  const futureResult = verifyTelegramInitData(future, BOT_TOKEN);
  assert.equal(futureResult.valid, false);
  if (!futureResult.valid) {
    assert.equal(futureResult.code, "future_auth_date");
  }
});

await test("POST /api/telegram/webapp rejects missing or invalid auth with 401", async () => {
  const missing = await postWebApp({ action: "knowledge_status" });
  assert.equal(missing.status, 401);

  const missingBody = await missing.json();
  assert.equal(missingBody.ok, false);

  const badSignature = await postWebApp({
    initData: signInitData({ user: sampleUser, botToken: "999:WRONG" }),
    action: "knowledge_status",
  });
  assert.equal(badSignature.status, 401);

  const tampered = new URLSearchParams(signInitData({ user: sampleUser }));
  tampered.set("auth_date", "1");
  const tamperedResponse = await postWebApp({
    initData: tampered.toString(),
    action: "knowledge_status",
  });
  assert.equal(tamperedResponse.status, 401);

  const malformed = await postWebApp("{not-json");
  assert.equal(malformed.status, 400);

  assert.equal(calls.length, 0, "no Telegram API calls for rejected auth");
});

await test("knowledge_status returns live versionHash and counts", async () => {
  const initData = signInitData({
    user: { ...sampleUser, id: 5001 },
  });
  const response = await postWebApp({
    initData,
    action: "knowledge_status",
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.action, "knowledge_status");
  assert.equal(body.versionHash, portfolioKnowledge.versionHash);
  assert.equal(body.schemaVersion, portfolioKnowledge.schemaVersion);
  assert.equal(body.counts.pillars, portfolioKnowledge.pillars.length);
  assert.equal(body.counts.projects, portfolioKnowledge.projects.length);
  assert.equal(body.counts.credentials, portfolioKnowledge.credentials.length);
  assert.equal(body.counts.featuredCredentials, portfolioKnowledge.credentialSummary.featured);
  assert.equal(calls.length, 0);
});

await test("sync_locale validates and persists locale for the verified user", async () => {
  const userId = 5101;
  const initData = signInitData({
    user: { ...sampleUser, id: userId, language_code: "en" },
  });

  const response = await postWebApp({
    initData,
    action: "sync_locale",
    payload: { locale: "ar" },
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.locale, "ar");
  assert.equal(getStoredLocale(userId), "ar");

  const invalid = await postWebApp({
    initData,
    action: "sync_locale",
    payload: { locale: "fr" },
  });
  assert.equal(invalid.status, 400);
  assert.equal(getStoredLocale(userId), "ar", "invalid locale does not overwrite");
});

await test("submit_inquiry forwards a structured alert card to the admin chat", async () => {
  const userId = 6001;
  const user = {
    id: userId,
    is_bot: false,
    first_name: "Hanna",
    last_name: "Bekele",
    username: "hannab",
    language_code: "en",
  };
  const initData = signInitData({ user });
  const scope = "Build a clinic appointment Telegram Mini App with reminders";
  const contact = "hanna@example.com";

  const response = await postWebApp({
    initData,
    action: "submit_inquiry",
    payload: {
      category: "web",
      scope,
      contact,
    },
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.action, "submit_inquiry");
  assert.equal(body.forwarded, true);
  assert.equal(body.category, "web");

  assert.equal(calls.length, 1, "exactly one admin message sent");
  const adminAlert = findSendMessage();
  assert.ok(adminAlert, "admin sendMessage call recorded");
  assert.equal(
    String(adminAlert.payload.chat_id),
    process.env.TELEGRAM_ADMIN_CHAT_ID,
  );
  assert.equal(adminAlert.payload.parse_mode, "HTML");
  const text = adminAlert.payload.text;
  assert.ok(text.includes("New Service Request"));
  assert.ok(text.includes("Hanna Bekele"));
  assert.ok(text.includes(String(userId)));
  assert.ok(text.includes("@hannab"));
  assert.ok(text.includes("English (en)"));
  assert.ok(text.includes("Web / Mini App"));
  assert.ok(text.includes(scope));
  assert.ok(text.includes(contact));
  assert.ok(text.includes(`tg://user?id=${userId}`));
  assert.ok(text.includes("https://t.me/hannab"));

  // Contact defaults to the verified Telegram @username when omitted.
  resetCalls();
  const fallbackResponse = await postWebApp({
    initData,
    action: "submit_inquiry",
    payload: { category: "ai", scope: "AI support bot for my store" },
  });
  assert.equal(fallbackResponse.status, 200);
  const fallbackAlert = findSendMessage();
  assert.ok(fallbackAlert);
  assert.ok(fallbackAlert.payload.text.includes("@hannab"));
  assert.ok(fallbackAlert.payload.text.includes("AI Agent / Bot"));

  // Validation errors never call Telegram.
  resetCalls();
  const shortScope = await postWebApp({
    initData,
    action: "submit_inquiry",
    payload: { scope: "x", contact },
  });
  assert.equal(shortScope.status, 400);
  assert.equal(calls.length, 0);
});

await test("rejects unsupported actions with 400", async () => {
  const initData = signInitData({ user: { ...sampleUser, id: 6200 } });
  const response = await postWebApp({ initData, action: "delete_everything" });
  assert.equal(response.status, 400);
  assert.equal(calls.length, 0);
});

await test("parses Telegram start_param project_*, pillar_*, and hire", () => {
  const project = parseTelegramStartParam("project_nurotewedede");
  assert.equal(project.action, "project");
  assert.equal(project.project, "nurotewedede");
  assert.equal(project.pillar, null);
  assert.equal(project.hire, false);
  assert.equal(project.rawStartParam, "project_nurotewedede");

  const pillar = parseTelegramStartParam("pillar_ml-dl");
  assert.equal(pillar.action, "pillar");
  assert.equal(pillar.pillar, "ml-dl");
  assert.equal(pillar.project, null);

  const hire = parseTelegramStartParam("hire");
  assert.equal(hire.action, "hire");
  assert.equal(hire.hire, true);
  assert.equal(hire.project, null);
  assert.equal(hire.pillar, null);

  // Unknown pillar ids / empty values are ignored cleanly.
  assert.equal(parseTelegramStartParam("pillar_unknown").action, "none");
  assert.equal(parseTelegramStartParam("pillar_unknown").pillar, null);
  assert.equal(parseTelegramStartParam("").action, "none");
  assert.equal(parseTelegramStartParam(null).action, "none");
  assert.equal(parseTelegramStartParam("random-value").action, "none");

  // key=value form is accepted too.
  const keyValue = parseTelegramStartParam("project=enough");
  assert.equal(keyValue.action, "project");
  assert.equal(keyValue.project, "enough");
});

await test("parses deep links from query params and Telegram sources", () => {
  const queryPillar = parseTelegramDeepLink({
    search: "?pillar=ai&lang=am",
  });
  assert.equal(queryPillar.action, "pillar");
  assert.equal(queryPillar.pillar, "ai");
  assert.equal(queryPillar.lang, "am");

  const queryProject = parseTelegramDeepLink({
    search: "?project=biometric-attendance&lang=zh-CN",
  });
  assert.equal(queryProject.action, "project");
  assert.equal(queryProject.project, "biometric-attendance");
  assert.equal(queryProject.lang, "zh");

  const queryHire = parseTelegramDeepLink({ search: "?hire=1&lang=ar" });
  assert.equal(queryHire.action, "hire");
  assert.equal(queryHire.hire, true);
  assert.equal(queryHire.lang, "ar");

  const fromStartParam = parseTelegramDeepLink({
    search: "",
    startParam: "project_enough",
  });
  assert.equal(fromStartParam.action, "project");
  assert.equal(fromStartParam.project, "enough");
  assert.equal(fromStartParam.rawStartParam, "project_enough");

  const fromInitDataUnsafe = parseTelegramDeepLink({
    search: "",
    initDataUnsafe: { start_param: "pillar_ece" },
  });
  assert.equal(fromInitDataUnsafe.action, "pillar");
  assert.equal(fromInitDataUnsafe.pillar, "ece");

  const fromTgParam = parseTelegramDeepLink({
    search: "?tgWebAppStartParam=hire",
  });
  assert.equal(fromTgParam.action, "hire");
  assert.equal(fromTgParam.hire, true);

  const fromHash = parseTelegramDeepLink({
    hash: "#tgWebAppStartParam=pillar_data",
  });
  assert.equal(fromHash.action, "pillar");
  assert.equal(fromHash.pillar, "data");

  // start_param embedded in tgWebAppData (URL-encoded initData).
  const signed = signInitData({
    user: sampleUser,
    startParam: "project_enough",
  });
  const fromEmbeddedInitData = parseTelegramDeepLink({
    search: `?tgWebAppData=${encodeURIComponent(signed)}`,
  });
  assert.equal(fromEmbeddedInitData.action, "project");
  assert.equal(fromEmbeddedInitData.project, "enough");

  // Explicit query target takes precedence over a conflicting start_param.
  const precedence = parseTelegramDeepLink({
    search: "?pillar=ai&lang=am",
    startParam: "project_enough",
  });
  assert.equal(precedence.action, "pillar");
  assert.equal(precedence.pillar, "ai");
  assert.equal(precedence.project, null);
  assert.equal(precedence.lang, "am");

  // No target at all.
  const none = parseTelegramDeepLink({ search: "?utm_source=test" });
  assert.equal(none.action, "none");
  assert.equal(none.project, null);
  assert.equal(none.pillar, null);
  assert.equal(none.hire, false);
});

/* --------------------------------- Summary -------------------------------- */

console.log("");
if (failures.length > 0) {
  console.error(`${RED}${failures.length} test(s) failed${RESET}, ${passed} passed.`);
  process.exitCode = 1;
} else {
  console.log(`${GREEN}All ${passed} Mini App tests passed.${RESET}`);
}
