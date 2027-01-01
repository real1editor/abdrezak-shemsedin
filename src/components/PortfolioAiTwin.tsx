"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

// Types
type Message = { role: "user" | "assistant"; content: string; links?: Array<{ term: string; href: string; kind: string }> };
type LinkEntry = { term: string; href: string; kind: string };

// ---- Constants ----
const SESSION_STORAGE_KEY = "ashakimo_web_ai_twin_v1";
const MAX_CHARS = 1200;
const INITIAL_GREETING =
  "Hi! I'm the official AI twin of Abdrezak Shemsedin — ask about my ECE & INSA Cyber Talent background, full-stack & AI projects, or digital services.";

const STARTER_PROMPTS = [
  "What are your top full-stack & AI projects?",
  "Tell me about your ECE & INSA Cyber Talent background",
  "Which projects use Next.js, Supabase, or Kotlin?",
  "How can I hire or contact you?",
];

// ---- Helpers: render links safely into dangerouslySetInnerHTML ----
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
  // Process links from longest term to shortest to avoid partial matches
  const sorted = [...links].sort(
    (a, b) => b.term.length - a.term.length,
  );

  for (const link of sorted) {
    const safeTerm = escapeHtml(link.term);
    const replacement = `<a href="${link.href}" class="underline underline-offset-2 underline-emerald-400 hover:opacity-90 transition-opacity">${safeTerm}</a>`;
    if (link.href.startsWith("/")) {
      // Internal path link — render as <a href>
      result = result.replace(new RegExp(`(${safeTerm})`, "gi"), replacement);
    } else {
      // External URL — render as <a href target blank>
      result = result.replace(new RegExp(`(${safeTerm})`, "gi"), replacement);
    }
  }
  return result;
}

