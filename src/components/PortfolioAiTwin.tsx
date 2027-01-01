"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

// Base64 decoding for API SSE delta values (API encodes them as base64).
// Browser-safe: uses atob / TextDecoder instead of Node's Buffer.from.
function maybeBase64Decode(s: string): string {
  try {
    const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
    if (base64Regex.test(s) && s.length % 4 === 0) {
      // atob returns a Latin-1 filled string; reinterpret as UTF-8 via code units.
      const raw = atob(s);
      return new TextDecoder("utf-8").decode(
        new Uint8Array(raw.split("").map((c) => c.charCodeAt(0))),
      );
    }
  } catch {
    // ignore decode errors; fall through
  }
  return s;
}

type Message = { id: string; role: "user" | "assistant"; content: string; links?: Array<{ term: string; href: string; kind: string }> };
type LinkEntry = { term: string; href: string; kind: string };

const MAX_MESSAGES_PER_TURN = 10;

const SESSION_STORAGE_KEY = "ashakimo_web_ai_twin_v2";
const MAX_CHARS = 1200;
const INITIAL_GREETING =
  "Hi! I'm the official AI twin of Abdrezak Shemsedin — ask about my ECE & INSA Cyber Talent background, full-stack & AI projects, or digital services.";

const STARTER_PROMPTS = [
  "What are your top full-stack & AI projects?",
  "Tell me about your ECE & INSA Cyber Talent background",
  "Which projects use Next.js, Supabase, or Kotlin?",
  "How can I hire or contact you?",
];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

function renderLinksInHtml(text: string, links: Array<{ term: string; href: string }>): string {
  if (!links || links.length === 0) return text;
  let result = text;
  const sorted = [...links].sort(
    (a, b) => b.term.length - a.term.length,
  );
  for (const link of sorted) {
    const safeTerm = escapeHtml(link.term);
    const replacement = '<a href="' + link.href + '" class="underline underline-offset-2 underline-emerald-400 hover:opacity-90 transition-opacity">' + escapeHtml(link.term) + "</a>";
    if (link.href.startsWith("/")) {
      result = result.replace(new RegExp("(" + escapeHtml(link.term) + ")", "gi"), replacement);
    } else {
      result = result.replace(new RegExp("(" + escapeHtml(link.term) + ")", "gi"), replacement);
    }
  }
  return result;
}

