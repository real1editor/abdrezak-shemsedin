/**
 * Telegram-facing AI Twin conversation runner.
 *
 * Handles progressive streaming UX: sends a typing chat action immediately,
 * posts a placeholder message, throttles `editMessageText` updates while tokens
 * stream in, then finalizes with formatted HTML + a contextual inline keyboard.
 * Rolling short-term memory is persisted in the per-user session store.
 */

import {
  buildAiTwinKeyboard,
  detectReplyLocale,
  formatAiForTelegram,
  resolveAiConfig,
  streamAiTwinReply,
  stripHireMentions,
  userExplicitlyRequestedLinks,
  userShowsHireIntent,
  type AiMediaAttachment,
} from "../ai-twin";
import { t, type LocaleCode } from "../i18n";
import { getPortfolioKnowledge } from "../portfolio-knowledge";
import {
  appendAiHistory,
  getAiHistory,
  type LeadServiceCategory,
} from "../session";
import {
  editMessageTextSafe,
  sendChatActionSafe,
  sendMessage,
  type HandlerTarget,
} from "../ui";
import { mainMenuKeyboard } from "../views";

/** Minimum gap between progressive Telegram edits to avoid 429s. */
export const STREAM_EDIT_INTERVAL_MS = 900;

export interface AiTwinTurnOptions {
  target: HandlerTarget;
  locale: LocaleCode;
  /** Text sent to the model (may include attachment instructions). */
  userMessage: string;
  /** Text stored in rolling chat memory for the user's turn. */
  historyText?: string;
  attachment?: AiMediaAttachment;
  forceHire?: boolean;
  leadCategory?: LeadServiceCategory;
  forceProjectSlug?: string;
  unconfiguredFallback?: "freeText" | "aiUnavailable";
  skipChatAction?: boolean;
}

async function editWithFallback(
  target: HandlerTarget,
  messageId: number,
  payload: { text: string; parseMode?: "HTML" },
  replyMarkup: ReturnType<typeof buildAiTwinKeyboard> | ReturnType<typeof mainMenuKeyboard> | undefined,
  copyText: string,
): Promise<void> {
  const formatOptions = payload.parseMode
    ? { parseMode: payload.parseMode, disableLinkPreview: true }
    : { disableLinkPreview: true };
  const edited = await editMessageTextSafe(
    target,
    messageId,
    payload.text,
    replyMarkup,
    formatOptions,
  );
  if (!edited) {
    await sendMessage(target, payload.text || copyText, replyMarkup, formatOptions);
  }
}

/** Detect questions about the INSA Cyber Talent credential/experience. */
export function isInsaTopicQuestion(message: string): boolean {
  return /\binsa\b|information\s+network\s+security|\bcyber\s+talent\b/i.test(
    message,
  );
}

/**
 * Deterministic, knowledge-grounded INSA answer used when the provider errors,
 * blocks, or returns an empty reply for an INSA question. This prevents the
 * generic "temporarily unavailable" fallback on a topic with verified facts.
 */
export function buildInsaTopicReply(): string {
  const { identity } = getPortfolioKnowledge();
  const insa = identity.insa;
  const record = insa.record;
  const exercises = record.exercises.map((exercise) => exercise.title);
  return [
    `I'm a graduate of the ${insa.program} in the ${insa.track} track (${record.date}).`,
    `It included hands-on labs and exercises: ${exercises.join(", ")}.`,
    `I also presented a seminar titled "${record.seminar.title}".`,
    `Academic background: ${identity.education.summary}`,
  ].join("\n\n");
}

type FallbackIntent =
  | "serversSleep"
  | "rest"
  | "consciousness"
  | "languageZh"
  | "negation"
  | "project"
  | "hire"
  | "general";

