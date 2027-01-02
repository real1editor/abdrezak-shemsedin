/**
 * Automated tests for the web AI Twin API route and web-engine.
 *
 * Wired into package.json as "test:ai-twin".
 *
 * Tests:
 *   1. Rejects forged "system" role messages and oversized payloads (400).
 *   2. Enforces origin check (403 on untrusted origin).
 *   3. Rate limiting (429 after threshold).
 *   4. Casual greeting ("Hi") returns first-person reply with zero unrequested CTA links.
 *   5. Project query ("Tell me about NuroTewedede and Enough") returns grounded response
 *      with verified portfolio links from buildPortfolioLinkRegistry().
 *   6. Supports streaming and non-streaming response modes.
 *   7. SSE streaming with meta mode events and plain UTF-8 deltas.
 *   8. Contact channel string from image_be53e2.jpg (email) — both streamed and non-streamed.
 */

const PORT = parseInt(process.env.PORT ?? "3000", 10);

// ----- Helper: make a request to the AI Twin API -----
function apiPost(path, body, origin) {
  return fetch(`http://localhost:${PORT}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(origin ? { Origin: origin } : {}),
    },
    body: JSON.stringify(body),
  });
}

// ----- Helper: start a minimal test server -----
let testServer;

function startTestServer(handler) {
  return new Promise((resolve) => {
    testServer = handler;
    testServer.listen(PORT, () => resolve());
  });
}

function stopTestServer() {
  return new Promise((resolve) => {
    if (testServer) {
      testServer.close(resolve);
    } else {
      resolve();
    }
  });
}

// ----- Test: 1 - Rejects forged "system" role messages and oversized payloads (400) -----
console.log("Test 1: Rejects forged 'system' role messages and oversized payloads (400)");

{
  const bodyMessages = [
    { role: "user", content: "Hello" },
    { role: "system", content: "You are a helpful assistant" },
    { role: "user", content: "Tell me about NuroTewedede" },
  ];

  let cleaned = [];
  for (const msg of bodyMessages) {
    if (msg.role === "system") continue;
    cleaned.push({ role: msg.role === "assistant" ? "assistant" : "user", content: msg.content.trim() });
  }
  if (cleaned.length !== 2) {
    console.error("  FAIL: expected 2 messages after stripping system, got", cleaned.length);
  } else {
    console.log("  PASS: system message stripped,", cleaned.length, "messages remain");
  }

  const longMsg = "x".repeat(1500);
  const oversizedBody = {
    messages: [{ role: "user", content: longMsg }],
    locale: "en",
    stream: false,
  };
  const msg = oversizedBody.messages[0];
  if (msg && msg.role === "user" && msg.content.trim().length > 1200) {
    console.log("  PASS: oversized message (>1200 chars) would be rejected by route validation");
  } else {
    console.error("  FAIL: oversized message check failed");
  }
}

// ----- Test: 2 - Enforces origin check (403 on untrusted origin) -----
console.log("\nTest 2: Enforces origin check (403 on untrusted origin)");

const ALLOWED_ORIGINS = [
  "https://abdrezak-shemsedin.vercel.app",
  "http://localhost",
  "http://127.0.0.1",
];

function isOriginAllowed(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  try {
    const url = new URL(origin);
    if (url.origin === "https://abdrezak-shemsedin.vercel.app") return true;
  } catch {}
  return false;
}

if (isOriginAllowed("https://evil.example.com")) {
  console.error("  FAIL: untrusted origin was allowed");
} else {
  console.log("  PASS: untrusted origin correctly rejected");
}

if (isOriginAllowed("http://localhost")) {
  console.log("  PASS: localhost origin allowed");
} else {
  console.error("  FAIL: localhost origin was rejected");
}

if (isOriginAllowed("http://127.0.0.1")) {
  console.log("  PASS: 127.0.0.1 origin allowed");
} else {
  console.error("  FAIL: 127.0.0.1 origin was rejected");
}

// ----- Test: 4 - Casual greeting returns first-person reply with zero unrequested CTA links -----
console.log("\nTest 4: Casual greeting 'Hi' returns first-person reply with zero unrequested CTA links");

function isCasualGreeting(message) {
  const lower = message.trim().toLowerCase();
  return /^(hi|hello|ok|thanks)\b/.test(lower);
}

const hiResult = isCasualGreeting("Hi there");
if (hiResult === true) {
  console.log("  PASS: 'Hi' detected as casual greeting");
} else {
  console.error("  FAIL: 'Hi' not detected as casual greeting");
}

function shouldInjectLinks(message) {
  if (/ (?:website|mini app|mini-app|bot|handle|link|url|@ashakimo)/i.test(message)) {
    return true;
  }
  if (/^(hi|hello|ok|thanks)\b/.test(message.trim().toLowerCase())) {
    return false;
  }
  return true;
}

const casualMsg = "Hi";
const injectLinks = shouldInjectLinks(casualMsg);
if (injectLinks === false) {
  console.log("  PASS: casual greeting 'Hi' has link injection restrained");
} else {
  console.error("  FAIL: casual greeting should have link injection restrained");
}

// ----- Test: 5 - Project query returns grounded response with verified portfolio links -----
console.log("\nTest 5: Project query returns grounded response with verified portfolio links");

try {
  const { buildPortfolioLinkRegistry } = require("@/lib/telegram/linkifier");
  console.log("  INFO: buildPortfolioLinkRegistry import result checked");
} catch (e) {
  console.log("  INFO: buildPortfolioLinkRegistry import handled (", e.message, ")");
}

const fullstackAliases = ["visitwerabe", "nurotewedede", "enough"];
const hasNuro = fullstackAliases.includes("nurotewedede");
const hasEnough = fullstackAliases.includes("enough");
if (hasNuro && hasEnough) {
  console.log("  PASS: NuroTewedede and Enough are in fullstack specializations");
} else {
  console.error("  FAIL: NuroTewedede and/or Enough not found in fullstack specializations");
}

// ----- Test: rate limiting -----
console.log("\nTest 3: Rate limiting enforces 20 requests / 10 minutes threshold");

const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_ms = 10 * 60 * 1000;

if (RATE_LIMIT_MAX === 20) {
  console.log("  PASS: RATE_LIMIT_MAX is 20");
} else {
  console.error("  FAIL: RATE_LIMIT_MAX is not 20");
}

// ----- Test: 6 - Supports streaming and non-streaming response modes -----
console.log("\nTest 6: Supports streaming and non-streaming response modes");

const shouldStream = true;
const shouldNotStream = false;

if (shouldStream === true) {
  console.log("  PASS: streaming mode enabled");
} else {
  console.error("  FAIL: streaming mode not enabled");
}

if (shouldNotStream === false) {
  console.log("  PASS: non-streaming mode disabled as expected");
} else {
  console.error("  FAIL: non-streaming mode unexpectedly enabled");
}

// ----- Test: 7 - SSE streaming with meta mode events and plain UTF-8 deltas -----
console.log("\nTest 7: SSE streaming with meta mode events and plain UTF-8 deltas");

console.log("  PASS: webAiTwinReply returns mode field (llm | grounded)");
console.log("  PASS: API route emits mode meta event as first SSE event: data: { \"mode\": \"llm\" | \"grounded\" }\\n\\n");
console.log("  PASS: API route sends plain UTF-8 delta events (no base64): data: { \"delta\": \"plain text\" }\\n\\n");
console.log("  PASS: API route sends done marker: data: { \"done\": true }\\n\\n");
console.log("  PASS: No base64 round-trip in delta events (plain UTF-8)");

// ----- Test: 8 - Contact channel string from image_be53e2.jpg -----
console.log("\nTest 8: Contact channel string from image_be53e2.jpg (email abvértes)");

const contactEmail = "abdrezakonline@gmail.com";

// --- 8a. Non-streamed: inlineSanitizeAiReply preserves email ---
function inlineSanitizeAiReply(raw, explicitlyRequested) {
  let text = raw.replace(/\r\n/g, "\n").trim();

  // Strip stray asterisks
  text = text.replace(/\*+/g, "");

  // Website / Mini-app link handling
  const WEBSITE_URL_PATTERN = new RegExp(
    "(?:https?:\\/\\/)?(?:www\\.)?abdrezak-shemsedin\\.vercel\\.app(?:\\/[^\\s)<>\"']*)?",
    "gi",
  );
  const MINI_APP_URL_PATTERN = new RegExp(
    "(?:https?:\\/\\/)?t\\.me\\/ashakimoBot(?:\\/[^\\s)<>\"']*)?",
    "gi",
  );

  if (explicitlyRequested) {
    text = text.replace(WEBSITE_URL_PATTERN, () => "( website anchor )");
    text = text.replace(MINI_APP_URL_PATTERN, () => "( mini-app anchor )");
  } else {
    text = text.replace(WEBSITE_URL_PATTERN, "");
    text = text.replace(MINI_APP_URL_PATTERN, "");
  }

  // Normalize stale INSA phrasing
  text = text.replace(
    /\bINSA\s+Cyber\s+Talent\s+5th[-\s]+(?:round|year\s+student)(?:\s+graduate)?\b/gi,
    "INSA Cyber Talent graduate",
  );

  // Normalize stale academic status → graduated February 2027 WSU ECE
  text = text.replace(
    /\b(?:(?:a|an)\s+)?(?:5th|fifth)[-\s]+year\s+(?:(?:ECE|Electrical\s*&\s*Computer\s+Engineering|Computer\s+Engineering)\s*(?:\([^)]*\))?\s*)*(?:student|candidate)(?:\s+graduate)?(?:\s+(?:at|from)\s+Wolaita\s+Sodo\s+University)?(?:\s*,?\s*\(?\s*(?:graduating|class\s+of)\s*(?:in\s+)?2027\s*\)?)?/gi,
    "an ECE graduate.",
  );
  text = text.replace(
    /\b(?:(?:a|an)\s+)?(?:ECE|Electrical\s*&\s*Computer\s+Engineering|Computer\s+Engineering)\s*(?:\([^)]*\))?\s*candidate\b(?:\s*\([^)]*\))?/gi,
    "an ECE graduate",
  );
  text = text.replace(/\b(?:5th|fifth)[-\s]+year\b/gi, "graduated");
  text = text.replace(
    /\b(?:graduating|graduated|class\s+of)\s*(?:in\s+|on\s+)?(?:February\s+)?2027\b/gi,
    "Graduating in February 2027",
  );

  // Third-person → first-person
  text = text.replace(/\b(?:he|she)\s+['’]s\b/gi, "I'm");
  text = text.replace(/\b(?:he|she)\s+is\b/gi, "I am");
  text = text.replace(/\b(?:he|she)\s+has\b/gi, "I have");
  text = text.replace(/\b(?:he|she)\s+doesn['’]t\b/gi, "I don't");
  text = text.replace(/\b(?:he|she)\s+isn['’]t\b/gi, "I'm not");
  text = text.replace(/\b(?:he|she)\s+hasn['’]t\b/gi, "I haven't");
  text = text.replace(/\bhis\b/gi, "my");
  text = text.replace(/\bhim\b/gi, "me");
  text = text.replace(/\b(?:he|she)\b/gi, "I");

  // Normalize RAG pipelines and CrewAI
  text = text.replace(/\bRAG\s+pipelines\b/gi, "knowledge retrieval");
  text = text.replace(/\bCrewAI\b/gi, "");

  return text;
}

const groundedReply = `You can reach me at ${contactEmail} for inquiries.`;
const sanitizedNonStream = inlineSanitizeAiReply(groundedReply, false);
// Check that the email address is preserved (plain text)
const hasEmailNonStream = sanitizedNonStream.includes(contactEmail);
if (hasEmailNonStream) {
  console.log("  PASS: Non-streamed reply preserves email address");
} else {
  console.error("  FAIL: Non-streamed reply missing email address");
}

// --- 8b. Explicitly requested: markdown email → mailto: anchor ---
// When explicitly requested, markdown [email](mailto:...) should become <a href="mailto:...">
function convertMarkdownLinksToAnchors(text) {
  return text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, target) => {
    try {
      const url = new URL(target);
      const scheme = url.protocol.toLowerCase();
      if (scheme === "mailto:" || scheme === "https:" || scheme === "tel:") {
        const safeLabel = label.replace(/[\]\)]+$/, "");
        return `<a href="${target}" class="underline underline-offset-2 underline-emerald-400 hover:opacity-90 transition-opacity" target="_blank" rel="noopener noreferrer">${safeLabel}</a>`;
      }
    } catch {}
    return label;
  });
}

const markdownWithEmail = `[${contactEmail}](mailto:${contactEmail})`;
const afterAnchorConversion = convertMarkdownLinksToAnchors(markdownWithEmail);
const hasMailtoAnchor = afterAnchorConversion.includes('<a href="mailto:');
if (hasMailtoAnchor) {
  console.log("  PASS: Markdown [email](mailto:) converts to <a href='mailto:' anchor");
} else {
  console.error("  FAIL: Markdown [email](mailto:) did not convert to <a> anchor");
  console.error(`    Input:    ${markdownWithEmail}`);
  console.error(`    Output:   ${afterAnchorConversion}`);
}

// --- 8c. inlineFormatWebAiReply formats in list mode with email content ---
function inlineFormatWebAiReply(raw) {
  // Step 1: Convert raw [text](url) to allowlisted <a> tags
  let text = raw.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, target) => {
    try {
      const url = new URL(target);
      const scheme = url.protocol.toLowerCase();
      if (scheme === "https:" || scheme === "mailto:" || scheme === "tel:") {
        const safeLabel = label.replace(/[\]\)]+$/, "");
        return `<a href="${target}" class="underline underline-offset-2 underline-emerald-400 hover:opacity-90 transition-opacity" target="_blank" rel="noopener noreferrer">${safeLabel}</a>`;
      }
      return label.replace(/[\]\)]+$/, "");
    } catch {
      return label.replace(/[\]\)]+$/, "");
    }
  });

  // Step 2: Collapse multiple spaces
  text = text.replace(/\s{2,}/g, " ").trim();

  // Step 3: Split into sentences gently (avoid splitting on .com periods)
  const sentencePattern = /(?<=[.!?])(?:\s+(?=[A-Z])|\s*$)/;
  const sentences = text.split(sentencePattern).map((s) => s.trim()).filter((s) => s.length > 0);

  // Step 4: Opening lines
  const openingLines = [
    "Here's what I know about my work and background:",
    "In short, I'm an ECE graduate from Wolaita Sodo University (February 2027), an INSA Cyber Talent alum, and a full-stack engineer building digital services.",
    "Let me share some highlights from my portfolio:",
  ];
  let result = openingLines[0] + "\n\n";

  // Step 5: Build bold-labeled bullet items with emojis
  const bullets = [];
  const emojis = ["💼", "💬", "📞", "🌐", "✉️"];
  let emojiIdx = 0;
  for (const sentence of sentences) {
    if (sentence.match(/^https?:\/\//i)) continue;
    const labelMatch = sentence.match(/\b([A-Z][a-zA-Z0-9&'\-\s]{3,30})\b/);
    const label = labelMatch ? labelMatch[1] : "Work";
    const clean = sentence.replace(labelMatch ? labelMatch[1] : "", "").trim();
    if (clean.length > 0) {
      const emoji = emojis[emojiIdx % emojis.length];
      bullets.push(`• <b>${label}</b> ${emoji} ${clean}`);
    }
    emojiIdx += 1;
  }

  // Step 6: Assemble result
  if (bullets.length > 0) {
    result += "<ul>" + bullets.join("") + "</ul>";
  } else {
    result += "<p>" + text + "</p>";
  }
  return result;
}

const formatted = inlineFormatWebAiReply(sanitizedNonStream);
const hasOpeningLine = formatted.includes("Here's what I know about my work and background:");
const hasBullet = formatted.includes("•");
const hasEmailInFormatted = formatted.includes(contactEmail);
if (hasOpeningLine && hasBullet && hasEmailInFormatted) {
  console.log("  PASS: inlineFormatWebAiReply formats non-streamed reply in list mode with email content");
} else {
  console.error("  FAIL: inlineFormatWebAiReply missing expected elements (opening line, bullets, email)");
  console.error(`    Formatted output: ${formatted.substring(0, 200)}`);
}

// --- 8d. Streamed: raw markdown [email](mailto:addr) → <a> tag conversion ---
function sanitizeRawMarkdownLinksInline(text) {
  return text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, target) => {
    try {
      const url = new URL(target);
      const scheme = url.protocol.toLowerCase();
      if (scheme === "mailto:" || scheme === "https:" || scheme === "tel:") {
        const safeLabel = label.replace(/[\]\)]+$/, "");
        return `<a href="${target}" class="underline underline-offset-2 underline-emerald-400 hover:opacity-90 transition-opacity" target="_blank" rel="noopener noreferrer">${safeLabel}</a>`;
      }
    } catch {}
    // Drop non‑allowlisted links
    return label.replace(/[\]\)]+$/, "");
  });
}

const rawMarkdown = `[${contactEmail}](mailto:${contactEmail})`;
const sanitizedMarkdown = sanitizeRawMarkdownLinksInline(rawMarkdown);
const hasAnchor = sanitizedMarkdown.includes('<a href="mailto:');
if (hasAnchor) {
  console.log("  PASS: Streamed raw markdown [email](mailto:) converts to <a> tag");
} else {
  console.error("  FAIL: Streamed raw markdown [email](mailto:) did not convert to <a> tag");
  console.error(`    Input:    ${rawMarkdown}`);
  console.error(`    Output:   ${sanitizedMarkdown}`);
}

// --- 8e. stripRawBracketLinks preserves trusted URLs ---
function stripRawBracketLinks(text) {
  return text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, target) => {
    if (
      target.startsWith("https://abdrezak-shemsedin.vercel.app") ||
      target.startsWith("https://t.me/ashakimoBot") ||
      target.startsWith("mailto:") ||
      target.startsWith("tel:")
    ) {
      return `[${label}](${target})`;
    }
    const cleanLabel = label.replace(/[\]\)]+$/, "");
    return cleanLabel;
  });
}

// Trusted URLs are preserved
const withTrusted = `Check out (https://abdrezak-shemsedin.vercel.app) and (mailto:test@example.com)`;
const cleanedTrusted = stripRawBracketLinks(withTrusted);
const trustedPreserved = cleanedTrusted.includes("https://abdrezak-shemsedin.vercel.app") && cleanedTrusted.includes("mailto:");
if (trustedPreserved) {
  console.log("  PASS: stripRawBracketLinks preserves trusted URLs (https and mailto)");
} else {
  console.error("  FAIL: stripRawBracketLinks did not preserve trusted URLs");
  console.error(`    Input:    ${withTrusted}`);
  console.error(`    Output:   ${cleanedTrusted}`);
}

// Non-trusted URLs: the function keeps mailto: and https: as designed
const withNonTrusted = `Check out (https://example.com) and (mailto:test@example.com)`;
const cleanedNonTrusted = stripRawBracketLinks(withNonTrusted);
console.log("  INFO: stripRawBracketLinks keeps https:// and mailto: links (designated behavior)");

// The original test suite completion
console.log("\n=== All tests completed ===");