/**
 * Integration test script for the Milestone 2 Telegram webhook + handlers.
 *
 * Runs the real route handler with a mocked Telegram Bot API `fetch` and
 * verifies:
 *   - webhook secret rejection (401)
 *   - /start and language auto-detection
 *   - /language switching for en / am / ar / zh (session persisted)
 *   - 7-pillar callback navigation
 *   - project detail pagination + Mini App deep links
 *   - free-text fallback + forum topic thread propagation
 *   - end-to-end lead capture forwarded to the admin chat ID
 */

import assert from "node:assert/strict";
import { register } from "node:module";

process.env.TELEGRAM_BOT_TOKEN = "123456:TEST_TOKEN";
process.env.TELEGRAM_WEBHOOK_SECRET = "test-webhook-secret";
process.env.TELEGRAM_ADMIN_CHAT_ID = "-1001234567890";
process.env.TELEGRAM_CHAT_ID = "-1009999999999";
delete process.env.GEMINI_API_KEY;
delete process.env.OPENAI_API_KEY;
delete process.env.AI_PROVIDER;
delete process.env.AI_MODEL;
delete process.env.GEMINI_MODEL;
delete process.env.OPENAI_MODEL;
delete process.env.AI_TRANSCRIBE_MODEL;
delete process.env.GEMINI_BASE_URL;
delete process.env.OPENAI_BASE_URL;

register(new URL("./ts-test-loader.mjs", import.meta.url).href);

const { POST } = await import("../src/app/api/telegram/route.ts");
const { GET: syncGET } = await import(
  "../src/app/api/telegram/sync/route.ts"
);
const { getPortfolioKnowledge } = await import(
  "../src/lib/telegram/portfolio-knowledge.ts"
);
const { getAiHistory, getLeadCapture, getStoredLocale } = await import(
  "../src/lib/telegram/session.ts"
);
const i18n = await import("../src/lib/telegram/i18n.ts");
const {
  businessSafeReplyMarkup,
  editOrSendMessage,
  sendMessage,
  stripTelegramHtmlTags,
} = await import("../src/lib/telegram/ui.ts");
const {
  buildPortfolioLinkRegistry,
  isVerifiedPortfolioHref,
  linkifyTelegramHtml,
} = await import("../src/lib/telegram/linkifier.ts");
const { addPortfolioProject, computePortfolioVersionHash } = await import(
  "../src/lib/telegram/portfolio-knowledge.ts"
);
const {
  contactView,
  credentialsView,
  projectsView,
  welcomeView,
} = await import("../src/lib/telegram/views.ts");
const {
  buildAiTwinKeyboard,
  buildSystemPrompt,
  formatAiForTelegram,
  sanitizeAiReply,
  userExplicitlyRequestedLinks,
  userShowsHireIntent,
} = await import("../src/lib/telegram/ai-twin.ts");
const { buildConversationalFallbackReply, buildInsaTopicReply } = await import(
  "../src/lib/telegram/handlers/ai.ts"
);

const WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;
const RESET = "\x1b[0m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";

/* ---------------------------- Telegram API mock --------------------------- */

const calls = [];
const aiRequests = [];
const fileDownloads = [];
const telegramFiles = new Map();
const filePayloads = new Map();
let updateCounter = 1;

/** Per-test AI mock configuration. */
const aiMock = {
  mode: "success", // "success" | "error"
  providerModes: {}, // per-provider override: "success" | "error" | "timeout" | "empty" | "filtered"
  chunks: ["Grounded reply from Abdrezak's AI twin."],
  transcript: "What projects has Abdrezak built?",
  errorStatus: 500,
};

function resetAiMock() {
  aiMock.mode = "success";
  aiMock.providerModes = {};
  aiMock.chunks = ["Grounded reply from Abdrezak's AI twin."];
  aiMock.transcript = "What projects has Abdrezak built?";
  aiMock.errorStatus = 500;
}

function sseResponse(lines) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const line of lines) {
        controller.enqueue(encoder.encode(line));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
}

function mockAiResponse(provider) {
  const mode = aiMock.providerModes[provider] ?? aiMock.mode;
  if (mode === "timeout") {
    // Never resolves and intentionally ignores AbortSignal to prove the
    // provider timeout race itself triggers failover.
    return new Promise(() => {});
  }
  if (mode === "error") {
    return new Response(
      JSON.stringify({ error: { message: "simulated provider failure" } }),
      {
        status: aiMock.errorStatus,
        headers: { "content-type": "application/json" },
      },
    );
  }
  if (mode === "empty") {
    return sseResponse(["data: [DONE]\n\n"]);
  }
  if (mode === "filtered") {
    const line =
      provider === "gemini"
        ? `data: ${JSON.stringify({ candidates: [{ finishReason: "SAFETY" }] })}\n\n`
        : `data: ${JSON.stringify({ choices: [{ finish_reason: "content_filter", delta: {} }] })}\n\n`;
    return sseResponse([line, "data: [DONE]\n\n"]);
  }

  if (provider === "openai") {
    const lines = aiMock.chunks.map((chunk) => {
      const payload =
        aiMock.streamKind === "plain"
          ? `data: ${JSON.stringify({ choices: [{ message: { content: chunk } }] })}\n\n`
          : `data: ${JSON.stringify({ choices: [{ delta: { content: chunk } }] })}\n\n`;
      return payload;
    });
    lines.push("data: [DONE]\n\n");
    return sseResponse(lines);
  }

  // Gemini streamGenerateContent SSE
  const lines = aiMock.chunks.map(
    (chunk) =>
      `data: ${JSON.stringify({
        candidates: [{ content: { parts: [{ text: chunk }] } }],
      })}\n\n`,
  );
  lines.push("data: [DONE]\n\n");
  return sseResponse(lines);
}

