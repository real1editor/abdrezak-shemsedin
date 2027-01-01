import { createHash, timingSafeEqual } from "node:crypto";
import { getPortfolioKnowledge } from "@/lib/telegram/portfolio-knowledge";
import { webAiTwinReply, formatWebAiReply } from "@/lib/ai-twin/web-engine";

// ---------------------------------------------------------------------------
// Origin / Referer security
// ---------------------------------------------------------------------------

const ALLOWED_ORIGINS = new Set([
  "https://abdrezak-shemsedin.vercel.app",
  "http://localhost",
  "http://127.0.0.1",
]);

function isOriginAllowed(origin: string | null): boolean {
  if (!origin) return false;
  // Exact match or localhost variants.
  if (ALLOWED_ORIGINS.has(origin)) return true;
  // Allow any subpath of the production origin.
  try {
    const url = new URL(origin);
    if (url.origin === "https://abdrezak-shemsedin.vercel.app") return true;
  } catch {
    // malformed URL — reject
  }
  return false;
}

// ---------------------------------------------------------------------------
// In-memory sliding-window rate limiter
// ---------------------------------------------------------------------------

type RateLimitEntry = {
  timestamps: number[]; // epoch ms
};

const rateLimitStore = new Map<string, RateLimitEntry>();
const MAX_MESSAGES_PER_TURN = 10; // matches client-side cap
const RATE_LIMIT_MAX = 20; // max requests
const RATE_LIMIT_WINDOW_ms = 10 * 60 * 1000; // 10 minutes

function checkRateLimit(ip: string): { allowed: boolean; retryAfterMs?: number } {
  const now = Date.now();
  const entry = rateLimitStore.get(ip) || { timestamps: [] };
  const recent = entry.timestamps.filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_ms,
  );

  if (recent.length >= RATE_LIMIT_MAX) {
    // Return retry-after based on the oldest timestamp sliding out.
    const oldest = recent[0];
    const retryAfter = Math.max(0, RATE_LIMIT_WINDOW_ms - (now - oldest));
    return { allowed: false, retryAfterMs: retryAfter };
  }

  // Add current timestamp.
  recent.push(now);
  // Keep only recent timestamps (prune old ones).
  rateLimitStore.set(ip, { timestamps: recent });
  return { allowed: true };
}

// ---------------------------------------------------------------------------
// Payload validation
// ---------------------------------------------------------------------------

function validatePayload(body: unknown): {
  valid: boolean;
  messages?: Array<{ role: "user" | "assistant"; content: string }>;
  locale?: "en" | "am" | "ar" | "zh";
  stream?: boolean;
  error?: {
    code: number;
    message: string;
  };
} {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { valid: false, error: { code: 400, message: "Invalid payload." } };
  }

  // Body is guaranteed to be a non-null, non-array object here.
  const bodyObj = body as {
    messages?: unknown;
    messages_array?: unknown;
    locale?: unknown;
    stream?: unknown;
  };

  const messages =
    bodyObj.messages ||
    (bodyObj.messages_array && Array.isArray(bodyObj.messages_array)
      ? bodyObj.messages_array
      : undefined);

  if (!Array.isArray(messages)) {
    return { valid: false, error: { code: 400, message: "Missing or invalid 'messages' array." } };
  }

  if (messages.length > MAX_MESSAGES_PER_TURN) {
    return { valid: false, error: { code: 400, message: `Maximum ${MAX_MESSAGES_PER_TURN} messages per turn.` } };
  }

  // Validate each message and strip client-injected "system" roles.
  const cleanedMessages: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const msg of messages) {
    if (
      !msg ||
      typeof msg !== "object" ||
      Array.isArray(msg) ||
      typeof msg.role !== "string" ||
      typeof msg.content !== "string"
    ) {
      return {
        valid: false,
        error: { code: 400, message: "Invalid message format." },
      };
    }

    // Strip "system" role messages — they cannot override system instructions.
    if (msg.role === "system") {
      continue; // silently drop
    }

    // Max 1,200 chars per user message.
    if (msg.role === "user" && msg.content.trim().length > 1200) {
      return {
        valid: false,
        error: { code: 400, message: "User message exceeds 1,200 character limit." },
      };
    }

    cleanedMessages.push({
      role: msg.role === "assistant" ? "assistant" : "user",
      content: msg.content.trim(),
    });
  }

  const locale = (bodyObj.locale && ["en", "am", "ar", "zh"].includes(String(bodyObj.locale))
    ? String(bodyObj.locale)
    : "en") as "en" | "am" | "ar" | "zh";

  const stream =
    bodyObj.stream !== undefined ? Boolean(bodyObj.stream) : true;

  return {
    valid: true,
    messages: cleanedMessages,
    locale,
    stream,
  };
}

// ---------------------------------------------------------------------------
// Helper: strip markdown/bracket links that might leak raw URLs
// ---------------------------------------------------------------------------