function detectFallbackIntent(message: string): FallbackIntent {
  const text = message.trim().toLowerCase();
  if (
    /\b(server|servers|host|hosting)\b/.test(text) &&
    /\b(sleep|sleeps|rest|rests|awake)\b/.test(text)
  ) {
    return "serversSleep";
  }
  if (
    /\b(rest|sleep|sleeping|goodnight|good\s+night)\b/.test(text) ||
    /መተኛት|እረፍት/.test(text) ||
    /نوم|يرتاح|تصبح على خير/.test(text) ||
    /睡觉|休息|晚安/.test(text)
  ) {
    return "rest";
  }
  if (
    /\b(conscious|consciousness|sentient|sentience|self[- ]?aware|soul|alive|believe)\b/.test(
      text,
    ) ||
    /意识|有感觉|灵魂|相信.*(ai|人工智能)/.test(text) ||
    /وعي|واعي|روح|تعتقد|تؤمن/.test(text) ||
    /ህሊና|ንቃተ|ነፍስ|አምናለህ/.test(text)
  ) {
    return "consciousness";
  }
  if (
    /^(chinese|mandarin|zh|中文|中国话|汉语)[!?.\s]*$/i.test(text) ||
    /中国话|汉语/.test(text)
  ) {
    return "languageZh";
  }
  if (
    /^(no|nope|nah|no thanks|not really)[!?.\s]*$/i.test(text) ||
    /^(لا|ليس|كلا)[!?.\s]*$/i.test(text) ||
    /^(不|没有|不用)[!?.\s]*$/i.test(text) ||
    /^(አይ|አይደለም|አል)[!?.\s]*$/i.test(text)
  ) {
    return "negation";
  }
  const knowledge = getPortfolioKnowledge();
  for (const project of knowledge.projects) {
    const candidates = [project.title, project.slug, ...project.aliases]
      .map((value) => value.trim().toLowerCase())
      .filter((value) => value.length >= 3);
    if (candidates.some((candidate) => text.includes(candidate))) {
      return "project";
    }
  }
  if (userShowsHireIntent(message)) {
    return "hire";
  }
  return "general";
}

function findFallbackProjectTitle(message: string): string | undefined {
  const text = message.trim().toLowerCase();
  const knowledge = getPortfolioKnowledge();
  let best: { title: string; weight: number } | undefined;
  for (const project of knowledge.projects) {
    for (const candidate of [project.title, project.slug, ...project.aliases]) {
      const normalized = candidate.trim().toLowerCase();
      if (normalized.length < 3 || !text.includes(normalized)) continue;
      if (!best || normalized.length > best.weight) {
        best = { title: project.title, weight: normalized.length };
      }
    }
  }
  return best?.title;
}

/**
 * Natural, locale-aware conversational reply used when every configured AI
 * provider fails or returns an empty/filtered response. Avoids a dead-end
 * "temporarily unavailable" notice and responds to the visitor's actual turn.
 */