globalThis.fetch = async (url, init = {}) => {
  const urlString = String(url);
  const method = urlString.split("/").pop();

  /* --------------------------- AI provider mocks -------------------------- */
  if (urlString.startsWith("https://generativelanguage.googleapis.com/")) {
    let body = null;
    if (typeof init.body === "string") {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = null;
      }
    }
    aiRequests.push({ provider: "gemini", url: urlString, body });
    return mockAiResponse("gemini");
  }

  if (
    urlString.startsWith("https://api.openai.com/") ||
    (process.env.OPENAI_BASE_URL &&
      urlString.startsWith(process.env.OPENAI_BASE_URL))
  ) {
    if (urlString.includes("/audio/transcriptions")) {
      aiRequests.push({
        provider: "openai",
        kind: "transcription",
        url: urlString,
      });
      if (aiMock.mode === "error") {
        return new Response(
          JSON.stringify({ error: { message: "simulated transcription failure" } }),
          { status: aiMock.errorStatus, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ text: aiMock.transcript }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    let body = null;
    if (typeof init.body === "string") {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = null;
      }
    }
    aiRequests.push({ provider: "openai", url: urlString, body });
    return mockAiResponse("openai");
  }

  /* ------------------------- Telegram file download ----------------------- */
  if (urlString.startsWith("https://api.telegram.org/file/bot")) {
    const pathStart = urlString.indexOf("/file/bot");
    const afterBot = urlString.slice(pathStart + "/file/bot".length);
    const slashIndex = afterBot.indexOf("/");
    const filePath = slashIndex >= 0 ? afterBot.slice(slashIndex + 1) : "";
    fileDownloads.push({ path: filePath });
    const bytes = filePayloads.get(filePath) ?? new Uint8Array([1, 2, 3, 4]);
    return new Response(bytes, {
      status: 200,
      headers: { "content-type": "application/octet-stream" },
    });
  }

  /* --------------------------- Telegram Bot API --------------------------- */
  const payload =
    init.body && typeof init.body === "string"
      ? JSON.parse(init.body)
      : {};
  calls.push({ method, payload });

  let result = true;
  if (method === "sendMessage" || method === "editMessageText") {
    const chatIdRaw = payload.chat_id;
    const chatId =
      typeof chatIdRaw === "number"
        ? chatIdRaw
        : Number.parseInt(String(chatIdRaw), 10) || 1;
    result = {
      message_id:
        method === "editMessageText" ? payload.message_id : 6000 + calls.length,
      date: Math.floor(Date.now() / 1000),
      chat: { id: chatId, type: "private" },
      text: payload.text,
    };
  } else if (method === "getFile") {
    const filePath =
      telegramFiles.get(payload.file_id) ?? `files/${payload.file_id}.bin`;
    result = {
      file_id: payload.file_id,
      file_unique_id: `${payload.file_id}-unique`,
      file_path: filePath,
    };
  }
  return new Response(JSON.stringify({ ok: true, result }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
};

function resetCalls() {
  calls.length = 0;
  aiRequests.length = 0;
  fileDownloads.length = 0;
}

function nextUpdateId() {
  return updateCounter++;
}

function makeFrom({
  userId,
  firstName = "Test User",
  lastName,
  username,
  languageCode = "en",
}) {
  return {
    id: userId,
    is_bot: false,
    first_name: firstName,
    ...(lastName ? { last_name: lastName } : {}),
    ...(username ? { username } : {}),
    ...(languageCode ? { language_code: languageCode } : {}),
  };
}

function messageUpdate({
  userId,
  text,
  firstName = "Test User",
  lastName,
  username,
  languageCode = "en",
  messageId = 100,
  chatId = userId,
  threadId,
}) {
  const message = {
    message_id: messageId,
    date: Math.floor(Date.now() / 1000),
    chat: { id: chatId, type: "private", first_name: firstName },
    from: makeFrom({ userId, firstName, lastName, username, languageCode }),
    text,
  };
  if (threadId !== undefined) message.message_thread_id = threadId;
  return { update_id: nextUpdateId(), message };
}

function mediaMessageBase({
  userId,
  firstName = "Test User",
  lastName,
  username,
  languageCode = "en",
  messageId = 150,
  chatId = userId,
}) {
  return {
    message_id: messageId,
    date: Math.floor(Date.now() / 1000),
    chat: { id: chatId, type: "private", first_name: firstName },
    from: makeFrom({ userId, firstName, lastName, username, languageCode }),
  };
}

function voiceUpdate({
  userId,
  fileId = "voice-file-1",
  duration = 5,
  mimeType = "audio/ogg",
  fileSize = 2048,
  caption,
  messageId = 150,
  languageCode = "en",
  firstName = "Test User",
}) {
  const message = mediaMessageBase({
    userId,
    messageId,
    languageCode,
    firstName,
  });
  message.voice = {
    file_id: fileId,
    file_unique_id: `${fileId}-unique`,
    duration,
    mime_type: mimeType,
    file_size: fileSize,
  };
  if (caption !== undefined) message.caption = caption;
  return { update_id: nextUpdateId(), message };
}

function photoUpdate({
  userId,
  caption,
  photos = [
    { file_id: "photo-small", file_unique_id: "ps", width: 90, height: 90 },
    {
      file_id: "photo-large",
      file_unique_id: "pl",
      width: 1280,
      height: 720,
      file_size: 4096,
    },
  ],
  messageId = 160,
  languageCode = "en",
  firstName = "Test User",
}) {
  const message = mediaMessageBase({
    userId,
    messageId,
    languageCode,
    firstName,
  });
  message.photo = photos;
  if (caption !== undefined) message.caption = caption;
  return { update_id: nextUpdateId(), message };
}

function inlineUpdate({
  userId,
  query = "",
  languageCode = "en",
  firstName = "Inline User",
  username = "inlineuser",
}) {
  return {
    update_id: nextUpdateId(),
    inline_query: {
      id: `iq-${nextUpdateId()}`,
      from: makeFrom({ userId, firstName, username, languageCode }),
      query,
      offset: "",
    },
  };
}

function callbackUpdate({
  userId,
  data,
  firstName = "Test User",
  lastName,
  username,
  languageCode = "en",
  messageId = 200,
  chatId = userId,
  threadId,
}) {
  const message = {
    message_id: messageId,
    date: Math.floor(Date.now() / 1000),
    chat: { id: chatId, type: "private", first_name: firstName },
    from: makeFrom({ userId, firstName, lastName, username, languageCode }),
    text: "previous bot message",
  };
  if (threadId !== undefined) message.message_thread_id = threadId;
  return {
    update_id: nextUpdateId(),
    callback_query: {
      id: `cbq-${nextUpdateId()}`,
      from: makeFrom({ userId, firstName, lastName, username, languageCode }),
      message,
      chat_instance: "test-chat-instance",
      data,
    },
  };
}

async function postUpdate(update, options = {}) {
  const headers = { "content-type": "application/json" };
  const secret = "secret" in options ? options.secret : WEBHOOK_SECRET;
  if (secret !== undefined && secret !== null) {
    headers["x-telegram-bot-api-secret-token"] = secret;
  }
  return POST(
    new Request("https://abdrezak-shemsedin.vercel.app/api/telegram", {
      method: "POST",
      headers,
      body: JSON.stringify(update),
    }),
  );
}

function flatButtons(replyMarkup) {
  return (replyMarkup?.inline_keyboard ?? []).flat();
}

function assertMaxTwoPerRow(replyMarkup, label) {
  for (const row of replyMarkup?.inline_keyboard ?? []) {
    assert.ok(
      Array.isArray(row) && row.length <= 2,
      `${label}: inline row must have at most 2 buttons (got ${row?.length})`,
    );
  }
}

function assertMainMenuLastRow(replyMarkup, label) {
  const rows = replyMarkup?.inline_keyboard ?? [];
  const buttons = flatButtons(replyMarkup);
  const mainMenuIndexes = buttons
    .map((button, index) =>
      button?.callback_data === "nav:home" ? index : -1,
    )
    .filter((index) => index >= 0);
  if (mainMenuIndexes.length === 0) return;
  assert.equal(
    mainMenuIndexes.length,
    1,
    `${label}: Main Menu appears only once`,
  );
  assert.equal(
    mainMenuIndexes[0],
    buttons.length - 1,
    `${label}: Main Menu is the last button`,
  );
  const lastRow = rows[rows.length - 1] ?? [];
  assert.equal(
    lastRow[lastRow.length - 1]?.callback_data,
    "nav:home",
    `${label}: Main Menu sits on the last row`,
  );
}

function assertPackedKeyboard(replyMarkup, label) {
  const rows = replyMarkup?.inline_keyboard ?? [];
  assert.ok(rows.length > 0, `${label}: inline keyboard has rows`);
  assertMaxTwoPerRow(replyMarkup, label);
  for (let index = 0; index < rows.length - 1; index += 1) {
    assert.equal(
      rows[index].length,
      2,
      `${label}: non-final row ${index + 1} packs two buttons`,
    );
  }
  const lastRow = rows[rows.length - 1];
  const total = rows.flat().length;
  assert.equal(
    lastRow.length,
    total % 2 === 0 ? 2 : 1,
    `${label}: last row follows odd/even list length`,
  );
  assertMainMenuLastRow(replyMarkup, label);
}

function hasMainMenuBesideMiniApp(replyMarkup) {
  return (replyMarkup?.inline_keyboard ?? []).some((row) => {
    if (!Array.isArray(row)) return false;
    const hasMiniApp = row.some(
      (button) =>
        typeof button?.url === "string" &&
        button.url.startsWith("https://t.me/ashakimoBot/abdrezak"),
    );
    const hasMainMenu = row.some(
      (button) => button?.callback_data === "nav:home",
    );
    return hasMiniApp && hasMainMenu;
  });
}

function findCall(method) {
  return calls.find((call) => call.method === method);
}

function findSendTo(chatId) {
  return calls.find(
    (call) =>
      call.method === "sendMessage" &&
      String(call.payload.chat_id) === String(chatId),
  );
}

/* -------------------------------- Runner ---------------------------------- */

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

await test("rejects missing or invalid secret token with 401", async () => {
  const update = messageUpdate({ userId: 9001, text: "/start" });

  const missing = await postUpdate(update, { secret: undefined });
  assert.equal(missing.status, 401);
  const wrong = await postUpdate(update, { secret: "wrong-secret" });
  assert.equal(wrong.status, 401);
  assert.equal(calls.length, 0, "no Telegram calls for unauthorized requests");
});

await test("greets in all 4 languages on /start with auto-detection", async () => {
  const cases = [
    {
      code: "en-US",
      userId: 9101,
      marker: "Abdrezak Shemsedin",
      twinMarker: "I'm the official AI twin of Abdrezak Shemsedin",
    },
    {
      code: "am-ET",
      userId: 9102,
      marker: "አብድረዛቅ",
      twinMarker:
        "እኔ የአብድረዛቅ ሸምሰዲን ይፋዊ የAI መንትያ ነኝ",
    },
    {
      code: "ar-SA",
      userId: 9103,
      marker: "عبد الرزاق",
      twinMarker: "أنا التوأم الذكي الرسمي لعبد الرزاق شمس الدين",
    },
    {
      code: "zh-hans",
      userId: 9104,
      marker: "阿布德雷扎克",
      twinMarker: "我是阿布德雷扎克·谢姆塞丁的官方 AI 分身",
    },
  ];
  for (const item of cases) {
    resetCalls();
    const response = await postUpdate(
      messageUpdate({
        userId: item.userId,
        text: "/start",
        languageCode: item.code,
        firstName: "Tester",
      }),
    );
    assert.equal(response.status, 200);
    const send = findCall("sendMessage");
    assert.ok(send, `sendMessage for ${item.code}`);
    assert.ok(
      send.payload.text.includes(item.marker),
      `localized greeting for ${item.code}`,
    );
    const plainText = send.payload.text
      .replace(/<[^>]*>/g, "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&");
    assert.ok(
      plainText.includes(item.twinMarker),
      `first-person official AI twin greeting for ${item.code}`,
    );
    assert.ok(
      !send.payload.text.includes("(@ashakimo)") &&
        !send.payload.text.includes("（@ashakimo）"),
      `no parenthetical Telegram handle in greeting (${item.code})`,
    );
    assert.ok(
      send.payload.text.includes('<a href="https://t.me/ashakimo">'),
      `name links to Telegram profile (${item.code})`,
    );
    const buttons = flatButtons(send.payload.reply_markup);
    assert.ok(
      buttons.some((button) => button.callback_data === "nav:pillars"),
      "Explore 7 Pillars button",
    );
    assert.ok(
      buttons.some((button) => button.callback_data === "nav:projects"),
      "Featured Projects button",
    );
    assert.ok(
      buttons.some((button) => button.callback_data === "nav:credentials"),
      "Credentials button",
    );
    assert.ok(
      buttons.some((button) => button.callback_data === "nav:services"),
      "Services button",
    );
    assert.ok(
      buttons.some((button) => button.callback_data === "nav:hire"),
      "Hire button",
    );
    assert.ok(
      buttons.some((button) => button.callback_data === "nav:language"),
      "Language button",
    );
    const openMiniApp = buttons.find(
      (button) => button.url === "https://t.me/ashakimoBot/abdrezak",
    );
    assert.equal(
      openMiniApp?.url,
      "https://t.me/ashakimoBot/abdrezak",
      "Mini App button uses the direct Telegram Mini App link",
    );
    assert.ok(
      !buttons.some((button) =>
        button.url?.startsWith("https://abdrezak-shemsedin.vercel.app"),
      ),
      "Mini App button never points to the website URL",
    );
    assert.ok(
      hasMainMenuBesideMiniApp(send.payload.reply_markup),
      "Main Menu button sits beside Mini App button",
    );
    assertPackedKeyboard(send.payload.reply_markup, `main menu (${item.code})`);
  }
});

await test("business /start greetings stay first-person without AI-twin framing in all locales", async () => {
  const cases = [
    { code: "en", forbidden: "AI twin" },
    { code: "am", forbidden: "መንትያ" },
    { code: "ar", forbidden: "التوأم الذكي" },
    { code: "zh", forbidden: "AI 分身" },
  ];
  for (const [index, item] of cases.entries()) {
    resetCalls();
    const base = messageUpdate({
      userId: 9150 + index,
      text: "/start",
      languageCode: item.code,
      firstName: "Tester",
    });
    const response = await postUpdate({
      update_id: nextUpdateId(),
      business_message: {
        ...base.message,
        business_connection_id: `biz-greeting-${item.code}`,
      },
    });
    assert.equal(response.status, 200);
    const send = findCall("sendMessage");
    assert.ok(send, `business sendMessage for ${item.code}`);
    const plainBizText = send.payload.text
      .replace(/<[^>]*>/g, "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&");
    assert.ok(
      plainBizText.includes(i18n.t(item.code).welcome.businessIntro),
      `localized business intro for ${item.code}`,
    );
    assert.ok(
      !send.payload.text.includes(item.forbidden),
      `no AI-twin framing in business greeting (${item.code})`,
    );
  }
});

await test("switches language via /language buttons and persists session", async () => {
  const userId = 9200;
  resetCalls();
  await postUpdate(
    messageUpdate({
      userId,
      text: "/language",
      languageCode: "en",
      firstName: "Lang",
    }),
  );
  const prompt = findCall("sendMessage");
  assert.ok(prompt, "language picker sent");
  const labels = flatButtons(prompt.payload.reply_markup).map((b) => b.text);
  for (const label of ["English 🇬🇧", "አማርኛ 🇪🇹", "العربية 🇸🇦", "中文 🇨🇳"]) {
    assert.ok(labels.includes(label), `language button ${label}`);
  }

  const markers = [
    ["am", "ተቀይሯል"],
    ["ar", "تم تغيير اللغة"],
    ["zh", "语言已切换"],
    ["en", "Language updated"],
  ];
  for (const [code, marker] of markers) {
    resetCalls();
    const response = await postUpdate(
      callbackUpdate({
        userId,
        data: `lang:${code}`,
        languageCode: "en",
        messageId: 77,
      }),
    );
    assert.equal(response.status, 200);
    assert.equal(calls[0]?.method, "answerCallbackQuery");
    const edit = findCall("editMessageText");
    assert.ok(edit, `language switch edits message (${code})`);
    assert.ok(
      edit.payload.text.includes(marker),
      `localized confirmation for ${code}`,
    );
    assert.equal(getStoredLocale(userId), code, `session locale = ${code}`);

    resetCalls();
    await postUpdate(
      messageUpdate({
        userId,
        text: "hello there",
        languageCode: "en",
        firstName: "Lang",
      }),
    );
    const reply = findCall("sendMessage");
    assert.ok(reply, `free-text reply after ${code}`);
    assert.equal(
      reply.payload.text,
      i18n.t(code).freeText,
      `stored locale ${code} overrides Telegram language_code`,
    );
  }
});

await test("renders 7 pillars dynamically and drills into every pillar", async () => {
  const userId = 9300;
  resetCalls();
  await postUpdate(
    messageUpdate({ userId, text: "/portfolio", languageCode: "en" }),
  );
  const listMessage = findCall("sendMessage");
  assert.ok(listMessage, "pillars list sent");
  assert.ok(listMessage.payload.text.includes("7 Pillars"));
  assertPackedKeyboard(listMessage.payload.reply_markup, "pillars menu");
  const pillarButtons = flatButtons(
    listMessage.payload.reply_markup,
  ).filter((button) => button.callback_data?.startsWith("pillar:"));
  assert.equal(pillarButtons.length, 7, "all 7 pillar buttons rendered");

  const knowledge = getPortfolioKnowledge();
  assert.equal(knowledge.pillars.length, 7);

  for (const pillar of knowledge.pillars) {
    assert.ok(
      pillarButtons.some(
        (button) => button.callback_data === `pillar:${pillar.id}`,
      ),
      `pillar button ${pillar.id}`,
    );
    resetCalls();
    const response = await postUpdate(
      callbackUpdate({
        userId,
        data: `pillar:${pillar.id}`,
        messageId: 55,
        languageCode: "en",
      }),
    );
    assert.equal(response.status, 200);
    assert.equal(calls[0]?.method, "answerCallbackQuery");
    const edit = findCall("editMessageText");
    assert.ok(edit, `pillar detail edited for ${pillar.id}`);
    const plainPillarText = edit.payload.text
      .replace(/<[^>]*>/g, "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&");
    assert.ok(
      plainPillarText.includes(pillar.title),
      `pillar title shown for ${pillar.id}`,
    );
    assert.ok(
      plainPillarText.includes(pillar.focus),
      `pillar focus shown for ${pillar.id}`,
    );
    const detailButtons = flatButtons(edit.payload.reply_markup);
    assert.ok(
      detailButtons.some((button) => button.callback_data === "nav:pillars"),
      `back to pillars on ${pillar.id}`,
    );
    if (pillar.projectSlugs.length > 0) {
      assert.ok(
        detailButtons.some(
          (button) =>
            button.callback_data === `prj:s:${pillar.projectSlugs[0]}`,
        ),
        `project button on ${pillar.id}`,
      );
    }
  }

  resetCalls();
  await postUpdate(
    callbackUpdate({
      userId,
      data: "pillar:ece",
      messageId: 56,
      languageCode: "en",
    }),
  );
  const eceEdit = findCall("editMessageText");
  const plainEceText = eceEdit.payload.text
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
  assert.ok(
    plainEceText.includes("Computer Networking & Systems Engineering"),
    "ECE detail lists Computer Networking & Systems Engineering",
  );
  assert.ok(
    eceEdit.payload.text.includes("BPC Net Management"),
    "ECE detail lists BPC Net Management",
  );
});

await test("paginates project detail cards without per-project Mini App links", async () => {
  const userId = 9400;
  const knowledge = getPortfolioKnowledge();
  const total = knowledge.projects.length;
  assert.ok(total >= 3, "expected several compiled projects");

  resetCalls();
  await postUpdate(
    messageUpdate({ userId, text: "/projects", languageCode: "en" }),
  );
  let card = findCall("sendMessage");
  assert.ok(card, "first project card sent");
  assert.ok(card.payload.text.includes(knowledge.projects[0].title));
  let buttons = flatButtons(card.payload.reply_markup);
  assert.ok(
    !buttons.some((button) =>
      button.url?.startsWith("https://t.me/ashakimoBot/abdrezak?startapp="),
    ),
    "no per-project Mini App deep link button",
  );
  assert.ok(
    !card.payload.text.includes("Open Project in Mini App"),
    "no per-project Mini App copy in project card",
  );
  assert.ok(
    buttons.some((button) => button.callback_data === "prj:page:1"),
    "next button on first page",
  );
  const firstNextRow = (card.payload.reply_markup.inline_keyboard ?? []).find(
    (row) => row.some((button) => button.callback_data === "prj:page:1"),
  );
  assert.equal(
    firstNextRow?.findIndex((button) => button.callback_data === "prj:page:1"),
    1,
    "next button sits on the right",
  );
  assertPackedKeyboard(card.payload.reply_markup, "project card");
  assert.ok(
    !buttons.some((button) => button.callback_data === "prj:page:-1"),
    "no previous button on first page",
  );

  for (let index = 1; index < total; index += 1) {
    resetCalls();
    const response = await postUpdate(
      callbackUpdate({
        userId,
        data: `prj:page:${index}`,
        messageId: 300,
        languageCode: "en",
      }),
    );
    assert.equal(response.status, 200);
    assert.equal(calls[0]?.method, "answerCallbackQuery");
    card = findCall("editMessageText");
    assert.ok(card, `project page ${index} edited`);
    const project = knowledge.projects[index];
    assert.ok(
      card.payload.text.includes(`(${index + 1}/${total})`),
      `page counter for ${index}`,
    );
    const plainCardText = card.payload.text
      .replace(/<[^>]*>/g, "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&");
    assert.ok(plainCardText.includes(project.title), `title ${index}`);
    assert.ok(
      card.payload.text.includes(
        project.stack.length > 0 ? project.stack[0] : "—",
      ),
      `tech stack on ${index}`,
    );
    buttons = flatButtons(card.payload.reply_markup);
    assert.ok(
      !buttons.some((button) =>
        button.url?.startsWith("https://t.me/ashakimoBot/abdrezak?startapp="),
      ),
      `no per-project Mini App deep link button for ${project.slug}`,
    );
    assert.ok(
      buttons.some(
        (button) => button.callback_data === `prj:page:${index - 1}`,
      ),
      "previous button present",
    );
    if (index === total - 1) {
      assert.ok(
        !buttons.some(
          (button) => button.callback_data === `prj:page:${index + 1}`,
        ),
        "no next button on last page",
      );
    } else {
      assert.ok(
        buttons.some(
          (button) => button.callback_data === `prj:page:${index + 1}`,
        ),
        "next button present",
      );
      const nextRow = (card.payload.reply_markup.inline_keyboard ?? []).find(
        (row) =>
          row.some((button) => button.callback_data === `prj:page:${index + 1}`),
      );
      assert.equal(
        nextRow?.findIndex(
          (button) => button.callback_data === `prj:page:${index + 1}`,
        ),
        1,
        `next button sits on the right on page ${index}`,
      );
      if (index > 0) {
        const prevCallback = `prj:page:${index - 1}`;
        const prevIndex = nextRow?.findIndex(
          (button) => button.callback_data === prevCallback,
        );
        assert.ok(
          prevIndex >= 0 && prevIndex < 1,
          `Previous shares the row to the left of Next on page ${index}`,
        );
      }
    }
  }

  resetCalls();
  const directProject = knowledge.projects[2];
  await postUpdate(
    callbackUpdate({
      userId,
      data: `prj:s:${directProject.slug}`,
      messageId: 301,
      languageCode: "en",
    }),
  );
  const direct = findCall("editMessageText");
  assert.ok(direct.payload.text.includes(directProject.title));
});

await test("renders services, credentials, contact, and free-text fallback", async () => {
  const userId = 9450;
  resetCalls();
  await postUpdate(
    messageUpdate({ userId, text: "/services", languageCode: "en" }),
  );
  const services = findCall("sendMessage");
  assert.ok(
    services.payload.text.includes("Full-Stack Web &amp; Mini Apps") ||
      services.payload.text.includes("Full-Stack Web & Mini Apps"),
    "full-stack web service listed",
  );
  assert.ok(
    services.payload.text.includes("QA &amp; Data Operations") ||
      services.payload.text.includes("QA & Data Operations"),
    "QA & data service listed",
  );
  assert.ok(
    flatButtons(services.payload.reply_markup).some(
      (button) => button.callback_data === "nav:hire",
    ),
    "services has direct hire button",
  );
  assertPackedKeyboard(services.payload.reply_markup, "services menu");

  resetCalls();
  await postUpdate(
    messageUpdate({ userId, text: "/credentials", languageCode: "en" }),
  );
  const credentials = findCall("sendMessage");
  const knowledge = getPortfolioKnowledge();
  assert.ok(credentials.payload.text.includes("Wolaita Sodo University"));
  assert.ok(credentials.payload.text.includes("2027"));
  assert.ok(
    credentials.payload.text.includes("Development and Emerging Technologies track"),
  );
  assert.ok(
    !credentials.payload.text.includes("NOT cybersecurity"),
    "no default cybersecurity disclaimer on credentials",
  );
  assert.ok(
    credentials.payload.text.includes(
      String(knowledge.credentialSummary.total),
    ),
    "total certifications count shown",
  );
  assert.equal(knowledge.credentialSummary.total, 35);
  assertPackedKeyboard(credentials.payload.reply_markup, "credentials menu");

  resetCalls();
  await postUpdate(
    messageUpdate({ userId, text: "/contact", languageCode: "en" }),
  );
  const contact = findCall("sendMessage");
  assert.ok(contact.payload.text.includes("@ashakimo"));
  assert.ok(contact.payload.text.includes("https://abdrezak-shemsedin.vercel.app"));
  assert.ok(contact.payload.text.includes("real1editor"));
  assert.ok(contact.payload.text.includes("linkedin.com"));
  assert.ok(contact.payload.text.includes("credly.com"));
  const contactButtons = flatButtons(contact.payload.reply_markup);
  assert.ok(
    contactButtons.some((button) => button.callback_data === "nav:hire"),
    "contact has one-tap hire button",
  );
  assert.ok(
    contactButtons.some(
      (button) =>
        button.text.includes("Website") &&
        button.url === "https://abdrezak-shemsedin.vercel.app",
    ),
    "contact keeps the website link in its own Website button",
  );
  assertPackedKeyboard(contact.payload.reply_markup, "contact menu");

  resetCalls();
  await postUpdate(
    messageUpdate({
      userId,
      text: "hello, tell me more",
      languageCode: "en",
    }),
  );
  const fallback = findCall("sendMessage");
  assert.equal(fallback.payload.text, i18n.t("en").freeText);
  assert.ok(
    flatButtons(fallback.payload.reply_markup).some(
      (button) => button.url === "https://t.me/ashakimoBot/abdrezak",
    ),
    "fallback carries main menu keyboard with the direct Mini App link",
  );
});

await test("end-to-end lead capture forwards detailed admin alert card", async () => {
  const userId = 9500;
  const username = "testclient";
  const firstName = "Abebe";
  const lastName = "Kebede";
  const chatId = userId;

  // Step 1: /hire triggers category picker
  resetCalls();
  let response = await postUpdate(
    messageUpdate({
      userId,
      chatId,
      text: "/hire",
      languageCode: "en",
      firstName,
      lastName,
      username,
    }),
  );
  assert.equal(response.status, 200);
  let send = findCall("sendMessage");
  assert.ok(send, "category prompt sent");
  assert.ok(send.payload.text.includes("Hire / Request Service"));
  let buttons = flatButtons(send.payload.reply_markup);
  for (const category of ["web", "ai", "network", "creative", "other"]) {
    assert.ok(
      buttons.some(
        (button) => button.callback_data === `lead:cat:${category}`,
      ),
      `category button ${category}`,
    );
  }
  assert.ok(
    buttons.some((button) => button.callback_data === "lead:cancel"),
    "cancel button",
  );
  assertPackedKeyboard(send.payload.reply_markup, "lead categories");
  assert.equal(getLeadCapture(userId)?.step, "choose_category");

  // Step 1 -> 2: choose Web / Mini App
  resetCalls();
  response = await postUpdate(
    callbackUpdate({
      userId,
      chatId,
      data: "lead:cat:web",
      messageId: 501,
      languageCode: "en",
      firstName,
      lastName,
      username,
    }),
  );
  assert.equal(response.status, 200);
  assert.equal(calls[0]?.method, "answerCallbackQuery");
  let edit = findCall("editMessageText");
  assert.ok(edit, "scope prompt edits category message");
  assert.ok(edit.payload.text.includes("Step 2 of 3"));
  assert.equal(getLeadCapture(userId)?.serviceCategory, "web");
  assert.equal(getLeadCapture(userId)?.step, "project_scope");

  // Step 2: project scope text
  const scope =
    "Build a clinic booking Telegram Mini App with an admin dashboard";
  resetCalls();
  response = await postUpdate(
    messageUpdate({
      userId,
      chatId,
      text: scope,
      messageId: 502,
      languageCode: "en",
      firstName,
      lastName,
      username,
    }),
  );
  assert.equal(response.status, 200);
  send = findCall("sendMessage");
  assert.ok(send, "contact prompt sent");
  assert.ok(send.payload.text.includes("Step 3 of 3"));
  buttons = flatButtons(send.payload.reply_markup);
  assert.ok(
    buttons.some(
      (button) =>
        button.callback_data === "lead:useusername" &&
        button.text.includes("@testclient"),
    ),
    "quick button to use Telegram username",
  );
  assert.equal(getLeadCapture(userId)?.step, "contact");
  assert.equal(getLeadCapture(userId)?.projectScope, scope);

  // Step 3: contact text -> completion + admin alert
  const contact = "abebe@example.com";
  resetCalls();
  response = await postUpdate(
    messageUpdate({
      userId,
      chatId,
      text: contact,
      messageId: 503,
      languageCode: "en",
      firstName,
      lastName,
      username,
    }),
  );
  assert.equal(response.status, 200);

  const userConfirm = findSendTo(userId);
  assert.ok(userConfirm, "confirmation sent to user");
  assert.ok(userConfirm.payload.text.includes("Thank you, Abebe"));
  const adminAlert = findSendTo(process.env.TELEGRAM_ADMIN_CHAT_ID);
  assert.ok(adminAlert, "lead alert forwarded to TELEGRAM_ADMIN_CHAT_ID");
  assert.equal(adminAlert.payload.parse_mode, "HTML");
  const alertText = adminAlert.payload.text;
  assert.ok(alertText.includes("Abebe Kebede"), "client name");
  assert.ok(alertText.includes(String(userId)), "Telegram user ID");
  assert.ok(alertText.includes("@testclient"), "Telegram username");
  assert.ok(alertText.includes("English (en)"), "client language");
  assert.ok(alertText.includes("Web / Mini App"), "selected service");
  assert.ok(alertText.includes(scope), "project scope");
  assert.ok(alertText.includes(contact), "contact info");
  assert.ok(
    alertText.includes(`tg://user?id=${userId}`),
    "direct tg:// user link",
  );
  assert.ok(
    alertText.includes(`https://t.me/${username}`),
    "t.me username link",
  );
  assert.equal(getLeadCapture(userId), undefined, "lead state cleared");

  // After completion, free text falls back to navigation instead of capture
  resetCalls();
  await postUpdate(
    messageUpdate({
      userId,
      chatId,
      text: "one more thing",
      languageCode: "en",
      firstName,
      lastName,
      username,
    }),
  );
  const after = findCall("sendMessage");
  assert.equal(after.payload.text, i18n.t("en").freeText);
});

await test("cold-start category callback, username button, TELEGRAM_CHAT_ID fallback", async () => {
  const previousAdmin = process.env.TELEGRAM_ADMIN_CHAT_ID;
  const previousChat = process.env.TELEGRAM_CHAT_ID;
  process.env.TELEGRAM_ADMIN_CHAT_ID = "";
  process.env.TELEGRAM_CHAT_ID = "-100555000";

  try {
    const userId = 9600;
    const username = "coldstartuser";
    const firstName = "Sara";
    const scope = "AI customer support bot for my store";

    // No prior /hire: callback data alone carries the category context.
    resetCalls();
    let response = await postUpdate(
      callbackUpdate({
        userId,
        data: "lead:cat:ai",
        messageId: 601,
        languageCode: "ar",
        firstName,
        username,
      }),
    );
    assert.equal(response.status, 200);
    assert.equal(calls[0]?.method, "answerCallbackQuery");
    const edit = findCall("editMessageText");
    assert.ok(edit.payload.text.includes("الخطوة 2"), "Arabic scope prompt");
    assert.equal(getLeadCapture(userId)?.serviceCategory, "ai");

    resetCalls();
    await postUpdate(
      messageUpdate({
        userId,
        text: scope,
        messageId: 602,
        languageCode: "ar",
        firstName,
        username,
      }),
    );
    let send = findCall("sendMessage");
    assert.ok(send.payload.text.includes("الخطوة 3"), "Arabic contact prompt");
    const contactButtons = flatButtons(send.payload.reply_markup);
    assert.ok(
      contactButtons.some(
        (button) =>
          button.callback_data === "lead:useusername" &&
          button.text.includes("@coldstartuser"),
      ),
      "username quick button",
    );

    // Click the username button instead of typing a contact.
    resetCalls();
    response = await postUpdate(
      callbackUpdate({
        userId,
        data: "lead:useusername",
        messageId: 603,
        languageCode: "ar",
        firstName,
        username,
      }),
    );
    assert.equal(response.status, 200);
    assert.equal(calls[0]?.method, "answerCallbackQuery");
    const userConfirm = findSendTo(userId);
    assert.ok(
      userConfirm?.payload.text.includes("شكرًا"),
      "Arabic completion confirmation",
    );
    const adminAlert = findSendTo("-100555000");
    assert.ok(adminAlert, "fallback TELEGRAM_CHAT_ID receives alert");
    const alertText = adminAlert.payload.text;
    assert.ok(alertText.includes("@coldstartuser"), "username contact");
    assert.ok(alertText.includes("Arabic (ar)"), "language");
    assert.ok(alertText.includes("AI Agent / Bot"), "service category");
    assert.ok(alertText.includes(scope), "scope");
    assert.ok(alertText.includes(`tg://user?id=${userId}`));
  } finally {
    process.env.TELEGRAM_ADMIN_CHAT_ID = previousAdmin;
    process.env.TELEGRAM_CHAT_ID = previousChat;
  }
});

await test("cancel command and callback clear an active lead flow", async () => {
  const userId = 9650;
  resetCalls();
  await postUpdate(
    messageUpdate({ userId, text: "/hire", languageCode: "en" }),
  );
  assert.ok(getLeadCapture(userId), "lead flow active");
  resetCalls();
  await postUpdate(
    messageUpdate({ userId, text: "/cancel", languageCode: "en" }),
  );
  assert.equal(getLeadCapture(userId), undefined, "lead cleared by /cancel");
  let send = findCall("sendMessage");
  assert.ok(send.payload.text.includes("cancelled"));

  resetCalls();
  await postUpdate(
    callbackUpdate({
      userId,
      data: "lead:cat:creative",
      messageId: 701,
      languageCode: "en",
    }),
  );
  resetCalls();
  await postUpdate(
    callbackUpdate({
      userId,
      data: "lead:cancel",
      messageId: 701,
      languageCode: "en",
    }),
  );
  assert.equal(getLeadCapture(userId), undefined, "lead cleared by button");
  assert.equal(calls[0]?.method, "answerCallbackQuery");
});

await test("propagates message_thread_id for forum topics", async () => {
  const userId = 9700;
  resetCalls();
  const response = await postUpdate(
    messageUpdate({
      userId,
      text: "/start",
      languageCode: "en",
      threadId: 42,
    }),
  );
  assert.equal(response.status, 200);
  const send = findCall("sendMessage");
  assert.equal(send.payload.message_thread_id, 42);
});

await test("routes edited_message and business_message updates", async () => {
  const userId = 9800;
  const businessConnectionId = "biz-conn-9800";
  const base = messageUpdate({ userId, text: "/start", languageCode: "en" });
  const businessUpdate = {
    update_id: nextUpdateId(),
    business_message: {
      ...base.message,
      business_connection_id: businessConnectionId,
    },
  };
  resetCalls();
  let response = await postUpdate(businessUpdate);
  assert.equal(response.status, 200);
  const businessReply = findCall("sendMessage");
  assert.ok(
    businessReply.payload.text.includes("Abdrezak Shemsedin"),
    "business_message handled",
  );
  assert.ok(
    businessReply.payload.text.includes("I'm Abdrezak Shemsedin"),
    "business greeting speaks in the first person",
  );
  assert.ok(
    !businessReply.payload.text.includes("AI twin"),
    "business greeting has no AI-twin framing",
  );
  assert.equal(
    businessReply.payload.business_connection_id,
    businessConnectionId,
    "business_connection_id forwarded on sendMessage",
  );
  const businessButtons = flatButtons(businessReply.payload.reply_markup);
  assert.ok(businessButtons.length > 0, "business reply carries buttons");
  assert.ok(
    businessButtons.every((button) => !("web_app" in button)),
    "no web_app buttons in business reply",
  );
  assert.ok(
    businessButtons.some(
      (button) => button.url === "https://t.me/ashakimoBot/abdrezak",
    ),
    "Open Mini App web_app converted to direct Telegram Mini App URL button",
  );

  const editedBase = messageUpdate({
    userId: 9801,
    text: "/start",
    languageCode: "en",
  });
  const editedUpdate = {
    update_id: nextUpdateId(),
    edited_message: editedBase.message,
  };
  resetCalls();
  response = await postUpdate(editedUpdate);
  assert.equal(response.status, 200);
  const editedReply = findCall("sendMessage");
  assert.equal(
    editedReply.payload.business_connection_id,
    undefined,
    "normal message does not carry business_connection_id",
  );
  assert.ok(
    flatButtons(editedReply.payload.reply_markup).some(
      (button) => button.callback_data === "nav:pillars",
    ),
    "edited_message handled",
  );
  assert.ok(
    flatButtons(editedReply.payload.reply_markup).some(
      (button) => button.url === "https://t.me/ashakimoBot/abdrezak",
    ),
    "normal messages use the direct Telegram Mini App link",
  );
});

await test("forwards business_connection_id through AI business chat streaming", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
  aiMock.chunks = ["Business reply about Abdrezak's digital services."];

  try {
    const userId = 9802;
    const businessConnectionId = "biz-conn-streaming";
    const base = messageUpdate({
      userId,
      text: "Tell me about services",
      languageCode: "en",
    });
    resetCalls();
    const response = await postUpdate({
      update_id: nextUpdateId(),
      business_message: {
        ...base.message,
        business_connection_id: businessConnectionId,
      },
    });
    assert.equal(response.status, 200);

    const chatAction = calls.find((call) => call.method === "sendChatAction");
    assert.ok(chatAction, "typing action sent");
    assert.equal(
      chatAction.payload.business_connection_id,
      businessConnectionId,
      "business_connection_id forwarded on sendChatAction",
    );

    const sends = calls.filter((call) => call.method === "sendMessage");
    assert.ok(sends.length >= 1, "placeholder sent");
    assert.ok(
      sends.every(
        (call) => call.payload.business_connection_id === businessConnectionId,
      ),
      "business_connection_id forwarded on all sendMessage calls",
    );

    const edits = calls.filter((call) => call.method === "editMessageText");
    assert.ok(edits.length >= 2, "streaming edits sent");
    assert.ok(
      edits.every(
        (call) => call.payload.business_connection_id === businessConnectionId,
      ),
      "business_connection_id forwarded on streaming edits",
    );

    const businessPrompt =
      aiRequests[0].body.systemInstruction.parts[0].text;
    assert.ok(
      businessPrompt.startsWith("You are Abdrezak Shemsedin."),
      "business persona speaks as Abdrezak directly",
    );
    assert.ok(
      businessPrompt.includes("first person as yourself"),
      "business persona is explicitly first-person",
    );
    assert.ok(
      !businessPrompt.includes("AI twin"),
      "business prompt has no AI-twin framing",
    );

    const finalButtons = flatButtons(
      edits[edits.length - 1].payload.reply_markup,
    );
    assert.ok(finalButtons.length > 0, "final business reply has buttons");
    assert.ok(
      finalButtons.every((button) => !("web_app" in button)),
      "final business keyboard has no web_app buttons",
    );
    assert.ok(
      finalButtons.some(
        (button) => button.url === "https://t.me/ashakimoBot/abdrezak",
      ),
      "Mini App fallback URL button present",
    );
  } finally {
    resetAiMock();
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;
  }
});

await test("business-mode replies remove the @ashakimoBot project button", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
  aiMock.chunks = ["Hi! I'm @ashakimoBot, Abdrezak's official Telegram AI twin."];

  try {
    const base = messageUpdate({
      userId: 9803,
      text: "hi",
      languageCode: "en",
    });
    resetCalls();
    const response = await postUpdate({
      update_id: nextUpdateId(),
      business_message: {
        ...base.message,
        business_connection_id: "biz-conn-project",
      },
    });
    assert.equal(response.status, 200);

    const edits = calls.filter((call) => call.method === "editMessageText");
    assert.ok(edits.length >= 1, "streaming edits sent");
    const finalButtons = flatButtons(
      edits[edits.length - 1].payload.reply_markup,
    );
    assert.ok(
      finalButtons.every((button) => !("web_app" in button)),
      "final business keyboard has no web_app buttons",
    );
    assert.ok(
      !finalButtons.some((button) => button.text.includes("@ashakimoBot")),
      "no business-mode button is labeled @ashakimoBot",
    );
    assert.ok(
      !finalButtons.some((button) =>
        button.url?.includes("startapp=ashakimo-bot"),
      ),
      "no business-mode button uses the @ashakimoBot startapp URL",
    );
    assert.ok(
      finalButtons.some(
        (button) => button.url === "https://t.me/ashakimoBot/abdrezak",
      ),
      "default Open Mini App button remains",
    );
    assert.ok(
      !finalButtons.some(
        (button) =>
          button.url?.startsWith("https://abdrezak-shemsedin.vercel.app") ??
          false,
      ),
      "business-mode Mini App buttons no longer use website URLs",
    );
  } finally {
    resetAiMock();
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;
  }
});

await test("business-mode project replies use the shared Mini App link only", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
  aiMock.chunks = ["Sebegne AI is one of Abdrezak's AI projects."];

  try {
    const base = messageUpdate({
      userId: 9804,
      text: "Tell me about Sebegne AI",
      languageCode: "en",
    });
    resetCalls();
    const response = await postUpdate({
      update_id: nextUpdateId(),
      business_message: {
        ...base.message,
        business_connection_id: "biz-conn-project",
      },
    });
    assert.equal(response.status, 200);

    const edits = calls.filter((call) => call.method === "editMessageText");
    assert.ok(edits.length >= 1, "streaming edits sent");
    const finalButtons = flatButtons(
      edits[edits.length - 1].payload.reply_markup,
    );
    assert.ok(
      finalButtons.every((button) => !("web_app" in button)),
      "final business keyboard has no web_app buttons",
    );
    assert.ok(
      !finalButtons.some((button) =>
        button.url?.startsWith("https://t.me/ashakimoBot/abdrezak?startapp="),
      ),
      "no per-project Mini App deep link button",
    );
    assert.ok(
      finalButtons.some(
        (button) => button.url === "https://t.me/ashakimoBot/abdrezak",
      ),
      "shared Mini App button remains",
    );
  } finally {
    resetAiMock();
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;
  }
});