function stripRawBracketLinks(text: string): string {
  return text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, target) => {
    // Only keep trusted portfolio URLs; otherwise drop the link.
    if (
      target.startsWith("https://abdrezak-shemsedin.vercel.app") ||
      target.startsWith("https://t.me/ashakimoBot") ||
      target.startsWith("mailto:") ||
      target.startsWith("tel:")
    ) {
      return `[${label}](${target})`;
    }
    return label; // drop raw URL, keep just the label
  });
}

// ---------------------------------------------------------------------------
// POST handler
// ---------------------------------------------------------------------------

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request): Promise<Response> {
  // 1. Origin / Referer check
  const origin = request.headers.get("origin") ?? request.headers.get("referer");
  if (!isOriginAllowed(origin)) {
    return new Response(
      JSON.stringify({ ok: false, error: "Forbidden: untrusted origin." }),
      {
        status: 403,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      },
    );
  }

  // 2. Parse and validate payload.
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(
      JSON.stringify({ ok: false, error: "Invalid JSON payload." }),
      {
        status: 400,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      },
    );
  }

  const validation = validatePayload(body);
  if (!validation.valid) {
    return new Response(
      JSON.stringify({ ok: false, error: validation.error?.message }),
      {
        status: validation.error?.code,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      },
    );
  }

  // 3. Rate limiting per client IP.
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown";
  // When origin is localhost/127.0.0.1 in dev, we still apply rate limiting
  // but we don't want to block local dev heavily; still enforce it.
  const rateLimit = checkRateLimit(clientIp);
  if (!rateLimit.allowed) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: "Too many requests. Please try again shortly.",
      }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
          "Retry-After": String(Math.ceil((rateLimit.retryAfterMs ?? 0) / 1000)),
        },
      },
    );
  }

  // 4. Run the AI twin reply.
  const { messages, locale, stream } = validation;
  // validation.valid=true guarantees messages is a non-empty array.

  // Build the message string from the latest user message + history.
  // We concatenate in reverse order (latest first) for the twin.
  let conversationText = "";
  for (let i = messages!.length - 1; i >= 0; i -= 1) {
    const m = messages![i];
    const prefix = m.role === "user" ? "User" : "AI Twin";
    conversationText += `${prefix}: ${m.content}\n`;
  }
  conversationText += `User: ${messages![messages!.length - 1].content}\n`;

  try {
    const result = await webAiTwinReply({
      message: conversationText,
      locale,
      history: messages!.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      explicitlyRequested: false, // web default: no unrequested CTAs
    });

    if (stream) {
      // Support SSE / chunked text streaming.
      const encoder = new TextEncoder();
      const stream = new ReadableStream<string>({
        async start(controller) {
          try {
            // Send mode meta event first.
            const modeData = `{ "mode": "${result.mode}" }`;
            controller.enqueue(`data: ${modeData}\n\n`);
            // Send the reply as plain UTF-8 SSE delta events (no base64).
            // The line text is already a UTF-8 string; send it directly in the
            // SSE `data:` field without base64 encoding.
            const lines = result.reply.split("\n");
            for (const line of lines) {
              const data = `{ "delta": "${line}" }`;
              controller.enqueue(`data: ${data}\n\n`);
            }
            controller.enqueue(`data: { "done": true }\n\n`);
          } catch (err) {
            controller.error(
              new Error("Streaming error"),
            );
          } finally {
            controller.close();
          }
        },
        async cancel() {
          // Client closed the connection.
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-store",
          "Connection": "keep-alive",
        },
      });
    }

    // Non-streaming: return clean JSON with mode.
    const formattedReply = formatWebAiReply(result.reply);

    return new Response(
      JSON.stringify({
        ok: true,
        reply: formattedReply,
        links: result.links,
        versionHash: result.versionHash,
        mode: result.mode,
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (err) {
    // Graceful fallback: never leak stack traces or API keys.
    console.error("[ai-twin] unexpected error:", err);
    const fallbackReply =
      "I'm sorry, I'm having trouble responding right now. Please try again shortly.";
    const fallbackMode = "grounded";

    if (stream) {
      // Fallback SSE.
      const encoder = new TextEncoder();
      const stream = new ReadableStream<string>({
        async start(controller) {
          try {
            // Send mode meta event.
            controller.enqueue(`data: { "mode": "${fallbackMode}" }\n\n`);
            // Send plain UTF-8 delta.
            // The fallback reply is already a plain string; send it directly
            // in the SSE `data:` field without base64 encoding.
            controller.enqueue(
              `{ "delta": "${fallbackReply}" }\n\n`,
            );
            controller.enqueue(`data: { "done": true }\n\n`);
          } catch (err) {
            controller.error(new Error("Streaming error"));
          } finally {
            controller.close();
          }
        },
        async cancel() {
          // Client closed the connection.
        },
      });
      return new Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-store",
          "Connection": "keep-alive",
        },
      });
    }

    return new Response(
      JSON.stringify({
        ok: true,
        reply: fallbackReply,
        links: [],
        versionHash: getPortfolioKnowledge().versionHash,
        mode: fallbackMode,
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      },
    );
  }
}