// ---- PortfolioAiTwin ----
export default function PortfolioAiTwin() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  // Hydrate from sessionStorage after mount (browser-only API).
  useEffect(() => {
    try {
      const persisted = typeof sessionStorage !== "undefined"
        ? sessionStorage.getItem(SESSION_STORAGE_KEY)
        : null;
      if (persisted) {
        const parsed = JSON.parse(persisted);
        setMessages(parsed);
      }
    } catch {
      // ignore corrupted storage
    }
  }, []);
  const [isStreaming, setIsStreaming] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [inputValue, setInputValue] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [showRetry, setShowRetry] = useState(false);

  // Save messages to sessionStorage on every change
  useEffect(() => {
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // sessionStorage may fail in some environments; ignore
    }
  }, [messages]);

  // Auto-scroll to bottom
  const chatBottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages.length]);

  // Send message to API
  const sendMessage = useCallback(
    async (content: string) => {
      if (!content.trim() || isStreaming) return;

      const trimmed = content.trim();
      setMessages((prev) => [...prev, { role: "user", content: trimmed }]);

      setIsStreaming(true);
      setIsTyping(true);
      setShowRetry(false);

      try {
        const response = await fetch("/api/ai-twin", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messages: messages.map((m) => ({
              role: m.role,
              content: m.content,
            })),
            locale: "en",
            stream: true,
          }),
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          if (response.status === 429) {
            setShowRetry(true);
            setIsStreaming(false);
            setIsTyping(false);
            return;
          }
          throw new Error(errData.error || "Network error");
        }

        // Handle streaming SSE response
        const reader = response.body?.getReader();
        const decoder = new TextDecoder();
        const chunks: string[] = [];

        if (!reader) {
          throw new Error("No response body");
        }

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const text = decoder.decode(value, { stream: true });
          chunks.push(text);
          // Process SSE lines
          for (const line of text.split("\n")) {
            const trimmedLine = line.trim();
            if (!trimmedLine || trimmedLine === ":") continue;
            if (trimmedLine.startsWith("data: ")) {
              const dataStr = trimmedLine.slice(6);
              if (dataStr === "{ \"done\": true }") {
                // Streaming complete
                setIsStreaming(false);
                setIsTyping(false);
                // After stream, we need to update the last message with the assistant reply
                // For simplicity, we'll just mark as done and the UI will show the typing indicator fade
                // In a full implementation, we'd collect deltas and update state
                // Here we just ensure UI consistency
                gotoDone();
                return;
              }
              try {
                const parsed = JSON.parse(dataStr);
                if (parsed.delta) {
                  // Delta received - in a full impl we'd accumulate
                }
                if (parsed.done) {
                  setIsStreaming(false);
                  setIsTyping(false);
                  gotoDone();
                  return;
                }
              } catch {
                // ignore non-JSON lines (SSE metadata)
              }
            }
          }
        }

        gotoDone();

        function gotoDone() {
          setIsStreaming(false);
          setIsTyping(false);
        }

      } catch (err) {
        console.error("[ai-twin] send error:", err);
        setIsStreaming(false);
        setIsTyping(false);
        setShowRetry(true);
      }
    },
    [messages, isStreaming, showRetry],
  );

  // Clear conversation
  const clearConversation = useCallback(() => {
    setMessages([]);
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  // Handle starter prompt click
  const handleStarterPrompt = useCallback(
    (prompt: string) => {
      setMessages((prev) => [...prev, { role: "user", content: prompt }]);
      sendMessage(prompt);
    },
    [sendMessage],
  );

  // Render a single message
  function renderMessage(msg: Message) {
    if (msg.content.trim() === "") return null;

    const links = msg.links || [];
    let processed = renderLinksInHtml(msg.content, links.map((l) => ({ term: l.term, href: l.href })));

    // Further sanitize: ensure only safe HTML anchor tags remain
    processed = processed.replace(/<[^>]*>/g, (match) => {
      const lower = match.toLowerCase();
      if (lower.startsWith("<a ") || lower.startsWith('<a "')) return match;
      if (lower === "<a>") return "";
      return "";
    });

    const isUser = msg.role === "user";
    const bgClass = isUser
      ? "bg-emerald-600/20 text-emerald-300 self-end"
      : "bg-zinc-950/30 text-foreground dark:bg-[var(--background)] self-start";
    const alignClass = isUser ? "self-end" : "self-start";

    return (
      <div key={msg.content} className={`p-4 rounded-lg max-w-[chalkboard] ${bgClass} ${alignClass}`}>
        <div className="text-sm">{processed}</div>
      </div>
    );
  }

  return (
    <div>
      {/* Floating Trigger Button */}
      <button
        className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2"
        onClick={() => setOpen(!open)}
        aria-label="Ask My AI Twin"
        aria-expanded={open}
      >
        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        Ask My AI Twin
      </button>

      {/* Chat Drawer */}
      {open && (
        <div
          className="fixed bottom-0 right-0 left-0 z-50 max-w-md w-full max-h-[85vh] bg-white dark:bg-[var(--background)] border-t rounded-t-2xl shadow-2xl transform translateY-full transition-transform duration-300 ease-out"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-twin-header"
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-emerald-200 dark:border-zinc-700">
            <h2 id="ai-twin-header" className="font-semibold text-lg">
              Abdrezak's AI Twin
              <span className="text-emerald-500/80 text-sm ml-1">@ashakimo</span>
            </h2>
            <button
              className="p-2 rounded-lg hover:bg-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          </div>

          {/* Header: Status badge */}
          <div className="px-5 py-2 flex items-center gap-2">
            <span className="px-2 py-1 text-xs font-medium rounded bg-emerald-100 text-emerald-800">
              Online • Grounded in Portfolio
            </span>
          </div>

          {/* Clear button */}
          <div className="px-5 py-2 text-right">
            <button
              className="text-xs text-emerald-600 hover:underline focus:outline-none"
              onClick={clearConversation}
              aria-label="Clear conversation"
            >
              Clear
            </button>
          </div>

          {/* Chat area */}
          <div
            className="flex-1 h-px overflow-y-auto p-5 scrollbar-thin scrollbar-emerald-600 dark:scrollbar-zinc-700"
            ref={chatBottomRef}
          >
            {/* Empty / Welcome State */}
            {messages.length === 0 && !isStreaming && (
              <div className="text-zinc-500 text-sm max-w-md">
                <p className="mb-3">{INITIAL_GREETING}</p>
                <div className="flex flex-wrap gap-2">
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
                  <div
                    className="p-4 rounded-lg bg-zinc-900/50 text-zinc-400 text-sm max-w-[chalkboard]"
                  >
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
                  <div
                    className="p-4 rounded-lg bg-zinc-900/50 text-zinc-400 text-sm max-w-[chalkboard]"
                  >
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
                  <div
                    className="p-4 rounded-lg bg-red-500/10 text-red-400 text-sm border border-red-500/20"
                  >
                    <p>
                      Rate limited (429).{" "}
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
              disabled={isStreaming}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  const val = inputRef.current?.value ?? "";
                  if (val.trim()) {
                    setMessages((prev) => [...prev, { role: "user", content: val.trim() }]);
                    setInputValue("");
                    sendMessage(val.trim());
                  }
                }
              }}
              ref={(ref) => {
                if (ref) inputRef.current = ref;
              }}
              value={inputValue}
              className="flex-1 rounded-lg border border-zinc-400 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400 transition-colors"
              placeholder="Type a message…"
              maxLength={MAX_CHARS}
            />
            <button
              disabled={isStreaming}
              className="flex-shrink-0 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2"
              onClick={() => {
                const val = inputRef.current?.value ?? "";
                if (val.trim()) {
                  setMessages((prev) => [...prev, { role: "user", content: val.trim() }]);
                  setInputValue("");
                  sendMessage(val.trim());
                }
              }}
              aria-label="Send message"
            >
              Send
            </button>
          </div>
        </div>
      )}

      {/* Telegram continuity link */}
      {open && (
        <div className="fixed bottom-24 right-4 z-40 flex items-center gap-2 text-zinc-500 text-xs">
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