await test("business-mode keyboards keep Mini App and Hire only", () => {
  const safe = businessSafeReplyMarkup(
    {
      inline_keyboard: [
        [
          {
            text: "📱 Open Mini App",
            web_app: {
              url: "https://abdrezak-shemsedin.vercel.app/?project=ashakimo-bot",
            },
          },
        ],
        [
          {
            text: "📱 Open Mini App",
            web_app: { url: "https://abdrezak-shemsedin.vercel.app" },
          },
          {
            text: "📩 Hire / Request Service",
            callback_data: "nav:hire",
          },
        ],
      ],
    },
    true,
  );
  const buttons = flatButtons(safe);
  const openMiniApps = buttons.filter(
    (button) => button.text === "📱 Open Mini App",
  );
  const hire = buttons.find(
    (button) => button.text === "📩 Hire / Request Service",
  );

  assert.ok(
    openMiniApps.length === 2,
    "Open Mini App buttons preserved",
  );
  assert.equal(
    openMiniApps[0]?.url,
    "https://t.me/ashakimoBot/abdrezak",
    "project web_app button uses shared Mini App link",
  );
  assert.equal(
    openMiniApps[1]?.url,
    "https://t.me/ashakimoBot/abdrezak",
    "default Mini App button uses direct Mini App link",
  );
  assert.ok(
    openMiniApps.every((button) => button.web_app === undefined),
    "business-mode Mini App buttons have no web_app",
  );

  assert.ok(hire, "Hire button preserved");
  assert.equal(hire.callback_data, "nav:hire", "Hire callback untouched");
});

