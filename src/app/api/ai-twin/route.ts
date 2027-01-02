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
  let out = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label: string) => {
    // Never return raw Markdown "[label](url)"; keep only the clean label.
    return label.replace(/[\]\)]+$/, "").trim();
  });
  // Remove duplicate parenthetical URLs left behind after link conversion.
  out = out.replace(
    /\s*\(\s*(?:https?:\/\/|mailto:|tel:)[^()\s]*\s*\)/gi,
    "",
  );
  // Avoid ")-" artifacts.
  out = out.replace(/\)\s*-\s*/g, ") ");
  return out.replace(/[ \t]{2,}/g, " ").trim();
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
  // validation.valid=true guarantees messages is an array; use the latest
  // user turn as the prompt and pass only earlier turns as history so the
  // model never receives the current user turn twice.
  if (!messages || messages.length === 0) {
    return new Response(
      JSON.stringify({ ok: false, error: "No messages provided." }),
      {
        status: 400,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      },
    );
  }

  const latestMessage = messages[messages.length - 1];
  const historyMessages = messages.slice(0, -1);

  try {
    const result = await webAiTwinReply({
      message: latestMessage.content,
      locale,
      history: historyMessages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      explicitlyRequested: false, // web default: no unrequested CTAs
    });

    // Single formatting pass shared by BOTH streaming and finalized replies.
    // This is the critical fix: previously only the JSON branch called
    // formatWebAiReply(), so SSE deltas streamed raw Markdown/links/text.
    const formattedReply = formatWebAiReply(result.reply);

    if (stream) {
      // Support SSE / chunked text streaming.
      const encoder = new TextEncoder();
      const eventStream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const send = (payload: string) => {
            controller.enqueue(encoder.encode(payload));
          };
          try {
            // Send mode meta event first (valid JSON so any client can parse).
            send(`data: ${JSON.stringify({ mode: result.mode })}\n\n`);
            // Send the formatted reply as properly JSON-escaped SSE deltas.
            // Each line keeps its newline so multi-line lists never collapse
            // into one paragraph on the client.
            const lines = formattedReply.split("\n");
            for (let index = 0; index < lines.length; index += 1) {
              const delta =
                index < lines.length - 1 ? `${lines[index]}\n` : lines[index];
              send(`data: ${JSON.stringify({ delta })}\n\n`);
            }
            send(`data: ${JSON.stringify({ done: true })}\n\n`);
          } catch {
            controller.error(new Error("Streaming error"));
          } finally {
            controller.close();
          }
        },
        async cancel() {
          // Client closed the connection.
        },
      });

      return new Response(eventStream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-store",
          "Connection": "keep-alive",
        },
      });
    }

    // Non-streaming: return clean JSON with mode.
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
      const eventStream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const send = (payload: string) => {
            controller.enqueue(encoder.encode(payload));
          };
          try {
            // Send mode meta event.
            send(`data: ${JSON.stringify({ mode: fallbackMode })}\n\n`);
            // Send plain UTF-8 delta as valid SSE + valid JSON.
            send(`data: ${JSON.stringify({ delta: fallbackReply })}\n\n`);
            send(`data: ${JSON.stringify({ done: true })}\n\n`);
          } catch {
            controller.error(new Error("Streaming error"));
          } finally {
            controller.close();
          }
        },
        async cancel() {
          // Client closed the connection.
        },
      });
      return new Response(eventStream, {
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