export function buildConversationalFallbackReply(
  message: string,
  locale: LocaleCode,
  options: { businessMode?: boolean } = {},
): string {
  const intent = detectFallbackIntent(message);
  const projectTitle = intent === "project" ? findFallbackProjectTitle(message) : undefined;
  const businessMode = Boolean(options.businessMode);
  const identityEn = businessMode
    ? "I'm Abdrezak Shemsedin — Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University — a builder working across full-stack web, AI systems, and digital services."
    : "I'm the official AI twin of Abdrezak Shemsedin — Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University — a builder working across full-stack web, AI systems, and digital services.";
  const identityAm = businessMode
    ? "እኔ አብድረዛቅ ሸምሰዲን ነኝ — የኤሌክትሪክና ኮምፒውተር ኢንጂነሪንግ (የኮምፒውተር ዥረት) — በፌብሩዋሪ 2027 በወላይታ ሶዶ ዩኒቨርሲቲ ተመርቄያለሁ — በፉል-ስታክ ዌብ፣ በAI ሲስተሞችና በዲጂታል አገልግሎቶች የምሰራ።"
    : "እኔ የአብድረዛቅ ሸምሰዲን ይፋዊ የAI መንትያ ነኝ — የኤሌክትሪክና ኮምፒውተር ኢንጂነሪንግ (የኮምፒውተር ዥረት) — በፌብሩዋሪ 2027 በወላይታ ሶዶ ዩኒቨርሲቲ ተመርቄያለሁ — በፉል-ስታክ ዌብ፣ በAI ሲስተሞችና በዲጂታል አገልግሎቶች የምሰራ።";
  const identityAr = businessMode
    ? "أنا عبد الرزاق شمس الدين — هندسة كهربائية وحاسوب (مسار الحاسوب) — تخرج في فبراير 2027، جامعة ولايتا سودو — وأعمل في تطوير الويب الكامل وأنظمة الذكاء الاصطناعي والخدمات الرقمية."
    : "أنا التوأم الذكي الرسمي لعبد الرزاق شمس الدين — هندسة كهربائية وحاسوب (مسار الحاسوب) — تخرج في فبراير 2027، جامعة ولايتا سودو — وأعمل في تطوير الويب الكامل وأنظمة الذكاء الاصطناعي والخدمات الرقمية.";
  const identityZh = businessMode
    ? "我是阿布德雷扎克·谢姆塞丁——电气与计算机工程（计算机方向）——2027 年 2 月毕业于沃拉伊塔索多大学——专注于全栈开发、AI 系统和数字服务。"
    : "我是阿布德雷扎克·谢姆塞丁的官方 AI 分身——电气与计算机工程（计算机方向）——2027 年 2 月毕业于沃拉伊塔索多大学——专注于全栈开发、AI 系统和数字服务。";

  switch (locale) {
    case "am":
      switch (intent) {
        case "serversSleep":
          return "እውነት ነው — ሰርቨሮች አይተኙም። እዚህ ነኝ እና ልረዳዎ ዝግጁ ነኝ። ስለ ፕሮጀክቶቼ፣ ክህሎቶቼ ወይም ዲጂታል አገልግሎቶቼ ጠይቀኝ።";
        case "rest":
          return "በሰላም ያርፉ — ስትመለሱ እዚህ ነኝ። ስለ ፕሮጀክቶቼ፣ ክህሎቶቼ ወይም ዲጂታል አገልግሎቶቼ ማውራት እንችላለን።";
        case "consciousness":
          return "ይህ አስተዋይ ጥያቄ ነው። ራስን የማውቅ ነኝ ብዬ አልገልጽም — በአብድረዛቅ እውነተኛ ሥራ በAI ሲስተሞች፣ ፉል-ስታክ ልማትና ዲጂታል አገልግሎቶች ላይ የተመሠረትኩ ነኝ። ስለ ሀሳቡ ማውራት ወይም እንደ Sebegne AI ያሉ ተግባራዊ የAI ፕሮጀክቶችን ማየት እንችላለን።";
        case "languageZh":
          return "እሺ — በቻይንኛ እንቀጥል። 你可以直接用中文提问，也可以发送 /language 切换语言。";
        case "negation":
          return "ገባኝ። በምትኩ ፕሮጀክቶቼን፣ ክህሎቶቼን ወይም ዲጂታል አገልግሎቶቼን ላሳይህ?";
        case "project":
          return `ስለ ${projectTitle ?? "ይህ ፕሮጀክት"} ማውራት እችላለሁ — ከእውነተኛ የሥራ ልምዴ የተወሰደ ነው። ስለ ቴክኖሎጂው ዝርዝር ይፈልጋሉ ወይስ ተመሳሳይ ነገር ለእርስዎ ሥራ እንዴት ሊያገለግል እንደሚችል እንነጋገር?`;
        case "hire":
          return "በደስታ እረዳሃለሁ። ስለሚፈልጉት ትንሽ ይንገሩኝ፤ ወይም /hire ይላኩ።";
        default:
          return `እዚህ ነኝ። ${identityAm} ስለ ፕሮጀክቶቼ ወይም ክህሎቶቼ ጠይቀኝ።`;
      }
    case "ar":
      switch (intent) {
        case "serversSleep":
          return "صحيح — الخوادم لا تنام. ما زلت هنا وجاهز للمساعدة. اسألني عن مشاريعي أو مهاراتي أو خدماتي الرقمية.";
        case "rest":
          return "نم جيدًا — سأكون هنا عندما تعود. عندما ترجع يمكننا الحديث عن مشاريعي أو مهاراتي أو خدماتي الرقمية.";
        case "consciousness":
          return "سؤال عميق. لا أدّعي أنني واعٍ — أنا توأم رقمي مبني حول عمل عبد الرزاق الحقيقي في أنظمة الذكاء الاصطناعي وتطوير الويب والخدمات الرقمية. يسعدني أن نناقش الفكرة أو أريك مشاريع ذكاء اصطناعي عملية مثل Sebegne AI.";
        case "languageZh":
          return "بالتأكيد — لنتابع بالصينية. 你可以直接用中文提问，也可以发送 /language 切换语言。";
        case "negation":
          return "فهمت — لا مشكلة. هل أريك مشاريعي أو مهاراتي أو خدماتي الرقمية بدلاً من ذلك؟";
        case "project":
          return `يسعدني أن أخبرك عن ${projectTitle ?? "هذا المشروع"} — إنه من أعمالي الحقيقية. هل تريد تفاصيل التقنية، أم أن نناقش كيف يمكن تطبيق شيء مشابه على احتياجك؟`;
        case "hire":
          return "يسعدني مساعدتك في ذلك. أخبرني قليلًا عما تحتاجه، أو أرسل /hire لبدء طلب خدمة.";
        default:
          return `أنا هنا معك. ${identityAr} اسألني عن مشاريعي أو مهاراتي.`;
      }
    case "zh":
      switch (intent) {
        case "serversSleep":
          return "没错——服务器从不睡觉。我还在，随时可以帮忙。想了解我的项目、技能或数字服务，直接问我。";
        case "rest":
          return "好好休息！等你回来我依然在，可以带你了解我的项目、技能或数字服务。";
        case "consciousness":
          return "这是个很有意思的问题。我不宣称自己有意识——我是围绕阿布德雷扎克的真实工作构建的数字分身，专注于 AI 系统、全栈开发和数字服务。我们可以继续聊这个话题，也可以看看 Sebegne AI 这样的实际项目。";
        case "languageZh":
          return "当然可以——我们可以用中文交流。直接问我关于项目、技能或数字服务的问题，或者发送 /language 切换语言。";
        case "negation":
          return "好的，明白了。要不要我带你看看我的项目、技能或数字服务？";
        case "project":
          return `我可以给你介绍 ${projectTitle ?? "这个项目"}——这是我做过的真实项目之一。想了解它的技术栈，还是聊聊类似方案怎么用到你的需求上？`;
        case "hire":
          return "很乐意帮忙。简单说说你的需求，或者发送 /hire 发起服务请求。";
        default:
          return `我在呢。${identityZh}想了解我的项目或技能随时问我。`;
      }
    default:
      switch (intent) {
        case "serversSleep":
          return "True — servers don't sleep. I'm still here and ready to help. Ask me about my projects, skills, or digital services.";
        case "rest":
          return "Rest well — I'll be right here when you're ready. When you're back, I can walk you through my projects, skills, or digital services.";
        case "consciousness":
          return businessMode
            ? "That's a thoughtful question. I don't claim to be conscious — I focus on building practical AI systems, full-stack apps, and digital services. I'm happy to explore the idea with you or show you real AI work like Sebegne AI."
            : "That's a thoughtful question. I don't claim to be conscious — I'm a grounded digital twin built around Abdrezak's real work in AI systems, full-stack development, and digital services. I'm happy to explore the idea with you or show you practical AI projects like Sebegne AI.";
        case "languageZh":
          return "Sure — let's continue in Chinese. 你可以直接用中文问我关于项目、技能或数字服务的问题，也可以发送 /language 切换语言。";
        case "negation":
          return "Got it — fair enough. Want me to show you my projects, skills, or digital services instead?";
        case "project":
          return `I'd be glad to tell you about ${projectTitle ?? "that project"} — it's one of my real projects. Would you like the technical details, or should we talk about how something similar could fit your needs?`;
        case "hire":
          return "I'd be glad to help with that. Tell me a bit about what you need, or send /hire to start a service request.";
        default:
          return `I'm here with you. ${identityEn} Ask me about my projects or skills.`;
      }
  }
}