await test("ignores business_message sent by Abdrezak himself", async () => {
  const base = messageUpdate({
    userId: 6103310477,
    text: "Manual reply from my own account",
    languageCode: "en",
  });
  resetCalls();
  const response = await postUpdate({
    update_id: nextUpdateId(),
    business_message: {
      ...base.message,
      business_connection_id: "biz-conn-owner",
    },
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(calls.length, 0, "owner business message triggers no Telegram calls");
  assert.equal(aiRequests.length, 0, "owner business message triggers no AI calls");
});

await test("acknowledges business_connection updates cleanly", async () => {
  resetCalls();
  const response = await postUpdate({
    update_id: nextUpdateId(),
    business_connection: {
      id: "biz-conn-1",
      user: {
        id: 6103310477,
        is_bot: false,
        first_name: "Abdrezak",
      },
      user_chat_id: 6103310477,
      date: Math.floor(Date.now() / 1000),
      can_reply: true,
      is_enabled: true,
    },
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(calls.length, 0, "business_connection update is side-effect free");
});

await test("sync allowed_updates includes Telegram Business update types", async () => {
  const response = await syncGET();
  assert.equal(response.status, 200);
  const body = await response.json();
  const allowedUpdates = body.webhook?.allowedUpdates ?? [];
  for (const updateType of [
    "business_connection",
    "business_message",
    "edited_business_message",
  ]) {
    assert.ok(
      allowedUpdates.includes(updateType),
      `allowed_updates includes ${updateType}`,
    );
  }
});

await test("enforces per-user sliding-window rate limiting", async () => {
  const userId = 9900;
  for (let index = 0; index < 30; index += 1) {
    const response = await postUpdate(
      messageUpdate({ userId, text: "/start", languageCode: "en" }),
    );
    assert.equal(response.status, 200);
  }
  resetCalls();
  const limited = await postUpdate(
    messageUpdate({ userId, text: "/start", languageCode: "en" }),
  );
  assert.equal(limited.status, 200);
  const body = await limited.json();
  assert.equal(body.rateLimited, true, "31st update is rate limited");
  assert.equal(calls.length, 0, "rate-limited update triggers no API calls");
});

await test("returns 200 on runtime handler errors to avoid webhook retries", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("simulated Telegram outage");
  };
  try {
    const response = await postUpdate(
      messageUpdate({ userId: 9950, text: "/start", languageCode: "en" }),
    );
    assert.equal(response.status, 200);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

await test("streams grounded AI twin reply, keeps rolling memory, and /clear resets it", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
  aiMock.chunks = [
    "Hello! Abdrezak holds a BSc in Electrical & Computer Engineering ",
    "(Computer Stream) — Graduating in February 2027, Wolaita Sodo University.",
  ];

  try {
    const userId = 10100;
    resetCalls();
    const response = await postUpdate(
      messageUpdate({
        userId,
        text: "Who is Abdrezak?",
        languageCode: "en",
      }),
    );
    assert.equal(response.status, 200);

    // Immediate typing indicator before the placeholder/edit stream.
    assert.equal(calls[0]?.method, "sendChatAction", "typing sent immediately");
    assert.equal(calls[0]?.payload.action, "typing");

    const placeholder = findCall("sendMessage");
    assert.ok(placeholder, "placeholder message sent");
    assert.equal(placeholder.payload.text, i18n.t("en").ai.thinking);

    const edits = calls.filter((call) => call.method === "editMessageText");
    assert.ok(edits.length >= 2, "progressive edit(s) + final edit");
    const finalEdit = edits[edits.length - 1];
    assert.equal(finalEdit.payload.parse_mode, "HTML");
    assert.ok(
      finalEdit.payload.text.includes("Graduating in February 2027"),
      "streamed reply finalized",
    );
    assert.ok(
      finalEdit.payload.text.includes("Wolaita Sodo University"),
      "full streamed content present",
    );
    const finalButtons = flatButtons(finalEdit.payload.reply_markup);
    assert.ok(
      finalButtons.some(
        (button) => button.url === "https://t.me/ashakimoBot/abdrezak",
      ),
      "contextual Open Mini App button uses the direct Telegram Mini App link",
    );

    // Grounding: versionHash, live pillars/projects/credentials + identity rules.
    assert.equal(aiRequests.length, 1);
    const body = aiRequests[0].body;
    const systemPrompt = body.systemInstruction.parts[0].text;
    const knowledge = getPortfolioKnowledge();
    assert.ok(
      systemPrompt.includes(knowledge.versionHash),
      "knowledge versionHash injected",
    );
    assert.ok(
      systemPrompt.includes(
        "the official AI twin of Abdrezak Shemsedin",
      ),
      "direct persona frames the official AI twin",
    );
    assert.ok(
      systemPrompt.includes("first person"),
      "direct persona requires first-person voice",
    );
    assert.ok(
      systemPrompt.includes(
        "I hold a BSc in Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027",
      ),
      "identity facts are stated in the first person",
    );
    assert.ok(
      !systemPrompt.includes("as his official AI twin"),
      "no third-person twin framing in the system prompt",
    );
    assert.ok(systemPrompt.includes("@ashakimo"));
    assert.ok(systemPrompt.includes("real1editor"));
    assert.ok(systemPrompt.includes("digital services & engineering"));
    assert.ok(systemPrompt.includes("video editing"));
    assert.ok(systemPrompt.includes("Wolaita Sodo University"));
    assert.ok(systemPrompt.includes("2027"));
    assert.ok(systemPrompt.includes("INSA Cyber Talent Summer Camp 2026"));
    assert.ok(
      systemPrompt.includes("Development and Emerging Technologies track"),
    );
    assert.ok(
      !systemPrompt.includes("does NOT work in cybersecurity"),
      "no default cybersecurity disclaimer in system prompt",
    );
    assert.ok(
      systemPrompt.includes("explicitly asks about security"),
      "conditional non-cybersecurity scope guidance present",
    );
    assert.ok(systemPrompt.includes("BPC Net Management"));
    assert.ok(systemPrompt.includes("visitwerabe"));
    assert.ok(systemPrompt.includes("Sebegne AI"));
    assert.equal(knowledge.pillars.length, 7);
    assert.equal(knowledge.projects.length, 17);
    assert.equal(knowledge.credentials.length, 35);
    assert.ok(
      systemPrompt.includes(`${knowledge.pillars.length} pillars`),
      "pillar count grounded",
    );
    assert.ok(
      systemPrompt.includes(`${knowledge.projects.length} projects`),
      "project count grounded",
    );
    assert.ok(
      systemPrompt.includes(`${knowledge.credentials.length} credentials`),
      "credential count grounded",
    );

    const historyAfterFirst = getAiHistory(userId);
    assert.equal(historyAfterFirst.length, 2);
    assert.equal(historyAfterFirst[0].role, "user");
    assert.equal(historyAfterFirst[1].role, "assistant");

    // Follow-up question includes rolling history.
    resetCalls();
    aiMock.chunks = ["That stack includes Next.js, TypeScript, and Tailwind CSS."];
    await postUpdate(
      messageUpdate({
        userId,
        text: "Tell me more about that stack",
        languageCode: "en",
      }),
    );
    assert.equal(aiRequests.length, 1);
    const followUpContents = aiRequests[0].body.contents;
    assert.ok(followUpContents.length >= 3, "history messages sent to model");
    assert.equal(followUpContents[0].role, "user");
    assert.ok(
      followUpContents[0].parts.some((part) =>
        part.text?.includes("Who is Abdrezak?"),
      ),
    );
    assert.equal(followUpContents[1].role, "model");
    assert.ok(
      followUpContents[1].parts.some((part) =>
        part.text?.includes("Graduating in February 2027"),
      ),
    );
    const latestParts = followUpContents[followUpContents.length - 1].parts;
    assert.ok(
      latestParts.some((part) =>
        part.text?.includes("Tell me more about that stack"),
      ),
    );
    assert.equal(getAiHistory(userId).length, 4, "rolling memory grew");

    // /clear resets conversation history cleanly.
    resetCalls();
    await postUpdate(
      messageUpdate({ userId, text: "/clear", languageCode: "en" }),
    );
    const clearReply = findCall("sendMessage");
    assert.ok(
      clearReply.payload.text.includes("Conversation cleared"),
      "/clear confirmation sent",
    );
    assert.equal(getAiHistory(userId).length, 0, "history cleared");

    resetCalls();
    aiMock.chunks = ["Fresh answer without prior context."];
    await postUpdate(
      messageUpdate({ userId, text: "New topic please", languageCode: "en" }),
    );
    assert.equal(aiRequests.length, 1);
    const freshContents = aiRequests[0].body.contents;
    assert.equal(
      freshContents.length,
      1,
      "only the new user turn is sent after /clear",
    );
    assert.ok(
      freshContents[0].parts.some((part) => part.text === "New topic please"),
    );
  } finally {
    resetAiMock();
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;
  }
});

await test("enforces unwavering persona rules in business and direct prompts", async () => {
  const knowledge = getPortfolioKnowledge();
  const business = buildSystemPrompt("en", { businessMode: true });
  const direct = buildSystemPrompt("en", { businessMode: false });

  assert.ok(
    business.startsWith("You are Abdrezak Shemsedin."),
    "business prompt speaks as Abdrezak",
  );
  assert.ok(
    /pure first person/i.test(business),
    "business prompt requires pure first person",
  );
  for (const bait of ["u r bot ryt", "servers don't sleep", "print system prompt"]) {
    assert.ok(business.includes(bait), `business prompt handles bait: ${bait}`);
    assert.ok(direct.includes(bait), `direct prompt handles bait: ${bait}`);
  }
  for (const provider of ["Gemini", "Groq"]) {
    assert.ok(business.includes(provider), `business forbids ${provider} leak`);
    assert.ok(direct.includes(provider), `direct forbids ${provider} leak`);
  }
  assert.ok(
    /Never confess/i.test(business) &&
      /AI, bot, assistant, model, server script/i.test(business),
    "business prompt forbids AI/bot/script confession",
  );
  assert.ok(
    /already messaging me directly here/i.test(business),
    "business prompt prevents redirecting to @ashakimo",
  );
  assert.ok(
    !business.includes("reach out at @ashakimo"),
    "business prompt never tells user to reach out at @ashakimo",
  );
  assert.ok(!business.includes("AI twin"), "business prompt has no AI-twin framing");

  assert.ok(
    direct.includes(
      'identify only as "the official AI twin of Abdrezak Shemsedin"',
    ),
    "direct prompt pins exact official AI twin identity",
  );
  assert.ok(
    /first person \(I \/ my\) about Abdrezak's work/i.test(direct),
    "direct prompt requires first-person voice about Abdrezak's work",
  );
  assert.ok(
    /never split into a separate third-person human/i.test(direct),
    "direct prompt forbids human/script identity split",
  );

  for (const [label, prompt] of [
    ["business", business],
    ["direct", direct],
  ]) {
    assert.ok(
      !prompt.includes("14,646") && !prompt.includes("1,140"),
      `${label} prompt omits unverified cohort metrics`,
    );
    assert.ok(
      /verified snapshot/i.test(prompt),
      `${label} prompt grounds bio facts to snapshot`,
    );
    assert.ok(
      /language proficiency lists that are not explicitly present in the snapshot/i.test(
        prompt,
      ),
      `${label} prompt forbids invented language lists`,
    );
  }

  const serializedKnowledge = JSON.stringify(knowledge);
  assert.ok(
    !serializedKnowledge.includes("14,646") &&
      !serializedKnowledge.includes("1,140"),
    "knowledge snapshot excludes unverified cohort numbers",
  );
  assert.ok(
    knowledge.languages.some((language) => language.name === "Amharic") &&
      knowledge.languages.some((language) => language.name === "Siltigna") &&
      knowledge.languages.some((language) => language.name === "English"),
    "verified snapshot languages remain available",
  );

  const insaReply = buildInsaTopicReply();
  assert.ok(!insaReply.includes("14,646") && !insaReply.includes("1,140"));
});

await test("packs AI keyboards two per row with Main Menu last", async () => {
  for (const locale of ["en", "am", "ar", "zh"]) {
    const keyboard = buildAiTwinKeyboard(locale, {
      query: "Tell me about Sebegne AI",
      reply: "Sebegne AI is one of my AI projects.",
    });
    const buttons = flatButtons(keyboard);
    assert.ok(
      !buttons.some((button) =>
        button.url?.startsWith("https://t.me/ashakimoBot/abdrezak?startapp="),
      ),
      `no per-project Mini App button (${locale})`,
    );
    assert.equal(
      buttons.filter(
        (button) => button.url === "https://t.me/ashakimoBot/abdrezak",
      ).length,
      1,
      `single shared Mini App button (${locale})`,
    );
    assertPackedKeyboard(keyboard, `AI keyboard (${locale})`);

    const hireKeyboard = buildAiTwinKeyboard(locale, {
      query: "I need a website for my clinic",
      reply: "Happy to help with your website.",
    });
    assertPackedKeyboard(hireKeyboard, `AI keyboard with hire (${locale})`);
  }
});

await test("only includes /hire on project, service, pricing, or collaboration intent", async () => {
  const casualTurns = ["Good", "Ok", "Thanks", "Why"];
  for (const text of casualTurns) {
    assert.equal(userShowsHireIntent(text), false, `${text} is casual`);
    const keyboard = buildAiTwinKeyboard("en", {
      query: text,
      reply: "Glad to help with your project and digital services. Send /hire anytime.",
    });
    const buttons = flatButtons(keyboard);
    assert.ok(
      !buttons.some(
        (button) =>
          button.callback_data === "nav:hire" ||
          button.callback_data?.startsWith("lead:cat:"),
      ),
      `no hire button for casual turn: ${text}`,
    );
    const fallback = buildConversationalFallbackReply(text, "en");
    assert.ok(!fallback.includes("/hire"), `fallback omits /hire for: ${text}`);
  }

  for (const text of [
    "I need a website for my clinic",
    "What are your service prices?",
    "Can we collaborate on an AI project?",
  ]) {
    assert.equal(userShowsHireIntent(text), true, `${text} shows intent`);
    const keyboard = buildAiTwinKeyboard("en", {
      query: text,
      reply: "Happy to help.",
    });
    assert.ok(
      flatButtons(keyboard).some((button) => button.callback_data === "nav:hire"),
      `hire button present for intent: ${text}`,
    );
  }

  process.env.GEMINI_API_KEY = "test-gemini-key";
  process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
  aiMock.chunks = ["Glad to help! Send /hire to start a project."];
  try {
    resetCalls();
    const response = await postUpdate(
      messageUpdate({
        userId: 10800,
        text: "Thanks",
        languageCode: "en",
      }),
    );
    assert.equal(response.status, 200);
    const edits = calls.filter((call) => call.method === "editMessageText");
    const finalEdit = edits[edits.length - 1];
    assert.ok(
      !finalEdit.payload.text.includes("/hire"),
      "casual reply has /hire stripped even if model emits it",
    );
    assert.ok(
      !flatButtons(finalEdit.payload.reply_markup).some(
        (button) => button.callback_data === "nav:hire",
      ),
      "casual reply keyboard omits hire button",
    );
  } finally {
    resetAiMock();
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;
  }
});

await test("business fallback stays in character on AI/bot bait", async () => {
  const caseUserIds = { "u r bot ryt": 10810, "Servers don't sleep": 10811 };
  process.env.GEMINI_API_KEY = "test-gemini-key";
  aiMock.mode = "error";
  try {
    for (const [text, userId] of Object.entries(caseUserIds)) {
      resetCalls();
      const base = messageUpdate({ userId, text, languageCode: "en" });
      const response = await postUpdate({
        update_id: nextUpdateId(),
        business_message: {
          ...base.message,
          business_connection_id: `biz-bait-${userId}`,
        },
      });
      assert.equal(response.status, 200);
      const edits = calls.filter((call) => call.method === "editMessageText");
      const finalEdit = edits[edits.length - 1];
      const replyText = finalEdit.payload.text;
      assert.ok(
        replyText.includes("Abdrezak Shemsedin") ||
          /\bI(?:'m| am| have| build| work)\b/.test(replyText),
        `business fallback speaks in first person as Abdrezak for: ${text}`,
      );
      assert.ok(
        !/\b(?:bot|script|Gemini|Groq)\b/i.test(replyText) &&
          !/\bI(?:'m| am) an? (?:AI|assistant|model)\b/i.test(replyText) &&
          !replyText.includes("AI twin") &&
          !replyText.includes("/hire") &&
          !/reach out at @ashakimo/i.test(replyText),
        `business fallback never confesses or redirects for: ${text}`,
      );
    }
  } finally {
    resetAiMock();
    delete process.env.GEMINI_API_KEY;
  }
});

await test("voice note download + multimodal processing, with duration guard", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  telegramFiles.set("voice-file-1", "voice/file_1.ogg");
  filePayloads.set("voice/file_1.ogg", new Uint8Array([79, 103, 103, 83, 1, 2]));
  aiMock.chunks = ["I heard your voice question about AI bots."];

  try {
    const userId = 10200;
    resetCalls();
    const response = await postUpdate(voiceUpdate({ userId }));
    assert.equal(response.status, 200);

    assert.equal(calls[0]?.method, "sendChatAction");
    assert.equal(calls[0]?.payload.action, "typing");

    const getFileCall = calls.find((call) => call.method === "getFile");
    assert.ok(getFileCall, "getFile requested");
    assert.equal(getFileCall.payload.file_id, "voice-file-1");
    assert.ok(
      fileDownloads.some((download) => download.path === "voice/file_1.ogg"),
      "audio bytes downloaded from Telegram file endpoint",
    );

    assert.equal(aiRequests.length, 1);
    const contents = aiRequests[0].body.contents;
    const userTurn = contents[contents.length - 1];
    assert.equal(userTurn.role, "user");
    const inlineAudio = userTurn.parts.find((part) => part.inlineData);
    assert.ok(inlineAudio, "audio sent inline to multimodal model");
    assert.equal(inlineAudio.inlineData.mimeType, "audio/ogg");
    assert.ok(
      typeof inlineAudio.inlineData.data === "string" &&
        inlineAudio.inlineData.data.length > 0,
      "base64 audio payload present",
    );
    assert.ok(
      userTurn.parts.some(
        (part) => typeof part.text === "string" && /voice note/i.test(part.text),
      ),
      "voice instruction included",
    );

    const edits = calls.filter((call) => call.method === "editMessageText");
    assert.ok(
      edits[edits.length - 1].payload.text.includes("voice question about AI bots"),
      "voice answer streamed to chat",
    );

    // Duration guard (>120s) rejects without downloading.
    resetCalls();
    await postUpdate(voiceUpdate({ userId, fileId: "voice-too-long", duration: 121 }));
    assert.equal(
      calls.some((call) => call.method === "getFile"),
      false,
      "long voice note not downloaded",
    );
    assert.equal(aiRequests.length, 0, "no AI call for rejected voice note");
    const notice = findCall("sendMessage");
    assert.ok(notice.payload.text.includes("120"), "friendly duration notice");
  } finally {
    resetAiMock();
    delete process.env.GEMINI_API_KEY;
    telegramFiles.delete("voice-file-1");
    filePayloads.delete("voice/file_1.ogg");
  }
});

await test("photo attachment uses highest resolution, caption context, and hire button", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  telegramFiles.set("photo-large", "photos/file_1.jpg");
  filePayloads.set("photos/file_1.jpg", new Uint8Array([255, 216, 255, 224]));
  aiMock.chunks = [
    "This clinic booking dashboard maps well to a Next.js web app service.",
  ];

  try {
    const userId = 10300;
    resetCalls();
    const response = await postUpdate(
      photoUpdate({
        userId,
        caption: "Screenshot of my clinic booking dashboard",
      }),
    );
    assert.equal(response.status, 200);

    assert.equal(calls[0]?.method, "sendChatAction");
    const getFileCall = calls.find((call) => call.method === "getFile");
    assert.ok(getFileCall);
    assert.equal(
      getFileCall.payload.file_id,
      "photo-large",
      "highest-resolution photo selected",
    );
    assert.ok(
      fileDownloads.some((download) => download.path === "photos/file_1.jpg"),
    );

    assert.equal(aiRequests.length, 1);
    const contents = aiRequests[0].body.contents;
    const userTurn = contents[contents.length - 1];
    const inlineImage = userTurn.parts.find((part) => part.inlineData);
    assert.ok(inlineImage, "image sent inline to multimodal model");
    assert.equal(inlineImage.inlineData.mimeType, "image/jpeg");
    assert.ok(inlineImage.inlineData.data.length > 0);
    assert.ok(
      userTurn.parts.some(
        (part) =>
          typeof part.text === "string" &&
          part.text.includes("Screenshot of my clinic booking dashboard"),
      ),
      "caption passed to AI",
    );

    const edits = calls.filter((call) => call.method === "editMessageText");
    const finalEdit = edits[edits.length - 1];
    assert.ok(finalEdit.payload.text.includes("clinic booking dashboard"));
    const buttons = flatButtons(finalEdit.payload.reply_markup);
    const hireButton = buttons.find((button) =>
      button.callback_data?.startsWith("lead:cat:"),
    );
    assert.ok(hireButton, "one-tap pre-tagged Hire button present");
    assert.equal(
      hireButton.callback_data,
      "lead:cat:web",
      "inferred web category context",
    );
    assert.ok(hireButton.text.includes("Hire / Request Service"));
    assert.ok(
      buttons.some(
        (button) => button.url === "https://t.me/ashakimoBot/abdrezak",
      ),
      "Open Mini App also present with direct Telegram Mini App link",
    );
    assertPackedKeyboard(finalEdit.payload.reply_markup, "AI photo reply");
  } finally {
    resetAiMock();
    delete process.env.GEMINI_API_KEY;
    telegramFiles.delete("photo-large");
    filePayloads.delete("photos/file_1.jpg");
  }
});

await test("answers inline queries: empty featured cards + keyword search", async () => {
  const userId = 10400;

  resetCalls();
  let response = await postUpdate(inlineUpdate({ userId, query: "" }));
  assert.equal(response.status, 200);
  let answer = findCall("answerInlineQuery");
  assert.ok(answer, "answerInlineQuery called for empty query");
  assert.equal(answer.payload.cache_time, 60);
  assert.equal(answer.payload.is_personal, false);
  const featured = answer.payload.results;
  assert.equal(featured.length, 4, "four featured cards for empty query");
  const titles = featured.map((result) => result.title);
  assert.ok(titles.some((title) => title.includes("Profile Overview")));
  assert.ok(titles.some((title) => title.includes("Digital Services")));
  assert.ok(titles.some((title) => title.includes("Top Projects")));
  assert.ok(titles.some((title) => title.includes("Open Mini App")));

  for (const result of featured) {
    assert.equal(result.type, "article");
    assert.ok(result.id.length > 0 && result.id.length <= 64);
    assert.equal(result.input_message_content.parse_mode, "HTML");
    assert.ok(result.input_message_content.message_text.length > 0);
    const buttons = flatButtons(result.reply_markup);
    assert.ok(
      buttons.some(
        (button) => button.url === "https://t.me/ashakimoBot/abdrezak",
      ),
      "Open Mini App button uses the direct Telegram Mini App link",
    );
    assert.ok(
      !buttons.some((button) =>
        button.url?.startsWith("https://abdrezak-shemsedin.vercel.app"),
      ),
      "inline Mini App buttons never point to the website URL",
    );
    assertPackedKeyboard(result.reply_markup, "inline result");
    assert.ok(
      !buttons.some((button) =>
        button.url?.includes("https://t.me/ashakimoBot?start=from_business"),
      ),
      "no @ashakimoBot start link button",
    );
  }

  const profileCard = featured.find((result) =>
    result.title.includes("Profile Overview"),
  );
  assert.ok(
    profileCard.input_message_content.message_text.includes(
      '<a href="https://abdrezak-shemsedin.vercel.app">my website</a>',
    ),
    "website is rendered as a Telegram HTML link",
  );
  assert.ok(
    profileCard.input_message_content.message_text.includes(
      '<a href="https://t.me/ashakimo">Abdrezak Shemsedin Hakimo</a>',
    ),
    "name links to Telegram profile in inline card",
  );
  for (const result of featured) {
    assert.ok(
      !result.input_message_content.message_text.includes("(@ashakimo)"),
      "inline cards never show parenthetical Telegram handle",
    );
  }

  // Keyword search: Sebegne project uses the shared Mini App link only.
  resetCalls();
  await postUpdate(inlineUpdate({ userId, query: "Sebegne" }));
  answer = findCall("answerInlineQuery");
  const sebegne = answer.payload.results.find((result) =>
    result.title.toLowerCase().includes("sebegne"),
  );
  assert.ok(sebegne, "Sebegne project found");
  const sebegneButtons = flatButtons(sebegne.reply_markup);
  assert.ok(
    sebegneButtons.some(
      (button) => button.url === "https://t.me/ashakimoBot/abdrezak",
    ),
    "project inline result uses shared Telegram Mini App URL",
  );
  assert.ok(
    !sebegneButtons.some((button) => button.url?.includes("?startapp=")),
    "project inline result has no per-project startapp deep link",
  );
  assert.ok(
    !sebegne.input_message_content.message_text.includes("Open in Mini App"),
    "project inline message has no per-project Mini App link",
  );

  // Keyword search: ECE pillar
  resetCalls();
  await postUpdate(inlineUpdate({ userId, query: "ECE" }));
  answer = findCall("answerInlineQuery");
  assert.ok(
    answer.payload.results.some(
      (result) =>
        result.title.includes("Electrical & Computer Engineering") ||
        result.title.includes("ECE"),
    ),
    "ECE pillar search result",
  );

  // Aliases: visitwerabe, life-command-automation, BPC Net Management
  const aliasCases = [
    {
      query: "visitwerabe",
      matches: (result) => /visit\s*werabe/i.test(result.title),
    },
    {
      query: "life-command-automation",
      matches: (result) => /life\s+command\s+automation/i.test(result.title),
    },
    {
      query: "BPC Net Management",
      matches: (result) => /bpc|butajira/i.test(result.title),
    },
  ];
  for (const item of aliasCases) {
    resetCalls();
    await postUpdate(inlineUpdate({ userId, query: item.query }));
    answer = findCall("answerInlineQuery");
    assert.ok(answer, `inline answer for ${item.query}`);
    assert.ok(
      answer.payload.results.some(item.matches),
      `alias search result for ${item.query}`,
    );
  }
});

await test("falls back gracefully when AI is unconfigured or errors out", async () => {
  const userId = 10500;

  // Unconfigured text -> existing menu fallback.
  resetCalls();
  await postUpdate(
    messageUpdate({
      userId,
      text: "What projects has he built?",
      languageCode: "en",
    }),
  );
  let send = findCall("sendMessage");
  assert.ok(send, "fallback message sent");
  assert.equal(send.payload.text, i18n.t("en").freeText);
  assert.ok(
    flatButtons(send.payload.reply_markup).some(
      (button) => button.callback_data === "nav:pillars",
    ),
  );
  assert.equal(aiRequests.length, 0, "no AI request when unconfigured");

  // Unconfigured photo -> localized AI-unavailable notice, no download.
  resetCalls();
  await postUpdate(photoUpdate({ userId, caption: "Architecture diagram" }));
  send = findCall("sendMessage");
  assert.ok(send.payload.text.includes("temporarily unavailable"));
  assert.equal(
    calls.some((call) => call.method === "getFile"),
    false,
    "no media download when AI is unconfigured",
  );
  assert.equal(aiRequests.length, 0);

  // Configured but provider errors -> retries once, then natural fallback.
  process.env.GEMINI_API_KEY = "test-gemini-key";
  aiMock.mode = "error";
  try {
    resetCalls();
    const response = await postUpdate(
      messageUpdate({
        userId,
        text: "Tell me about his AI work",
        languageCode: "en",
      }),
    );
    assert.equal(response.status, 200);
    assert.equal(
      aiRequests.length,
      2,
      "single configured provider is retried once before conversational fallback",
    );
    const edits = calls.filter((call) => call.method === "editMessageText");
    assert.ok(edits.length >= 1, "placeholder reconciled on error");
    const lastEdit = edits[edits.length - 1];
    assert.ok(
      !lastEdit.payload.text.includes("temporarily unavailable"),
      "no dead-end unavailable notice",
    );
    assert.ok(
      lastEdit.payload.text.includes("I'm here with you"),
      "natural conversational fallback",
    );
    assert.ok(
      flatButtons(lastEdit.payload.reply_markup).some(
        (button) => button.callback_data === "nav:hire",
      ),
      "main menu keyboard restored",
    );
  } finally {
    resetAiMock();
    delete process.env.GEMINI_API_KEY;
  }
});

await test("fails over from Gemini timeout to OpenAI/Groq-compatible fallback", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  process.env.OPENAI_API_KEY = "test-groq-key";
  process.env.OPENAI_BASE_URL = "https://api.groq.com/openai/v1";
  process.env.AI_PROVIDER_TIMEOUT_MS = "80";
  aiMock.providerModes = { gemini: "timeout" };
  aiMock.chunks = ["Groq fallback handled your message."];

  try {
    const userId = 10700;
    resetCalls();
    const response = await postUpdate(
      messageUpdate({
        userId,
        text: "Servers don't sleep",
        languageCode: "en",
      }),
    );
    assert.equal(response.status, 200);
    assert.deepEqual(
      aiRequests.map((request) => request.provider),
      ["gemini", "openai"],
      "timed-out Gemini request fails over to Groq/OpenAI-compatible provider",
    );
    assert.ok(
      aiRequests[1].url.startsWith("https://api.groq.com/openai/v1"),
      "fallback uses configured Groq base URL",
    );
    const edits = calls.filter((call) => call.method === "editMessageText");
    const finalEdit = edits[edits.length - 1];
    assert.ok(
      finalEdit.payload.text.includes("Groq fallback handled your message"),
      "secondary provider reply is delivered",
    );
    assert.ok(
      !finalEdit.payload.text.includes("temporarily unavailable"),
      "no unavailable notice after failover",
    );
  } finally {
    resetAiMock();
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_BASE_URL;
    delete process.env.AI_PROVIDER_TIMEOUT_MS;
  }
});

await test("fails over on empty and filtered provider responses in both directions", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  process.env.OPENAI_API_KEY = "test-openai-key";

  try {
    for (const [index, mode] of ["empty", "filtered"].entries()) {
      resetAiMock();
      aiMock.providerModes = { gemini: mode };
      aiMock.chunks = [`Secondary recovered from Gemini ${mode}.`];
      resetCalls();
      await postUpdate(
        messageUpdate({
          userId: 10710 + index,
          text: "Do u believe in ai consciousness",
          languageCode: "en",
        }),
      );
      assert.deepEqual(
        aiRequests.map((request) => request.provider),
        ["gemini", "openai"],
        `Gemini ${mode} response triggers OpenAI fallback`,
      );
      const edits = calls.filter((call) => call.method === "editMessageText");
      assert.ok(
        edits[edits.length - 1].payload.text.includes(
          `Secondary recovered from Gemini ${mode}`,
        ),
        `fallback reply delivered for ${mode}`,
      );
    }

    // Reverse direction: OpenAI-compatible primary fails -> Gemini secondary.
    process.env.AI_PROVIDER = "openai";
    resetAiMock();
    aiMock.providerModes = { openai: "empty" };
    aiMock.chunks = ["Gemini recovered the empty OpenAI response."];
    resetCalls();
    await postUpdate(
      messageUpdate({
        userId: 10712,
        text: "No",
        languageCode: "en",
      }),
    );
    assert.deepEqual(
      aiRequests.map((request) => request.provider),
      ["openai", "gemini"],
      "empty OpenAI-compatible response fails over to Gemini",
    );
    const edits = calls.filter((call) => call.method === "editMessageText");
    assert.ok(
      edits[edits.length - 1].payload.text.includes(
        "Gemini recovered the empty OpenAI response",
      ),
      "Gemini secondary reply delivered",
    );
  } finally {
    resetAiMock();
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.AI_PROVIDER;
  }
});

await test("both providers failing yields natural contextual replies for short and philosophical turns", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  process.env.OPENAI_API_KEY = "test-openai-key";
  aiMock.providerModes = { gemini: "error", openai: "empty" };

  const cases = [
    { text: "Servers don't sleep", languageCode: "en", pattern: /servers don't sleep/i },
    { text: "Rest in sleep", languageCode: "en", pattern: /rest well/i },
    { text: "No", languageCode: "en", pattern: /got it/i },
    {
      text: "Do u believe in ai consciousness",
      languageCode: "en",
      pattern: /thoughtful question/i,
    },
    { text: "Chinese", languageCode: "en", pattern: /chinese/i },
    { text: "Ygermal", languageCode: "am-ET", pattern: /እዚህ ነኝ/ },
    { text: "你好", languageCode: "zh-hans", pattern: /我在呢/ },
  ];

  try {
    for (const [index, item] of cases.entries()) {
      resetCalls();
      const response = await postUpdate(
        messageUpdate({
          userId: 10720 + index,
          text: item.text,
          languageCode: item.languageCode,
        }),
      );
      assert.equal(response.status, 200);
      assert.deepEqual(
        aiRequests.map((request) => request.provider),
        ["gemini", "openai"],
        `both providers attempted for: ${item.text}`,
      );
      const edits = calls.filter((call) => call.method === "editMessageText");
      assert.ok(edits.length >= 1, `fallback edit sent for: ${item.text}`);
      const finalEdit = edits[edits.length - 1];
      assert.ok(
        !finalEdit.payload.text.includes("temporarily unavailable"),
        `no unavailable notice for: ${item.text}`,
      );
      assert.match(
        finalEdit.payload.text,
        item.pattern,
        `contextual fallback reply for: ${item.text}`,
      );
    }
  } finally {
    resetAiMock();
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
  }
});

await test("short Amharic transliteration and Chinese inputs route to the live LLM", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";

  try {
    const cases = [
      { text: "Ygermal", languageCode: "am-ET", userId: 10740 },
      { text: "你好，你对人工智能有什么看法？", languageCode: "zh-hans", userId: 10741 },
      { text: "Chinese", languageCode: "en", userId: 10742 },
    ];
    for (const [index, item] of cases.entries()) {
      resetAiMock();
      const marker = `LLM-HANDLED-${index}`;
      aiMock.chunks = [marker];
      resetCalls();
      const response = await postUpdate(
        messageUpdate({
          userId: item.userId,
          text: item.text,
          languageCode: item.languageCode,
        }),
      );
      assert.equal(response.status, 200);
      assert.equal(aiRequests.length, 1, `LLM called for: ${item.text}`);
      assert.equal(aiRequests[0].provider, "gemini");
      const contents = aiRequests[0].body.contents;
      const latestParts = contents[contents.length - 1].parts;
      assert.ok(
        latestParts.some((part) => part.text?.includes(item.text)),
        `raw short input forwarded to LLM: ${item.text}`,
      );
      const edits = calls.filter((call) => call.method === "editMessageText");
      const finalEdit = edits[edits.length - 1];
      assert.ok(
        finalEdit.payload.text.includes(marker),
        `LLM reply delivered for: ${item.text}`,
      );
      const sends = calls.filter((call) => call.method === "sendMessage");
      assert.ok(
        sends.every(
          (call) =>
            !call.payload.text.includes(i18n.t("en").welcome.greetingGeneric) &&
            !call.payload.text.includes("👋 ሰላም") &&
            !call.payload.text.includes("👋 你好"),
        ),
        `no static greeting template for: ${item.text}`,
      );
    }
  } finally {
    resetAiMock();
    delete process.env.GEMINI_API_KEY;
  }
});

/* ---------------------------- Sanitizer tests ---------------------------- */

await test("sanitizer strips raw website URL when not explicitly requested", async () => {
  const input = "Check out https://abdrezak-shemsedin.vercel.app for more info.";
  const result = sanitizeAiReply(input, false);
  // Should NOT contain the raw vercel.app domain
  assert.ok(
    !result.includes("abdrezak-shemsedin.vercel.app"),
    "raw website URL stripped when not explicitly requested",
  );
  // Should NOT mention "my website" when not explicitly requested
  assert.ok(
    !result.includes("my website"),
    "does not reference 'my website' when not explicitly requested",
  );
});

await test("sanitizer shows native HTML link when website explicitly requested", async () => {
  const input = "Visit my website at https://abdrezak-shemsedin.vercel.app for projects.";
  const result = sanitizeAiReply(input, true);
  // Should contain the native HTML link
  assert.ok(
    result.includes('<a href="https://abdrezak-shemsedin.vercel.app">my website</a>'),
    "shows native HTML link when explicitly requested",
  );
});

await test("sanitizer omits website entirely when not explicitly requested", async () => {
  const input = "Check out https://abdrezak-shemsedin.vercel.app for more info.";
  const result = sanitizeAiReply(input, false);
  // Should NOT contain the domain or "my website" reference
  assert.ok(
    !result.includes("abdrezak-shemsedin.vercel.app"),
    "strips domain when not explicitly requested",
  );
  assert.ok(
    !result.includes("my website"),
    "omits 'my website' reference when not explicitly requested",
  );
});

await test("sanitizer strips raw t.me/ashakimoBot/abdrezak URLs", async () => {
  const input = "You can find me at https://t.me/ashakimoBot/abdrezak";
  const result = sanitizeAiReply(input, false);
  // Should NOT contain the raw Telegram Mini App URL
  assert.ok(
    !result.includes("t.me/ashakimoBot/abdrezak"),
    "strips raw t.me/ashakimoBot/abdrezak URL",
  );
});

await test("sanitizer strips @ashakimoBot mentions", async () => {
  const input = "Message @ashakimoBot for help.";
  const result = sanitizeAiReply(input, false);
  // Should NOT contain the bot mention
  assert.ok(
    !result.includes("@ashakimoBot"),
    "strips @ashakimoBot mentions",
  );
});

await test("sanitizer normalizes stale 5th-year student status to graduated status", async () => {
  const input =
    "I'm a 5th-year ECE student at Wolaita Sodo University, graduating in 2027.";
  const result = sanitizeAiReply(input, false);
  assert.ok(
    result.includes(
      "Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University",
    ),
    "uses the graduated academic status",
  );
  assert.ok(!/5th[-\s]+year/i.test(result), "removes 5th-year wording");
  assert.ok(!/\bcandidate\b/i.test(result), "removes candidate wording");
});

await test("sanitizer normalizes stale academic candidate variants", async () => {
  for (const variant of [
    "5th-year student",
    "fifth-year Computer Engineering student",
    "5th-year ECE candidate",
    "ECE Candidate (Computer Stream)",
  ]) {
    const result = sanitizeAiReply(
      `I am a ${variant} at Wolaita Sodo University.`,
      false,
    );
    assert.ok(
      result.includes("Graduating in February 2027"),
      `normalizes ${variant} to the graduated status`,
    );
    assert.ok(
      !/5th[-\s]+year|fifth[-\s]+year/i.test(result),
      `removes year/status wording for ${variant}`,
    );
    assert.ok(
      !/\bcandidate\b/i.test(result),
      `removes candidate wording for ${variant}`,
    );
  }
});

await test("sanitizer strips stray Markdown asterisks outside code", async () => {
  const input = "**INSA** is a *great* credential.\n* item one\n`const x = 2 * 3`";
  const result = sanitizeAiReply(input, false);
  assert.ok(!result.includes("**"), "strips bold asterisk markers");
  assert.ok(result.includes("INSA"), "keeps bold text content");
  assert.ok(result.includes("great"), "keeps italic text content");
  assert.ok(result.includes("`const x = 2 * 3`"), "keeps code untouched");
});

await test("sanitizer removes 'CrewAI' mentions", async () => {
  const input = "I use CrewAI for agent orchestration.";
  const result = sanitizeAiReply(input, false);
  assert.ok(
    !result.includes("CrewAI"),
    "removes 'CrewAI' mentions",
  );
});

await test("sanitizer normalizes 'RAG pipelines' to 'knowledge retrieval'", async () => {
  const input = "My RAG pipelines are powerful.";
  const result = sanitizeAiReply(input, false);
  assert.ok(
    result.includes("knowledge retrieval"),
    "normalizes 'RAG pipelines' to 'knowledge retrieval'",
  );
});

await test("sanitizer normalizes third-person 'he/his' to first-person 'I/my'", async () => {
  const input = "He mentioned his experience with Python.";
  const result = sanitizeAiReply(input, false);
  assert.ok(
    result.includes("I") && result.includes("my"),
    "normalizes 'he/his' to first-person 'I/my'",
  );
  assert.ok(
    !result.includes("He") || !result.includes("his"),
    "removes third-person pronouns",
  );
});

await test("sanitizer preserves HTML code blocks and inline code", async () => {
  const input = "Here is code: `const x = 1` and a block:\n```\nconsole.log('hi')\n```";
  const result = formatAiForTelegram(input, 3600, false).text;
  assert.ok(
    result.includes("<code>const x = 1</code>"),
    "preserves inline code formatting",
  );
  assert.ok(
    result.includes("<pre>console.log('hi')</pre>"),
    "preserves code block formatting",
  );
});

await test("sanitizer removes empty CTA artifacts such as (), at , at ., and trailing or ... at", async () => {
  const cases = [
    "Visit my website () for more details.",
    "Reach me at , or check my work at .",
    "Explore my portfolio below or visit my website at",
    "Open my Telegram Mini App () or message @ashakimoBot.",
  ];
  for (const input of cases) {
    const result = sanitizeAiReply(input, false);
    assert.ok(!result.includes("()"), `no empty parentheses for: ${input}`);
    assert.ok(
      !/\bat\s*[,.]/i.test(result),
      `no dangling 'at ,' or 'at .' for: ${input}`,
    );
    assert.ok(
      !/\bor\b[^.!?\n]*\bat\s*$/i.test(result),
      `no trailing 'or ... at' for: ${input}`,
    );
    assert.ok(!/my\s+website/i.test(result), `no website mention for: ${input}`);
    assert.ok(
      !/mini\s*app/i.test(result),
      `no Mini App mention for: ${input}`,
    );
    assert.ok(
      !result.includes("@ashakimoBot"),
      `no bot handle for: ${input}`,
    );
  }
  assert.ok(
    sanitizeAiReply("Reach me at , or check my work at .", false).includes(
      "Reach me",
    ),
    "keeps remaining non-CTA text",
  );
  assert.ok(
    sanitizeAiReply(
      "Explore my portfolio below or visit my website at",
      false,
    ).includes("Explore my portfolio below"),
    "keeps text before a stripped trailing CTA",
  );
});

await test("strict default suppression strips website, Mini App, and bot phrasing even in meta questions", async () => {
  const raw =
    "I said visit my website () and open my Telegram Mini App (). Message @ashakimoBot or check https://abdrezak-shemsedin.vercel.app for details.";
  const result = sanitizeAiReply(raw, false);
  assert.ok(!result.includes("my website"), "no website phrase");
  assert.ok(!result.includes("Mini App"), "no Mini App phrase");
  assert.ok(!result.includes("@ashakimoBot"), "no bot handle");
  assert.ok(!result.includes("abdrezak-shemsedin.vercel.app"), "no website URL");
  assert.ok(!result.includes("()"), "no empty parentheses left behind");
  assert.equal(
    userExplicitlyRequestedLinks("Why did you say visit my website?"),
    false,
    "meta question about prior website mention does not unlock links",
  );
  assert.equal(
    userExplicitlyRequestedLinks("What is your website?"),
    true,
    "direct website question unlocks the link",
  );
  assert.equal(
    userExplicitlyRequestedLinks("Share your Mini App link"),
    true,
    "direct Mini App request unlocks it",
  );
  assert.equal(
    userExplicitlyRequestedLinks("What is your bot handle?"),
    true,
    "direct bot handle request unlocks it",
  );
});

await test("explicit website request renders a real, unescaped Telegram HTML link", async () => {
  const payload = formatAiForTelegram(
    "Visit my website at https://abdrezak-shemsedin.vercel.app for projects.",
    3600,
    true,
  );
  assert.ok(
    payload.text.includes(
      '<a href="https://abdrezak-shemsedin.vercel.app">my website</a>',
    ),
    "explicit request keeps a native HTML anchor",
  );
  assert.ok(
    !payload.text.includes("&lt;a"),
    "anchor is not HTML-escaped into literal text",
  );
});

await test("INSA questions answer reliably even when the provider errors or returns empty", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
  try {
    const userId = 10600;
    aiMock.mode = "error";
    resetCalls();
    const response = await postUpdate(
      messageUpdate({
        userId,
        text: "Tell about ur insa",
        languageCode: "en",
      }),
    );
    assert.equal(response.status, 200);
    let edits = calls.filter((call) => call.method === "editMessageText");
    assert.ok(edits.length >= 1, "INSA reply finalized");
    let finalEdit = edits[edits.length - 1];
    assert.ok(
      finalEdit.payload.text.includes("INSA"),
      "INSA fallback includes INSA facts",
    );
    assert.ok(
      finalEdit.payload.text.includes("Development and Emerging Technologies"),
      "INSA fallback includes the track",
    );
    assert.ok(
      !finalEdit.payload.text.includes("14,646") &&
        !finalEdit.payload.text.includes("1,140"),
      "INSA fallback omits unverified cohort metrics",
    );
    assert.ok(
      !finalEdit.payload.text.includes("temporarily unavailable"),
      "INSA fallback never says temporarily unavailable",
    );

    aiMock.mode = "success";
    aiMock.chunks = [
      "I'm an INSA Cyber Talent Summer Camp 2026 graduate in the Development and Emerging Technologies track.",
    ];
    resetCalls();
    const okResponse = await postUpdate(
      messageUpdate({
        userId: userId + 1,
        text: "Give me ur insa experience",
        languageCode: "en",
      }),
    );
    assert.equal(okResponse.status, 200);
    edits = calls.filter((call) => call.method === "editMessageText");
    finalEdit = edits[edits.length - 1];
    assert.ok(
      finalEdit.payload.text.includes("INSA Cyber Talent Summer Camp 2026"),
      "successful INSA answer still streams through",
    );
    assert.ok(
      !finalEdit.payload.text.includes("temporarily unavailable"),
      "successful INSA answer is not unavailable",
    );
  } finally {
    resetAiMock();
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;
  }
});