export default function PortfolioAiTwin() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [mode, setMode] = useState<"llm" | "grounded">("grounded");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    try {
      const persisted = typeof sessionStorage !== "undefined"
        ? sessionStorage.getItem(SESSION_STORAGE_KEY)
        : null;
      if (persisted) {
        const parsed = JSON.parse(persisted);
        setMessages(parsed.messages);
        setMode(parsed.mode ?? "grounded");
      }
    } catch {
      // ignore corrupted storage
    }
  }, []);
  const [isStreaming, setIsStreaming] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const [inputValue, setInputValue] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [showRetry, setShowRetry] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ messages, mode }));
    } catch {
      // sessionStorage may fail in some environments; ignore
    }
  }, [messages, mode]);

  const chatBottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages.length]);

  const sendMessage = useCallback(
    async (content: string) => {
      if (!content.trim() || isStreaming) return;
      const trimmed = content.trim();

      // Build the message list to send to the server: cap to last MAX_MESSAGES_PER_TURN
      // (excluding the current message), then append the current user message.
      const priorMessages = messages.slice(-MAX_MESSAGES_PER_TURN);
      const newMessage: Message = {
        id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
        role: "user",
        content: trimmed,
      };
      const messagesToSend = [...priorMessages, newMessage];

      // Compute new state: cap existing messages then append the new one.
      const newMessages = [...messages.slice(-MAX_MESSAGES_PER_TURN), newMessage];

      setMessages(newMessages);

      setIsStreaming(true);
      setIsTyping(true);
      setShowRetry(false);

      // AbortController with timeout so isStreaming never stays stuck true.
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const timeoutId = setTimeout(() => controller.abort(), 30000); // 30s timeout

      try {
        const response = await fetch("/api/ai-twin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: messagesToSend.map((m) => ({ role: m.role, content: m.content })),
            locale: "en",
            stream: true,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          const errorMsg = errData.error || `HTTP ${response.status} error`;
          setError(errorMsg);
          // Render a visible error banner with Clear/Retry, cap state, and reset streaming.
          setMessages((prev) => {
            const errorBubble: Message = {
              id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
              role: "assistant",
              content: `⚠ ${errorMsg}`,
            };
            return [...prev.slice(-MAX_MESSAGES_PER_TURN - 1), errorBubble].slice(
              -MAX_MESSAGES_PER_TURN,
            );
          });
          setIsStreaming(false);
          setIsTyping(false);
          console.error(`[ai-twin] HTTP ${response.status} error:`, errorMsg);
          if (response.status === 429) {
            setShowRetry(true);
            return;
          }
          throw new Error(errorMsg);
        }

        const reader = response.body?.getReader();
        const decoder = new TextDecoder();
        if (!reader) {
          throw new Error("No response body");
        }

        let accumulatedReply = "";
        let mode: "llm" | "grounded" = "grounded";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const text = decoder.decode(value, { stream: true });
          for (const line of text.split("\n")) {
            const trimmedLine = line.trim();
            if (!trimmedLine || trimmedLine === ":") continue;
            if (trimmedLine.startsWith("data: ")) {
              const dataStr = trimmedLine.slice(6);
              // Ignore [DONE] marker cleanly.
              if (
                dataStr === "[DONE]" ||
                dataStr === "{ \"done\": true }" ||
                dataStr === "{done:true}"
              ) {
                setIsStreaming(false);
                setIsTyping(false);
                setMode(mode);
                if (accumulatedReply.trim()) {
                  const newMsg: Message = {
                    id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
                    role: "assistant",
                    content: accumulatedReply.trim(),
                  };
                  setMessages([...messages.slice(-MAX_MESSAGES_PER_TURN - 1), newMsg].slice(-MAX_MESSAGES_PER_TURN));
                } else {
                  const newMsg: Message = {
                    id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
                    role: "assistant",
                    content: "I'm sorry, I don't have a response for that right now.",
                  };
                  setMessages([...messages.slice(-MAX_MESSAGES_PER_TURN - 1), newMsg].slice(-MAX_MESSAGES_PER_TURN));
                }
                accumulatedReply = "";
                return;
              }
              try {
                const parsed = JSON.parse(dataStr);
                // Parse mode meta event: { "mode": "llm" | "grounded" }
                if (parsed.mode !== undefined) {
                  mode = parsed.mode;
                  setMode(mode);
                  // Continue processing other events but don't treat as delta
                  continue;
                }
                let deltaText = "";

                // OpenAI/Gemini nested delta: { choices: [{ delta: { content: "..." } }] }
                if (
                  parsed.choices &&
                  Array.isArray(parsed.choices) &&
                  parsed.choices[0] &&
                  parsed.choices[0].delta
                ) {
                  const raw = parsed.choices[0].delta.content || parsed.choices[0].delta.text || "";
                  deltaText = maybeBase64Decode(raw);
                }
                // Direct delta field (API encodes as base64)
                else if (parsed.delta !== undefined) {
                  deltaText = maybeBase64Decode(String(parsed.delta));
                }
                // text field
                else if (parsed.text !== undefined) {
                  deltaText = maybeBase64Decode(String(parsed.text));
                }
                // token field
                else if (parsed.token !== undefined) {
                  deltaText = maybeBase64Decode(String(parsed.token));
                }
                // content field
                else if (parsed.content !== undefined) {
                  deltaText = maybeBase64Decode(String(parsed.content));
                }

                if (deltaText) {
                  accumulatedReply += deltaText;
                }

                // Check for done flag in various positions.
                const isDone =
                  parsed.done === true ||
                  (parsed.choices?.[0]?.delta?.done === true) ||
                  parsed.finished === true;

                if (isDone) {
                  setIsStreaming(false);
                  setIsTyping(false);
                  setMode(mode);
                  if (accumulatedReply.trim()) {
                    const newMsg: Message = {
                      id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
                      role: "assistant",
                      content: accumulatedReply.trim(),
                    };
                    setMessages([...messages.slice(-MAX_MESSAGES_PER_TURN - 1), newMsg].slice(-MAX_MESSAGES_PER_TURN));
                  } else {
                    const newMsg: Message = {
                      id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
                      role: "assistant",
                      content: "I'm sorry, I don't have a response for that right now.",
                    };
                    setMessages([...messages.slice(-MAX_MESSAGES_PER_TURN - 1), newMsg].slice(-MAX_MESSAGES_PER_TURN));
                  }
                  accumulatedReply = "";
                  return;
                }
              } catch {
                // ignore non-JSON lines (SSE metadata)
              }
            }
          }
        }

        // Stream ended without an explicit "done" — treat as complete.
        setIsStreaming(false);
        setIsTyping(false);
        if (accumulatedReply.trim()) {
          const newMsg: Message = {
            id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
            role: "assistant",
            content: accumulatedReply.trim(),
          };
          setMessages([...messages.slice(-MAX_MESSAGES_PER_TURN - 1), newMsg].slice(-MAX_MESSAGES_PER_TURN));
        } else {
          const newMsg: Message = {
            id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
            role: "assistant",
            content: "I'm sorry, I don't have a response for that right now.",
          };
          setMessages([...messages.slice(-MAX_MESSAGES_PER_TURN - 1), newMsg].slice(-MAX_MESSAGES_PER_TURN));
        }
        accumulatedReply = "";
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          console.error("[ai-twin] request timed out or was aborted");
        } else {
          console.error("[ai-twin] send error:", err);
        }
      } finally {
        clearTimeout(timeoutId);
        setIsStreaming(false);
        setIsTyping(false);
      }
    },
    [messages, isStreaming, showRetry],
  );

  const clearConversation = useCallback(() => {
    setMessages([]);
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const handleStarterPrompt = useCallback(
    (prompt: string) => {
      const newUserMsg: Message = {
        id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
        role: "user",
        content: prompt,
      };
      setMessages([...messages.slice(-MAX_MESSAGES_PER_TURN), newUserMsg]);
      sendMessage(prompt);
    },
    [sendMessage],
  );

  function renderMessage(msg: Message) {
    if (msg.content.trim() === "") return null;
    const links = msg.links || [];
    let processed = renderLinksInHtml(msg.content, links.map((l) => ({ term: l.term, href: l.href })));
    processed = processed.replace(/<[^>]*>/g, (match) => {
      const lower = match.toLowerCase();
      if (lower.startsWith("<a ") || lower.startsWith('"<a "')) return match;
      if (lower === "<a>") return "";
      return "";
    });
    const isUser = msg.role === "user";
    // Distinct bubbles: users get emerald tint, assistant gets grounded tint.
    // rounded-l-lg for user bubbles (left), rounded-r-lg for assistant (right)
    // so they don't visually merge when stacked.
    const bgClass = isUser
      ? "bg-emerald-500/20 text-emerald-300 rounded-l-lg self-end"
      : "bg-zinc-950/40 rounded-r-lg text-foreground dark:bg-[var(--background)] self-start";
    const alignClass = isUser ? "self-end" : "self-start";
    return (
      <div key={msg.id} className={`p-4 rounded-lg max-w-[chalkboard] ${bgClass} ${alignClass}`}>
        <div className="text-sm">{processed}</div>
      </div>
    );
  }

  // Trigger button: hidden when drawer is open
  const showTrigger = !open;
  const triggerClass = showTrigger
    ? "fixed bottom-4 right-4 sm:right-6 z-50 flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2"
    : "hidden";

  // Drawer anchor classes
  const drawerClass = "fixed bottom-20 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] max-w-[420px] max-h-[min(76vh,640px)] flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-[var(--background)] shadow-2xl";

  return (
    <div>
      {/* Floating Trigger Button */}
      <button className={triggerClass} onClick={() => setOpen(!open)} aria-label={showTrigger ? "Ask My AI Twin" : "Close chat"} aria-expanded={open}>
        <ArrowLeft className="h-5 w-5 hidden" aria-hidden="true" />
        <span>{showTrigger ? "Ask My AI Twin" : ""}</span>
      </button>

      {/* Chat Drawer */}
      {open && (
        <div className={drawerClass} role="dialog" aria-modal="true" aria-labelledby="ai-twin-header">
          <div className="flex items-center justify-between px-5 py-3 border-b border-emerald-200 dark:border-zinc-700">
            <h2 id="ai-twin-header" className="font-semibold text-lg">
              Abdrezak's AI Twin
              <span className="text-emerald-500/80 text-sm ml-1">@ashakimo</span>
            </h2>
            <button className="p-2 rounded-lg hover:bg-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-400" onClick={() => setOpen(false)} aria-label="Close chat">
              <ArrowLeft className="h-5 w-5" />
            </button>
          </div>

          {/* Header: Mode badge and Clear button */}
          <div className="px-5 py-2 flex items-center gap-2">
            <span className="px-2 py-1 text-xs font-medium rounded">
              {mode === "llm" ? (
                <span className="ai-twin-mode-badge mode-llm">
                  Live AI
                  <svg
                    className="h-2 w-2"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>
              ) : (
                <span className="ai-twin-mode-badge mode-grounded">
                  Portfolio Index
                  <svg
                    className="h-2 w-2"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>
              )}
            </span>
            <div className="ml-auto">
              <button className="text-xs text-emerald-600 hover:underline focus:outline-none" onClick={clearConversation} aria-label="Clear conversation">
                Clear
              </button>
            </div>
          </div>

          <style jsx>{`
            .ai-twin-mode-badge {
              display: inline-flex;
              align-items: center;
              gap: 4px;
              padding: 2px 6px;
              border-radius: 9999px;
              font-size: 10px;
              font-weight: 600;
            }
            .mode-llm { background: rgba(59, 130, 246, 0.15); color: #3b82f6; }
            .mode-grounded { background: rgba(34, 197, 94, 0.15); color: #22c55e; }
          `}</style>

          {/* Error banner: dismissible with Clear/Retry */}
          {error && (
            <div
              className="p-4 rounded-lg bg-red-500/10 text-red-400 border border-red-500/20 mb-4 flex items-start gap-3"
            >
              <svg
                className="h-5 w-5 flex-shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <path
                  className="path"
                  cx="12"
                  cy="12"
                  r="3"
                  fill="currentColor"
                  d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 5 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H2a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.7 5a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H4a1.65 1.65 0 0 0 1 1.51v.09a1.65 1.65 0 0 0 1 1.82l.06.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82 1.65 1.65 0 0 0 1.51H21a2 2 0 0 1 2 2 2 2 0 0 1 2 2h.09a1.65 1.65 0 0 0 .33 1.82z"
              /></svg>
              <span>{error}</span>
              <div className="ml-auto flex gap-2">
                <button
                  className="text-red-400 hover:underline text-xs underline-offset-2"
                  onClick={() => setError(null)}
                  aria-label="Clear error"
                >
                  Clear
                </button>
                {showRetry && (
                  <button
                    className="text-red-400 hover:underline text-xs underline-offset-2"
                    onClick={() => sendMessage(messages[messages.length - 1].content)}
                    aria-label="Retry sending"
                  >
                    Retry
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Chat area */}
          <div
            className="flex-1 h-px overflow-y-auto p-5 scrollbar-thin scrollbar-emerald-600 dark:scrollbar-zinc-700 min-h-0"
            ref={chatBottomRef}
          >
            {/* Empty / Welcome State */}
            {messages.length === 0 && !isStreaming && (
              <div className="text-zinc-500 text-sm max-w-md">
                <p className="mb-3">{INITIAL_GREETING}</p>
                <div className="flex flex-wrap gap-2 min-h-[120px]">
                  {STARTER_PROMPTS.map((prompt, i) => (
                    <button
                      key={i}
                      className="px-3 py-1.5 rounded text-sm text-emerald-400 hover:text-emerald-300 transition-colors"
                      onClick={() => handleStarterPrompt(prompt)}
                      aria-label={prompt}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Message Thread */}
            {messages.length > 0 && (
              <div className="space-y-3 max-w-md">
                {messages.map(renderMessage)}

                {/* Last user message waiting for response (streaming indicator) */}
                {isStreaming &&
                messages[messages.length - 1].role === "user" && (
                  <div className="p-4 rounded-lg bg-zinc-900/50 text-zinc-400 text-sm max-w-[chalkboard]">
                    <p className="mb-2">Abdrezak's AI Twin is thinking…</p>
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-xs">Streaming response</span>
                    </div>
                  </div>
                )}

                {/* Typing indicator when not streaming */}
                {!isStreaming &&
                messages.length > 0 &&
                messages[messages.length - 1].role === "user" && (
                  <div className="p-4 rounded-lg bg-zinc-900/50 text-zinc-400 text-sm max-w-[chalkboard]">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-xs">
                        Abdrezak's AI Twin is typing…
                      </span>
                    </div>
                  </div>
                )}

                {/* Retry button for 429 */}
                {showRetry && (
                  <div className="p-4 rounded-lg bg-red-500/10 text-red-400 text-sm border border-red-500/20">
                    <p>
                      Rate limited (429).
                      <button
                        className="underline underline-offset-2 hover:text-red-300"
                        onClick={() => sendMessage(messages[messages.length - 1].content)}
                        aria-label="Retry sending"
                      >
                        Retry
                      </button>
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Streaming indicator at bottom while generating */}
            {isStreaming && (
              <div className="p-4 text-zinc-500 text-center">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse mr-1" />
                <span>Generating response…</span>
              </div>
            )}
          </div>

          {/* Footer: Input + Send */}
          <div className="px-5 py-3 border-t border-emerald-200 dark:border-zinc-700 flex gap-2">
            <input
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  const val = inputValue.trim();
                  if (val) {
                    const newUserMsg: Message = {
                      id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
                      role: "user",
                      content: val,
                    };
                    setMessages([...messages.slice(-MAX_MESSAGES_PER_TURN), newUserMsg]);
                    setInputValue("");
                    sendMessage(val);
                  }
                }
                // Allow IME and other keys through; no non-Enter key blocking.
              }}
              ref={(ref) => {
                if (ref) inputRef.current = ref;
              }}
              value={inputValue}
              className="flex-1 rounded-lg border border-zinc-400 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400 transition-colors"
              placeholder="Type a message…"
              maxLength={MAX_CHARS}
              disabled={isStreaming}
            />
            <span className="text-zinc-500 text-xs ml-2">
              • Max 10 messages per turn
            </span>
            <button
              disabled={isStreaming}
              className="flex-shrink-0 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2"
              onClick={() => {
                const val = inputValue.trim();
                if (val) {
                  const newUserMsg: Message = {
                    id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
                    role: "user",
                    content: val,
                  };
                  setMessages([...messages.slice(-MAX_MESSAGES_PER_TURN), newUserMsg]);
                  setInputValue("");
                  sendMessage(val);
                }
              }}
              aria-label="Send message"
            >
              Send
            </button>
            {isStreaming && (
              <button
                onClick={() => {
                  abortControllerRef.current?.abort();
                  setIsStreaming(false);
                  setIsTyping(false);
                }}
                className="flex-shrink-0 rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-red-400 transition-colors focus:outline-none focus:ring-2 focus:ring-red-400 focus:ring-offset-2 ml-2"
                aria-label="Cancel generation"
              >
                Stop
              </button>
            )}
          </div>
        </div>
      )}

      {/* Telegram continuity link */}
      {open && (
        <div className="px-5 py-2 text-center text-zinc-500 text-xs">
          <a
            href="https://t.me/ashakimoBot"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 underline-emerald-400 hover:opacity-90 transition-opacity"
          >
            Prefer voice or Telegram? Chat on @ashakimoBot
          </a>
        </div>
      )}
    </div>
  );
}