export async function handleAiTwinTurn(
  options: AiTwinTurnOptions,
): Promise<void> {
  const { target, locale } = options;
  const copy = t(locale);
  const explicitlyRequested = userExplicitlyRequestedLinks(options.userMessage);
  const linkOptions = {
    businessMode: Boolean(target.businessConnectionId),
    userMessage: options.userMessage,
  };
  const insaQuestion = isInsaTopicQuestion(options.userMessage);
  const allowHireMention =
    Boolean(options.forceHire) ||
    userShowsHireIntent(
      `${options.userMessage}\n${options.historyText ?? ""}`,
    );

  if (!resolveAiConfig()) {
    if (insaQuestion) {
      const insaReply = buildInsaTopicReply();
      await sendMessage(target, insaReply, mainMenuKeyboard(locale));
      return;
    }
    const fallback =
      options.unconfiguredFallback === "aiUnavailable"
        ? copy.ai.unavailable
        : copy.freeText;
    await sendMessage(target, fallback, mainMenuKeyboard(locale));
    return;
  }

  if (!options.skipChatAction) {
    await sendChatActionSafe(target, "typing");
  }

  const history = getAiHistory(target.userId);
  const effectiveLocale = detectReplyLocale(
    locale,
    `${options.userMessage}\n${options.attachment?.text ?? ""}`,
  );
  const effectiveCopy = t(effectiveLocale);

  const placeholder = await sendMessage(target, effectiveCopy.ai.thinking);
  const messageId = placeholder.message_id;

  let cumulative = "";
  let lastEditAt = 0;
  let lastEditedText = "";

  const pushProgress = async (text: string, force = false): Promise<void> => {
    const displayText = allowHireMention ? text : stripHireMentions(text);
    const payload = formatAiForTelegram(
      displayText,
      3400,
      explicitlyRequested,
      linkOptions,
    );
    if (!payload.text || payload.text === lastEditedText) return;
    const now = Date.now();
    if (!force && now - lastEditAt < STREAM_EDIT_INTERVAL_MS) return;
    lastEditAt = now;
    lastEditedText = payload.text;
    await editMessageTextSafe(
      target,
      messageId,
      payload.text,
      undefined,
      payload.parseMode
        ? { parseMode: payload.parseMode, disableLinkPreview: true }
        : { disableLinkPreview: true },
    );
  };

  try {
    const reply = await streamAiTwinReply(
      {
        locale: effectiveLocale,
        message: options.userMessage,
        history,
        attachment: options.attachment,
        userName: target.firstName,
        businessMode: Boolean(target.businessConnectionId),
      },
      {
        onDelta: async (text) => {
          cumulative = text;
          await pushProgress(text);
        },
      },
    );

    let finalText = (reply || cumulative).trim();
    if (!finalText) {
      throw new Error("AI provider returned an empty reply.");
    }
    if (!allowHireMention) {
      finalText = stripHireMentions(finalText);
    }

    let finalPayload = formatAiForTelegram(
      finalText,
      3700,
      explicitlyRequested,
      linkOptions,
    );
    if (!finalPayload.text && insaQuestion) {
      finalText = buildInsaTopicReply();
      finalPayload = formatAiForTelegram(finalText, 3700, false, linkOptions);
    }
    if (!finalPayload.text) {
      throw new Error("AI provider returned an empty reply.");
    }

    const keyboard = buildAiTwinKeyboard(effectiveLocale, {
      query: `${options.userMessage}\n${options.historyText ?? ""}`,
      reply: finalText,
      forceHire: options.forceHire,
      leadCategory: options.leadCategory,
      forceProjectSlug: options.forceProjectSlug,
    });
    lastEditedText = finalPayload.text;
    await editWithFallback(
      target,
      messageId,
      finalPayload,
      keyboard,
      effectiveCopy.ai.unavailable,
    );

    appendAiHistory(target.userId, [
      {
        role: "user",
        content: (options.historyText ?? options.userMessage).slice(0, 4000),
      },
      { role: "assistant", content: finalText.slice(0, 4000) },
    ]);
  } catch (error) {
    console.error(
      "[telegram] AI twin reply failed:",
      error instanceof Error ? error.message : error,
    );
    if (insaQuestion) {
      const insaReply = buildInsaTopicReply();
      const insaPayload = formatAiForTelegram(
        insaReply,
        3700,
        false,
        linkOptions,
      );
      await editWithFallback(
        target,
        messageId,
        insaPayload,
        mainMenuKeyboard(effectiveLocale),
        effectiveCopy.ai.unavailable,
      );
      appendAiHistory(target.userId, [
        {
          role: "user",
          content: (options.historyText ?? options.userMessage).slice(0, 4000),
        },
        { role: "assistant", content: insaReply.slice(0, 4000) },
      ]);
      return;
    }
    const fallbackText = buildConversationalFallbackReply(
      options.userMessage,
      effectiveLocale,
      { businessMode: Boolean(target.businessConnectionId) },
    );
    const fallbackPayload = formatAiForTelegram(
      fallbackText,
      3700,
      explicitlyRequested,
      linkOptions,
    );
    await editWithFallback(
      target,
      messageId,
      fallbackPayload.text
        ? fallbackPayload
        : { text: fallbackText, parseMode: "HTML" },
      mainMenuKeyboard(effectiveLocale),
      effectiveCopy.freeText,
    );
    appendAiHistory(target.userId, [
      {
        role: "user",
        content: (options.historyText ?? options.userMessage).slice(0, 4000),
      },
      { role: "assistant", content: fallbackText.slice(0, 4000) },
    ]);
  }
}