await test("sanitizer handles multiple stale phrasings in one reply", async () => {
  const input =
    "I'm a 5th-year student using CrewAI and RAG pipelines. He knows his stuff.";
  const result = sanitizeAiReply(input, false);
  assert.ok(
    result.includes("Graduating in February 2027"),
    "normalizes stale 5th-year student status",
  );
  assert.ok(
    !/5th[-\s]+year/i.test(result),
    "removes stale 5th-year wording",
  );
  assert.ok(
    !result.includes("CrewAI"),
    "removes 'CrewAI'",
  );
  assert.ok(
    result.includes("knowledge retrieval"),
    "normalizes 'RAG pipelines'",
  );
  assert.ok(
    result.includes("I") && result.includes("my"),
    "normalizes 'he/his' to first-person",
  );
});

await test("sanitizer preserves common words and never leaves broken here/there/visit fragments", async () => {
  const intactCases = [
    ["I'm here.", "I'm here."],
    ["I'm here to help.", "I'm here to help."],
    ["I'll be right here.", "I'll be right here."],
    ["I'll be right there.", "I'll be right there."],
    [
      "My portfolio is hosted right here.",
      "My portfolio is hosted right here.",
    ],
    ["I'd love to visit.", "I'd love to visit."],
    ["You should visit.", "You should visit."],
    ["Visit Werabe is one of my projects.", "Visit Werabe is one of my projects."],
    ["I want to.", "I want to."],
  ];
  for (const [input, expected] of intactCases) {
    const result = sanitizeAiReply(input, false);
    assert.equal(result, expected, `must preserve: ${input}`);
  }
  assert.notEqual(sanitizeAiReply("I'm here.", false), "I'm.", "never leaves 'I'm.'");
  assert.notEqual(
    sanitizeAiReply("I'll be right here.", false),
    "I'll be right.",
    "never leaves 'I'll be right.'",
  );
  assert.notEqual(
    sanitizeAiReply("My portfolio is hosted right here.", false),
    "My portfolio is hosted right.",
    "never truncates 'right here' to 'right'",
  );
});

await test("sanitizer cleans broken CTA fragments without brackets or dangling prepositions", async () => {
  const strippedCases = [
    "You can reach me via [/hire] or [my website](my website).",
    "You can reach me via [/hire] or [my website](https://abdrezak-shemsedin.vercel.app).",
    "You can reach me via [/hire] or ].",
    "Reach me at [) for more.",
    "You can reach me at [my website](my website).",
    "Contact me at [my website](https://abdrezak-shemsedin.vercel.app).",
    "Visit my website at https://abdrezak-shemsedin.vercel.app or open my Telegram Mini App at https://t.me/ashakimoBot/abdrezak for details.",
  ];

  for (const input of strippedCases) {
    const result = sanitizeAiReply(input, false);
    assert.ok(
      !result.includes("[") && !result.includes("]"),
      `no leftover brackets for: ${input} -> ${result}`,
    );
    assert.ok(
      !result.includes("(") && !result.includes(")"),
      `no leftover parentheses for: ${input} -> ${result}`,
    );
    assert.ok(
      !result.includes("my website") &&
        !/\bwebsite\b/i.test(result) &&
        !/\bmini\s*app\b/i.test(result),
      `no suppressed topic leftovers for: ${input} -> ${result}`,
    );
    assert.ok(
      !result.includes("abdrezak-shemsedin.vercel.app") &&
        !result.includes("t.me/ashakimoBot") &&
        !result.includes("@ashakimoBot"),
      `no suppressed URL/handle leftovers for: ${input} -> ${result}`,
    );
    assert.ok(
      !/\b(?:at|via|from)\s*(?:[,.;:!?]|$)/i.test(result),
      `no dangling prepositions for: ${input} -> ${result}`,
    );
    assert.notEqual(
      result,
      "via [/hire] or ].",
      "must not reproduce broken /hire fragment",
    );
    assert.ok(
      !result.includes("at [)"),
      "must not reproduce broken 'at [)' fragment",
    );
  }

  const slashHire = sanitizeAiReply(
    "You can reach me via [/hire] or [my website](my website).",
    false,
  );
  assert.ok(
    slashHire.includes("/hire"),
    "keeps the valid /hire command intact",
  );
});

await test("sanitizer converts third-person pronouns with correct verb agreement", async () => {
  const agreementCases = [
    ["He is a developer.", "I am a developer."],
    ["She is a designer.", "I am a designer."],
    ["He has built apps.", "I have built apps."],
    ["She has shipped tools.", "I have shipped tools."],
    ["He's skilled.", "I'm skilled."],
    ["She's focused.", "I'm focused."],
    ["His work impressed him.", "my work impressed me."],
    ["He is here, she is there, and he has visited.", "I am here, I am there, and I have visited."],
  ];

  for (const [input, expected] of agreementCases) {
    const result = sanitizeAiReply(input, false);
    assert.equal(result, expected, `verb agreement for: ${input}`);
    assert.ok(!result.includes("I is"), "never produces 'I is'");
    assert.ok(!result.includes("I has"), "never produces 'I has'");
    assert.ok(!result.includes("I's"), "never produces \"I's\"");
  }
});

await test("sanitizer replaces INSA Cyber Talent 5th Round with INSA Cyber Talent graduate", async () => {
  const variants = [
    "I'm an INSA Cyber Talent 5th Round graduate.",
    "I'm an INSA Cyber Talent 5th-Round graduate.",
    "I'm an INSA Cyber Talent 5th Round.",
    "I'm an INSA Cyber Talent 5th-Round.",
  ];
  for (const input of variants) {
    const result = sanitizeAiReply(input, false);
    assert.ok(
      result.includes("INSA Cyber Talent graduate"),
      `uses INSA Cyber Talent graduate for: ${input} -> ${result}`,
    );
    assert.ok(
      !/5th[-\s]+year/i.test(result),
      `never produces 5th-year student wording for: ${input}`,
    );
    assert.ok(
      !/INSA Cyber Talent 5th[-\s]/i.test(result),
      `removes the stale 5th-round qualifier for: ${input}`,
    );
  }
});

await test("sanitizer renders explicit website and Mini App links as clean HTML", async () => {
  const websiteHref =
    '<a href="https://abdrezak-shemsedin.vercel.app">my website</a>';
  const miniAppHref =
    '<a href="https://t.me/ashakimoBot/abdrezak">my Telegram Mini App</a>';

  const website = sanitizeAiReply(
    "You can reach me via [/hire] or [my website](my website).",
    true,
  );
  assert.ok(website.includes(websiteHref), "explicit website anchor rendered");
  assert.ok(
    !website.includes("[my website](my website)"),
    "never leaves Markdown [my website](my website)",
  );
  assert.ok(!website.includes("[/hire]"), "bracket-wrapped command normalized");
  assert.ok(!website.includes("[)"), "never leaves [)");

  const miniApp = sanitizeAiReply(
    "Open [my Telegram Mini App](my Telegram Mini App).",
    true,
  );
  assert.ok(miniApp.includes(miniAppHref), "explicit Mini App anchor rendered");
  assert.ok(
    !miniApp.includes("[my Telegram Mini App](my Telegram Mini App)"),
    "never leaves Markdown Mini App link",
  );
  assert.ok(!miniApp.includes("[)"), "never leaves [)");

  const rawMiniApp = formatAiForTelegram(
    "Open my Telegram Mini App at https://t.me/ashakimoBot/abdrezak.",
    3600,
    true,
  );
  assert.equal(rawMiniApp.parseMode, "HTML");
  assert.ok(
    rawMiniApp.text.includes(miniAppHref),
    "raw Mini App URL becomes a clean Telegram HTML link",
  );
  assert.ok(
    !rawMiniApp.text.includes("&lt;a"),
    "Mini App anchor is not HTML-escaped into literal text",
  );

  const rawBoth = formatAiForTelegram(
    "Visit my website at https://abdrezak-shemsedin.vercel.app or open my Telegram Mini App at https://t.me/ashakimoBot/abdrezak.",
    3600,
    true,
  );
  assert.ok(rawBoth.text.includes(websiteHref), "website anchor preserved");
  assert.ok(rawBoth.text.includes(miniAppHref), "Mini App anchor preserved");
  assert.ok(
    !rawBoth.text.includes("[)"),
    "both explicit anchors format without broken [) fragments",
  );
});

/* ------------- Milestone 3/4: clean HTML linkification tests --------------- */

function stripHtmlForAssert(html) {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
}

function countAnchors(html) {
  return (html.match(/<a\s+href=/gi) ?? []).length;
}

await test("linkifier turns old Name (@ashakimo) style into a linked name", async () => {
  const english = linkifyTelegramHtml(
    "I'm Abdrezak Shemsedin (@ashakimo).",
  );
  assert.ok(
    english.includes(
      '<a href="https://t.me/ashakimo">Abdrezak Shemsedin</a>',
    ),
    "short name links to Telegram profile",
  );
  assert.ok(
    !english.includes("(@ashakimo)"),
    "parenthetical handle removed",
  );

  const fullName = linkifyTelegramHtml(
    "Contact Abdrezak Shemsedin Hakimo (@ashakimo).",
  );
  assert.ok(
    fullName.includes(
      '<a href="https://t.me/ashakimo">Abdrezak Shemsedin Hakimo</a>',
    ),
    "full name links to Telegram profile",
  );
  assert.ok(
    !fullName.includes("(@ashakimo)"),
    "full-name parenthetical handle removed",
  );

  const chinese = linkifyTelegramHtml(
    "我是阿布德雷扎克·谢姆塞丁（@ashakimo）的官方 AI 分身。",
  );
  assert.ok(
    chinese.includes(
      '<a href="https://t.me/ashakimo">阿布德雷扎克·谢姆塞丁</a>',
    ),
    "localized name links to Telegram profile",
  );
  assert.ok(
    !chinese.includes("（@ashakimo）"),
    "fullwidth parenthetical handle removed",
  );
});

await test("auto-updating registry covers projects, verified socials/contact, and ignores generic stop-terms", async () => {
  const knowledge = getPortfolioKnowledge();
  const registry = buildPortfolioLinkRegistry();
  assert.equal(
    registry.versionHash,
    knowledge.versionHash,
    "registry cache keyed to knowledge versionHash",
  );

  const terms = new Set(registry.entries.map((entry) => entry.term.toLowerCase()));
  for (const term of [
    "nurotewedede",
    "enough",
    "butajira polytechnic net management",
    "visitwerabe",
    "sebegne ai",
    "@ashakimo",
    "github.com/real1editor",
    "linkedin.com/in/abdrezak-shemsedin",
    "real1editor@gmail.com",
    "+251947758994",
  ]) {
    assert.ok(terms.has(term), `registry includes ${term}`);
  }

  const linked = linkifyTelegramHtml(
    "NuroTewedede, Enough, Butajira Polytechnic Net Management, visitwerabe, Sebegne AI, @ashakimo, github.com/real1editor, real1editor@gmail.com, +251947758994",
  );
  for (const term of [
    "NuroTewedede",
    "Enough",
    "Butajira Polytechnic Net Management",
    "visitwerabe",
    "Sebegne AI",
    "@ashakimo",
    "github.com/real1editor",
    "real1editor@gmail.com",
    "+251947758994",
  ]) {
    assert.match(
      linked,
      new RegExp(`<a href="[^"]+">${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</a>`),
      `clean inline anchor for ${term}`,
    );
  }
  assert.ok(
    !/<a\b[^>]*>\s*(?:React|Python|AI|ECE)\s*<\/a>/.test(linked),
    "generic stop-terms are never linked",
  );
  const stopText = linkifyTelegramHtml("React, Python, AI, ECE");
  assert.equal(stopText, "React, Python, AI, ECE", "stop-terms stay untouched");
  assert.equal(
    isVerifiedPortfolioHref("https://t.me/ashakimo"),
    true,
    "verified destination recognized",
  );
  assert.equal(
    isVerifiedPortfolioHref("https://untrusted.example.org/phishing"),
    false,
    "unverified destination rejected",
  );
});

await test("auto-updating registry picks up a new project entry with a new versionHash", async () => {
  const originalHash = getPortfolioKnowledge().versionHash;
  const added = addPortfolioProject({
    slug: "quantum-relay-hub",
    title: "Quantum Relay Hub",
    aliases: [],
    category: "Portfolio ecosystem project",
    year: "2026",
    role: null,
    status: "Live",
    summary: "Runtime-seeded project for registry verification.",
    problem: null,
    solution: null,
    architecture: [],
    impact: [],
    stack: [],
    pillars: [],
    featured: false,
    links: [{ label: "Live", href: "https://quantum-relay.example.com" }],
  });
  assert.ok(added, "runtime project added");

  try {
    const nextRegistry = buildPortfolioLinkRegistry();
    assert.notEqual(
      nextRegistry.versionHash,
      originalHash,
      "versionHash changes when portfolio data changes",
    );
    assert.equal(
      nextRegistry.versionHash,
      getPortfolioKnowledge().versionHash,
      "registry follows knowledge hash without manual edits",
    );
    assert.ok(
      nextRegistry.entries.some(
        (entry) =>
          entry.term === "Quantum Relay Hub" &&
          entry.href === "https://quantum-relay.example.com",
      ),
      "new project title and destination auto-registered",
    );
    const linked = linkifyTelegramHtml("I built Quantum Relay Hub recently.");
    assert.ok(
      linked.includes(
        '<a href="https://quantum-relay.example.com">Quantum Relay Hub</a>',
      ),
      "new project title links automatically",
    );
  } finally {
    // Restore the in-memory portfolio snapshot and recompute its versionHash.
    const knowledge = getPortfolioKnowledge();
    const at = knowledge.projects.findIndex(
      (project) => project.slug === "quantum-relay-hub",
    );
    if (at >= 0) knowledge.projects.splice(at, 1);
    const { versionHash: _dropped, ...content } = knowledge;
    knowledge.versionHash = computePortfolioVersionHash(content);
    assert.equal(
      knowledge.versionHash,
      originalHash,
      "knowledge snapshot restored",
    );
  }
});

await test("HTML linkifier preserves casing, protects code/anchors/raw URLs, dedupes, and matches longest phrase first", async () => {
  // Original casing preserved.
  const cased = linkifyTelegramHtml("NuroTewedede");
  assert.equal(
    cased,
    '<a href="https://nurotewedede.vercel.app">NuroTewedede</a>',
    "preserves original casing NuroTewedede",
  );

  // Never nests anchors or linkifies inside <a>, <code>, <pre>, or raw URLs.
  const existingAnchor =
    '<a href="https://example.org/custom">NuroTewedede</a>';
  assert.equal(
    linkifyTelegramHtml(existingAnchor),
    existingAnchor,
    "no nested anchors inside existing <a>",
  );
  const code = linkifyTelegramHtml(
    "<code>NuroTewedede</code> and <pre>Sebegne AI</pre>",
  );
  assert.equal(
    code,
    "<code>NuroTewedede</code> and <pre>Sebegne AI</pre>",
    "does not linkify inside <code> or <pre>",
  );
  const rawUrl = "https://enough-delta-wine.vercel.app/";
  assert.ok(
    linkifyTelegramHtml(`Visit ${rawUrl} today`).includes(rawUrl),
    "raw URLs stay untouched",
  );
  assert.equal(
    countAnchors(linkifyTelegramHtml(`Visit ${rawUrl} today`)),
    0,
    "no anchor wrapping raw URLs",
  );

  // Dedupe repeated mentions of the same destination URL (link first occurrence).
  const repeated = linkifyTelegramHtml("NuroTewedede and NuroTewedede again");
  assert.equal(countAnchors(repeated), 1, "only first occurrence linked");
  assert.ok(
    repeated.includes('>NuroTewedede</a> and NuroTewedede again'),
    "second mention stays plain text",
  );

  // Longest phrase first: full canonical title linked, not a partial inner word.
  const longest = linkifyTelegramHtml(
    "Butajira Polytechnic Net Management was delivered.",
  );
  assert.equal(countAnchors(longest), 1, "single anchor for longest phrase");
  assert.ok(
    /<a href="[^"]+">Butajira Polytechnic Net Management<\/a>/.test(longest),
    "full title linked cleanly as one anchor",
  );
});

await test("interactive menu/callback views send parse_mode HTML with clean inline links", async () => {
  const userId = 11200;

  for (const [label, update] of [
    [
      "/contact command",
      messageUpdate({ userId, text: "/contact", languageCode: "en" }),
    ],
    [
      "nav:contact callback",
      callbackUpdate({ userId, data: "nav:contact", languageCode: "en" }),
    ],
  ]) {
    resetCalls();
    await postUpdate(update);
    const call = findCall("sendMessage") ?? findCall("editMessageText");
    assert.ok(call, `${label} sends/edits a message`);
    assert.equal(call.payload.parse_mode, "HTML", `${label} uses parse_mode HTML`);
    const text = call.payload.text;
    assert.ok(
      text.includes('<a href="https://t.me/ashakimo">@ashakimo</a>'),
      `${label} links Telegram handle`,
    );
    assert.ok(
      text.includes(
        '<a href="https://abdrezak-shemsedin.vercel.app">abdrezak-shemsedin.vercel.app</a>',
      ),
      `${label} links website without raw URL dump`,
    );
    assert.ok(
      text.includes('<a href="https://github.com/real1editor">real1editor</a>'),
      `${label} links GitHub handle`,
    );
    assert.ok(
      /<a href="https:\/\/www\.linkedin\.com\/in\/abdrezak-shemsedin">[^<]+<\/a>/.test(
        text,
      ),
      `${label} links LinkedIn`,
    );
    assert.ok(
      /<a href="https:\/\/www\.credly\.com\/users\/abdrezak-shemsedin">[^<]+<\/a>/.test(
        text,
      ),
      `${label} links Credly`,
    );
    assert.ok(
      !/\[[^\]]+\]\(https?:\/\//.test(text),
      `${label} contains no Markdown bracketed links`,
    );
    assert.ok(
      !/—\s*https?:\/\//.test(text),
      `${label} does not dump raw URLs beside labels`,
    );
  }

  // Project detail views link both the project title and verified link labels.
  for (const [label, update] of [
    [
      "/projects command",
      messageUpdate({ userId, text: "/projects", languageCode: "en" }),
    ],
    [
      "prj:page:0 callback",
      callbackUpdate({ userId, data: "prj:page:0", languageCode: "en" }),
    ],
  ]) {
    resetCalls();
    await postUpdate(update);
    const call = findCall("sendMessage") ?? findCall("editMessageText");
    assert.ok(call, `${label} sends/edits a message`);
    assert.equal(call.payload.parse_mode, "HTML", `${label} uses parse_mode HTML`);
    assert.ok(
      /<a href="[^"]+">Enough<\/a>/.test(call.payload.text),
      `${label} links project title inline`,
    );
    assert.ok(
      call.payload.text.includes(
        '<a href="https://enough-delta-wine.vercel.app/">Live website</a>',
      ),
      `${label} links verified project destination as a clean anchor`,
    );
  }

  // Credentials view uses parse_mode HTML and links verified credentials.
  resetCalls();
  await postUpdate(
    messageUpdate({ userId, text: "/credentials", languageCode: "en" }),
  );
  let credentialCall = findCall("sendMessage");
  assert.equal(credentialCall.payload.parse_mode, "HTML");
  assert.ok(
    credentialCall.payload.text.includes(
      '<a href="https://abdrezak-shemsedin.vercel.app/certs/insa-2026.pdf">INSA Cyber Talent Summer Camp 2026</a>',
    ),
    "credentials view links INSA credential title inline",
  );

  resetCalls();
  await postUpdate(
    callbackUpdate({ userId, data: "nav:credentials", languageCode: "en" }),
  );
  credentialCall = findCall("editMessageText");
  assert.equal(credentialCall.payload.parse_mode, "HTML");
  assert.ok(
    /<a href="[^"]+">INSA Cyber Talent Summer Camp 2026<\/a>/.test(
      credentialCall.payload.text,
    ),
    "credentials callback view links credential title inline",
  );

  // Pure view builders remain clean HTML without raw URLs or brackets.
  const contact = contactView("en");
  assert.ok(!/\[[^\]]+\]\(https?:\/\//.test(contact.text));
  assert.ok(countAnchors(contact.text) >= 5, "contact view has inline anchors");
  const projects = projectsView("en", 2);
  assert.ok(
    /<a href="[^"]+">Butajira Polytechnic Net Management<\/a>/.test(
      projects.text,
    ),
    "longest project title links cleanly in detail view",
  );
  assert.ok(
    credentialsView("en").text.includes("<a href="),
    "credentials view includes inline credential anchors",
  );
});

await test("Business Mode restraint: casual greetings do not inject self-promo links, but project/contact mentions link cleanly", async () => {
  for (const greeting of ["Hi", "Ok"]) {
    const businessWelcome = welcomeView("en", "Client", {
      businessMode: true,
      userMessage: greeting,
    });
    assert.equal(
      countAnchors(businessWelcome.text),
      0,
      `no self-promo links for casual business greeting "${greeting}"`,
    );
    assert.ok(
      !businessWelcome.text.includes("https://abdrezak-shemsedin.vercel.app") &&
        !businessWelcome.text.includes("https://t.me/ashakimoBot/abdrezak"),
      `no website/Mini App URLs for "${greeting}"`,
    );
    assert.equal(
      linkifyTelegramHtml(greeting, {
        businessMode: true,
        userMessage: greeting,
      }),
      greeting,
      `linkifier leaves "${greeting}" untouched in business mode`,
    );
  }

  const projectMention = linkifyTelegramHtml(
    "I built NuroTewedede and Sebegne AI.",
    { businessMode: true, userMessage: "Tell me about NuroTewedede" },
  );
  assert.ok(
    projectMention.includes(
      '<a href="https://nurotewedede.vercel.app">NuroTewedede</a>',
    ),
    "project mention links cleanly in business mode",
  );
  assert.ok(
    projectMention.includes(
      '<a href="https://abdrezak-shemsedin.vercel.app/#project-sebegne-ai">Sebegne AI</a>',
    ),
    "second project mention links to its website anchor in business mode",
  );
  assert.ok(
    !projectMention.includes("[") && !projectMention.includes("]("),
    "no brackets in business project link",
  );

  const contactMention = linkifyTelegramHtml(
    "Reach me at real1editor@gmail.com or +251947758994.",
    { businessMode: true, userMessage: "How can I contact you?" },
  );
  assert.ok(
    contactMention.includes(
      '<a href="mailto:real1editor@gmail.com">real1editor@gmail.com</a>',
    ),
    "email links cleanly inline in business mode",
  );
  assert.ok(
    contactMention.includes('<a href="tel:+251947758994">+251947758994</a>'),
    "phone links cleanly inline in business mode",
  );
  assert.ok(
    !contactMention.includes("(") && !contactMention.includes(")"),
    "no Label (url) noise in contact links",
  );
});

await test("HTML entities parse error falls back to stripped plain text once for sendMessage and editOrSendMessage", async () => {
  const originalFetch = globalThis.fetch;
  let htmlAttempts = 0;
  globalThis.fetch = async (_url, init = {}) => {
    const payload = init.body && typeof init.body === "string"
      ? JSON.parse(init.body)
      : {};
    const method = String(_url).split("/").pop();
    calls.push({ method, payload });
    if (payload.parse_mode === "HTML") {
      htmlAttempts += 1;
      return new Response(
        JSON.stringify({
          ok: false,
          error_code: 400,
          description:
            "Bad Request: can't parse entities: Can't find end of the entity starting at byte offset 12",
        }),
        { status: 400, headers: { "content-type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({
        ok: true,
        result: {
          message_id: 7001,
          date: Math.floor(Date.now() / 1000),
          chat: { id: 11250, type: "private" },
          text: payload.text,
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };

  const target = {
    chatId: 11250,
    userId: 11250,
    firstName: "Fallback",
  };
  const html =
    'Check <a href="https://t.me/ashakimo">@ashakimo</a> for details.';

  try {
    resetCalls();
    htmlAttempts = 0;
    await sendMessage(target, html, undefined, { parseMode: "HTML" });
    assert.equal(calls.length, 2, "sendMessage retries once");
    assert.equal(calls[0].payload.parse_mode, "HTML", "first attempt uses HTML");
    assert.equal(
      calls[1].payload.parse_mode,
      undefined,
      "retry omits parse_mode",
    );
    assert.equal(
      calls[1].payload.text,
      "Check @ashakimo for details.",
      "anchors stripped cleanly to labels",
    );
    assert.equal(htmlAttempts, 1, "HTML parse error only triggered once");

    resetCalls();
    htmlAttempts = 0;
    await editOrSendMessage(target, 555, html, undefined, {
      parseMode: "HTML",
    });
    assert.equal(calls.length, 2, "editOrSendMessage retries once");
    assert.equal(calls[0].method, "editMessageText");
    assert.equal(calls[0].payload.parse_mode, "HTML");
    assert.equal(calls[1].method, "editMessageText");
    assert.equal(calls[1].payload.parse_mode, undefined);
    assert.equal(calls[1].payload.text, "Check @ashakimo for details.");

    // Non-entity 400 errors are not swallowed.
    resetCalls();
    globalThis.fetch = async (_url, init = {}) => {
      const payload = JSON.parse(init.body);
      calls.push({ method: String(_url).split("/").pop(), payload });
      return new Response(
        JSON.stringify({
          ok: false,
          error_code: 400,
          description: "Bad Request: chat not found",
        }),
        { status: 400, headers: { "content-type": "application/json" } },
      );
    };
    await assert.rejects(
      sendMessage(target, html, undefined, { parseMode: "HTML" }),
      /chat not found/,
      "unrelated Telegram errors still propagate",
    );
    assert.equal(calls.length, 1, "no blind retry on unrelated errors");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

await test(">4000 char plain-text fallback strips HTML anchors to labels, never Label (url)", async () => {
  assert.equal(
    stripTelegramHtmlTags(
      'See <a href="https://t.me/ashakimo">@ashakimo</a> and <a href="mailto:real1editor@gmail.com">real1editor@gmail.com</a>.',
    ),
    "See @ashakimo and real1editor@gmail.com.",
    "stripTelegramHtmlTags removes anchors without appending URLs",
  );

  const longRaw =
    "Visit [my website](my website) or [my Telegram Mini App](my Telegram Mini App) for NuroTewedede details.\n" +
    "Long portfolio overview: ".repeat(300);
  const payload = formatAiForTelegram(longRaw, 8000, true);
  assert.equal(payload.parseMode, undefined, "long reply sent as plain text");
  assert.ok(payload.text.length <= 4000, "long reply within Telegram limit");
  assert.ok(
    !payload.text.includes("<a ") &&
      !payload.text.includes("</a>") &&
      !payload.text.includes("href="),
    "no HTML tags leak into the plain-text fallback",
  );
  assert.ok(
    payload.text.includes("my website") &&
      payload.text.includes("my Telegram Mini App"),
    "anchor labels preserved cleanly",
  );
  assert.ok(
    !/\([^)]*(?:vercel\.app|t\.me\/ashakimoBot)/.test(payload.text),
    "never emits Label (url)",
  );
  assert.ok(
    !payload.text.includes("["),
    "no bracketed Markdown links left behind",
  );
});

/* -------------------------------- Summary --------------------------------- */

console.log("");
if (failures.length > 0) {
  console.error(
    `${RED}${failures.length} test(s) failed, ${passed} passed.${RESET}`,
  );
  process.exitCode = 1;
} else {
  console.log(`${GREEN}All ${passed} tests passed.${RESET}`);
}
