"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { ArrowLeft, Sparkles, StopCircle, Send } from "lucide-react";
import Link from "next/link";

// ---------- Message type ----------
type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  links?: Array<{ term: string; href: string; kind: string }>;
};

// Client-safe shared formatter/link sanitizer (no server/node imports).
import {
  formatWebAiReply,
  renderSafeWebHtml,
} from "@/lib/ai-twin/format";

// ---------- SessionStorage v3 schema ----------
type SessionV3 = {
  messages: Array<Message>;
  mode: "llm" | "grounded";
  version: number;
};

// ---------- Constants ----------
const SESSION_STORAGE_KEY = "ashakimo_web_ai_twin_v3";
const MAX_MESSAGES_PER_TURN = 10;
const MAX_CHARS = 1200;

// ---------- Message rendering ----------
/**
 * Normalize glued/punctuation spacing in text nodes only (never inside HTML
 * tags/attributes) and preserve newlines so list-mode replies stay scannable.
 */
function normalizeSpacingChunk(chunk: string): string {
  return chunk
    .replace(/:[ \t]*-/g, ": ")
    .replace(/\.[ \t]*-/g, ". ")
    .replace(/[ \t]+-[ \t]*/g, " ")
    .replace(/([.!,?])([A-Z])/g, "$1 $2")
    .replace(/[ \t]{2,}/g, " ");
}

function normalizeMessageSpacing(text: string): string {
  const parts = text.split(/(<[^>]+>)/g);
  return parts
    .map((part) =>
      part.startsWith("<") && part.endsWith(">")
        ? part
        : normalizeSpacingChunk(part),
    )
    .join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
/**
 * Convert markdown bullet markers (- or *) at line starts to a filled bullet (• ),
 * preserve single/double newlines, and ensure the rendered content uses
 * white-space: pre-line so multi-line project lists separate cleanly.
 */
function formatProjectListings(text: string): string {
  // Normalize CRLF to LF, then split into lines preserving empties.
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const out: string[] = [];
  for (const line of lines) {
    // Convert leading "- " or "* " to "• ".
    const normalized = line.replace(/^[-*]\s*/, "• ");
    out.push(normalized);
  }
  // Rejoin: keep single newlines as-is, double newlines become blank lines.
  return out.join("\n");
}

function stripTrailingFragments(text: string): string {
  // Remove dangling route/anchor fragments only — preserve normal sentence punctuation.
  let result = text
    .replace(/\s+\.\/hire\b/gi, "")       // " ./hire" at end
    .replace(/\s+\/hire\b/gi, "")          // " /hire" at end
    .replace(/\s+\#\w+\b/gi, "")          // " #tag" at end
  // Strip orphaned prepositions ("via", "at", "on", "under", "see", "visit") that
  // dangle before end-of-sentence punctuation, e.g. "collaboration via!" → "collaboration".
  result = result.replace(/\s+(?:via|at|on|under|see|visit)\b[!,.]?$/gi, "").trim();
  return result;
}

function renderMessage(
  msg: Message,
  mode: "llm" | "grounded",
): React.JSX.Element | null {
  // Never filter out user messages ("You" cards); only skip truly empty assistant messages.
  if (msg.content.trim() === "" && msg.role !== "user") return null;
  const links = msg.links || [];
  let processed = msg.content;

  // Normalize spacing before injecting anchors so link URLs/attributes stay
  // byte-for-byte intact.
  processed = normalizeMessageSpacing(processed);

  // Strip trailing route fragments and dangling punctuation from replies.
  processed = stripTrailingFragments(processed);

  // Convert markdown bullet markers to clean bullets and preserve newlines
  // so project/reply lists don't merge into a wall of text.
  processed = formatProjectListings(processed);

  // Final client-side safety net: allowlisted links as real <a> elements,
  // raw markdown/duplicate parenthetical URLs/" )-" artifacts removed.
  processed = renderSafeWebHtml(processed, links);

  const isUser = msg.role === "user";
  // User bubble: right-aligned, distinct emerald-tinted glass card.
  // AI Twin bubble: left-aligned frosted-glass card.
  const bgClass = isUser
    ? "bg-zinc-900/[0.92] backdrop-blur-md border border-white/[0.12] ring-1 ring-emerald-400/20 rounded-2xl rounded-tr-sm p-4"
    : "bg-zinc-900/[0.92] backdrop-blur-md border border-white/[0.12] rounded-2xl rounded-tl-sm p-4";
  const alignClass = isUser ? "self-end" : "self-start";
  // User message: render text directly (no "You" prefix); use dangerouslySetInnerHTML for links.
  const displayContent = isUser
    ? processed
    : processed;

  // Assistant mode label (only for assistant messages).
  // Mode names are now shown in the header badges only; bubble has no inline label.
  const modeLabel = isUser
    ? ""
    : "";

  return (
    <div
      key={msg.id}
      className={`max-w-[chalkboard] ${bgClass} ${alignClass} scroll-mt-3 ${isUser ? "max-w-[85%] self-end ml-4" : "max-w-[88%] self-start mr-4"}`}
    >
      <div className="text-sm text-[#e5dfd5] overflow-wrap break-words whitespace-pre-line">
        {isUser ? (
          <span dangerouslySetInnerHTML={{ __html: displayContent }} />
        ) : (
          <div dangerouslySetInnerHTML={{ __html: `${modeLabel}${displayContent}` }} />
        )}
      </div>
    </div>
  );
}

// ---------- Main Component ----------
export default function PortfolioAiTwin() {
  // Persistent state from sessionStorage v3.
  // On mount, clear any stale sessionStorage so reloads start a fresh conversation.
  useEffect(() => {
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const [messages, setMessages] = useState<Message[]>([]);

  const [mode, setMode] = useState<"llm" | "grounded">("grounded");
  const [error, setError] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [showRetry, setShowRetry] = useState(false);
  const [open, setOpen] = useState(false);
  const [inputValue, setInputValue] = useState("");

  // sessionStorage v3 persist with version tag.
  useEffect(() => {
    try {
      const sessionData: SessionV3 = {
        messages,
        mode,
        version: 3,
      };
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionData));
    } catch {
      // sessionStorage may fail in some environments; ignore
    }
  }, [messages, mode]);

  const abortControllerRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const messageEndRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages.length]);

  // Initial greeting text and starter prompts.
  const INITIAL_GREETING =
    "Hi! I'm the official AI twin of Abdrezak Shemsedin — ask about my ECE & INSA Cyber Talent background, full-stack & AI projects, or digital services.";

  const STARTER_PROMPTS = [
    "What are your top full-stack & AI projects?",
    "Tell me about your ECE background",
    "Tell me about your INSA Cyber Talent background",
    "Which projects use Next.js, Supabase, or Kotlin?",
    "How can I hire or contact you?",
  ];

  // Helper: send a message with AbortController.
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
      setInputValue(""); // clear input immediately on send
      setIsStreaming(true);
      setIsTyping(true);
      setError(null); // clear any previous error on new send

      // AbortController with timeout so isStreaming never stays stuck true.
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const timeoutId = setTimeout(() => controller.abort(), 30000); // 30s timeout

      try {
        const response = await fetch("/api/ai-twin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: messagesToSend.map((m) => ({
              role: m.role,
              content: m.content,
            })),
            locale: "en",
            stream: true,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          const errorMsg = errData.error || `HTTP ${response.status} error`;
          setError(errorMsg);
          // Render error banner outside the message thread, cap state, reset streaming.
          setMessages((prev) => {
            const errorBubble: Message = {
              id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
              role: "assistant",
              content: `⚠ ${errorMsg}`,
            };
            // Keep last MAX_MESSAGES_PER_TURN messages + error bubble, then slice.
            return [
              ...prev.slice(-MAX_MESSAGES_PER_TURN),
              errorBubble,
            ].slice(-MAX_MESSAGES_PER_TURN);
          });
          setIsStreaming(false);
          setIsTyping(false);
          console.error("[ai-twin] HTTP error:", errorMsg);
          if (response.status === 429) {
            // showRetry will be handled via banner; already set state.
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
        let parsedMode: "llm" | "grounded" = "grounded";
        let finished = false;
        let sseBuffer = "";

        const commitReply = () => {
          if (finished) return;
          finished = true;
          setIsStreaming(false);
          setIsTyping(false);
          setMode(parsedMode);
          const finalText = accumulatedReply.trim();
          // Final client-side formatting pass (idempotent if the server
          // already formatted the SSE deltas).
          const content = finalText
            ? formatWebAiReply(finalText)
            : "I'm sorry, I don't have a response for that right now.";
          accumulatedReply = "";
          const newMsg: Message = {
            id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
            role: "assistant",
            content,
          };
          setMessages((prev) =>
            [...prev.slice(-MAX_MESSAGES_PER_TURN - 1), newMsg].slice(
              -MAX_MESSAGES_PER_TURN,
            ),
          );
        };

        const handleSseLine = (rawLine: string): boolean => {
          const trimmedLine = rawLine.trim();
          if (!trimmedLine || trimmedLine === ":") return false;
          if (!trimmedLine.startsWith("data:")) return false;
          const dataStr = trimmedLine.slice(5).trim();
          if (!dataStr) return false;
          if (dataStr === "[DONE]") return true;

          let parsed: Record<string, unknown> | null = null;
          try {
            parsed = JSON.parse(dataStr) as Record<string, unknown>;
          } catch {
            // Ignore malformed/SSE metadata lines instead of leaking them.
            return false;
          }
          if (!parsed || typeof parsed !== "object") return false;

          if (parsed.mode === "llm" || parsed.mode === "grounded") {
            parsedMode = parsed.mode;
            setMode(parsedMode);
          }

          const choices = parsed.choices as
            | Array<{ delta?: { content?: unknown; text?: unknown; done?: unknown } }>
            | undefined;
          const choiceDelta = choices?.[0]?.delta;
          const isDone =
            parsed.done === true ||
            parsed.finished === true ||
            choiceDelta?.done === true;
          if (isDone) return true;

          let deltaText = "";
          if (choiceDelta) {
            deltaText = String(choiceDelta.content ?? choiceDelta.text ?? "");
          } else if (parsed.delta !== undefined) {
            deltaText = String(parsed.delta);
          } else if (parsed.text !== undefined) {
            deltaText = String(parsed.text);
          } else if (parsed.token !== undefined) {
            deltaText = String(parsed.token);
          } else if (parsed.content !== undefined) {
            deltaText = String(parsed.content);
          }
          if (deltaText) accumulatedReply += deltaText;
          return false;
        };

        let streamFinished = false;
        while (!streamFinished) {
          const { done, value } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true });
          let newlineIndex = sseBuffer.indexOf("\n");
          while (newlineIndex >= 0) {
            const line = sseBuffer.slice(0, newlineIndex);
            sseBuffer = sseBuffer.slice(newlineIndex + 1);
            if (handleSseLine(line)) {
              streamFinished = true;
              break;
            }
            newlineIndex = sseBuffer.indexOf("\n");
          }
        }

        // Flush decoder + any final buffered SSE line without a trailing newline.
        sseBuffer += decoder.decode();
        if (!streamFinished && sseBuffer.trim()) {
          for (const line of sseBuffer.split("\n")) {
            if (handleSseLine(line)) {
              streamFinished = true;
              break;
            }
          }
        }

        commitReply();
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          console.error("[ai-twin] request timed out or was aborted");
        } else {
          console.error("[ai-twin] send error:", err);
        }
        // Ensure streaming state is reset even on error.
        setIsStreaming(false);
        setIsTyping(false);
      } finally {
        clearTimeout(timeoutId);
        setIsStreaming(false);
        setIsTyping(false);
      }
    },
    [messages, isStreaming],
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
      // Append user message first, then stream assistant reply into a separate id
      setMessages((prev) => [
        ...prev.slice(-MAX_MESSAGES_PER_TURN),
        newUserMsg,
      ]);
      // Start streaming; sendMessage will not overwrite the user turn
      sendMessage(prompt);
    },
    [sendMessage],
  );

  // Input handling: Enter sends, Shift+Enter inserts newline.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        const val = inputRef.current?.value.trim();
        if (val) {
          sendMessage(val);
        }
      }
      // Allow Shift+Enter to insert a literal newline without sending.
      if (e.key === "Enter" && e.shiftKey) {
        e.preventDefault();
        const input = inputRef.current;
        if (input) {
          const start = input.selectionStart ?? 0;
          const end = input.selectionEnd ?? 0;
          const text = input.value;
          input.value =
            text.slice(0, start) + "\n" + text.slice(end);
          input.selectionStart = start + 1;
          input.selectionEnd = start + 1;
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Auto-scroll message thread to bottom whenever messages change,
  // during active delta streaming (immediate), or after stream finishes
  // (using requestAnimationFrame for smooth, lag-free positioning).
  useEffect(() => {
    const container = messageEndRef.current;
    if (!container) return;

    // Non-animated auto-scroll during active delta streaming
    if (isStreaming) {
      container.scrollTop = container.scrollHeight;
      return;
    }

    // Smooth scroll after message additions or stream completion
    const handleScroll = () => {
      // Using requestAnimationFrame to avoid animation lag and ensure
      // the DOM has settled before measuring scrollHeight.
      requestAnimationFrame(() => {
        container.scrollTop = container.scrollHeight;
      });
    };

    // Scroll after each message addition
    const messageObserver = new MutationObserver(handleScroll);
    if (container.firstChild) {
      messageObserver.observe(container, { childList: true, subtree: true });
    }

    // Also scroll when streaming ends (isStreaming transitions false)
    const scrollOnStateChange = () => {
      requestAnimationFrame(() => {
        container.scrollTop = container.scrollHeight;
      });
    };

    return () => {
      messageObserver.disconnect();
    };
  }, [messages.length, isStreaming, messageEndRef.current]);

  // Click-outside and Escape-to-close behavior for the drawer
  useEffect(() => {
    let clickedOutside = false;
    const handlePointerDown = (e: PointerEvent) => {
      const drawer = drawerRef.current;
      const launcher = launcherRef.current;
      if (!drawer || !launcher) return;

      const isInsideDrawer = drawer.contains(e.target as Node);
      const isInsideLauncher = launcher.contains(e.target as Node);

      if (!isInsideDrawer && !isInsideLauncher) {
        clickedOutside = true;
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, drawerRef, launcherRef]);

  // Trigger button: hidden when drawer is open
  const showTrigger = !open;
  const triggerClass = showTrigger
    ? "fixed bottom-4 right-4 sm:right-6 z-50 flex items-center gap-2.5 rounded-full bg-emerald-600 px-4 py-2 text-sm font-medium text-stone-100 hover:bg-emerald-500 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2"
    : "hidden";

  // Drawer anchor classes with pt-3/pb-4 scroll padding.
  const drawerClass = "fixed bottom-20 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] max-w-[420px] max-h-[min(76vh,640px)] flex flex-col overflow-hidden rounded-2xl bg-zinc-950/35 backdrop-blur-xl border border-white/15 shadow-2xl pt-3 pb-4 space-y-3";

  // Render.
  return (
    <div>
      {/* Floating Trigger Button */}
{!open && (
      <button
        ref={(ref) => {
          if (ref) launcherRef.current = ref;
        }}
        className="ai-twin-launcher fixed bottom-4 right-4 sm:right-6 z-40 group min-h-11 min-w-11 appearance-none bg-transparent border-0 shadow-none transition-transform duration-150 ease-out active:bg-transparent active:border-0 active:shadow-none focus:outline-none focus-visible:outline-none"
        onClick={() => setOpen(!open)}
        aria-label="Ask Abdrezak's AI Twin"
        aria-expanded={open}
      >
        <Sparkles className="h-6 w-6 sm:h-7 sm:w-7 md:h-8 md:w-8 lg:h-9 lg:w-9 shrink-0 text-emerald-400 origin-center scale-100 transition-transform duration-200 hover:scale-125 focus-visible:scale-125 active:scale-95" aria-hidden="true" />
      </button>
    )}

      {/* Chat Drawer */}
      {open && (
        <div
          ref={(ref) => {
            if (ref) drawerRef.current = ref;
          }}
          className={drawerClass}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-twin-header"
        >
          <div className="flex items-center justify-between px-5 py-3 bg-zinc-950/25 backdrop-blur-md border-b border-white/10">
            <h2 id="ai-twin-header" className="font-semibold text-lg text-stone-200">
              Abdrezak's Twin
            </h2>
            <button
              className="rounded-lg p-2 text-stone-300 transition-colors hover:bg-white/10 hover:text-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          </div>

          {/* Header: Mode badge and Clear button */}
          <div className="px-5 py-2 flex items-center gap-2.5 bg-zinc-950/25 backdrop-blur-md border-b border-white/10">
            <span className="px-2 py-1 text-xs font-medium rounded">
              {mode === "llm" ? (
                <span className="ai-twin-mode-badge mode-llm">
                  AI Twin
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
                  Live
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
              <button
                className="text-xs text-stone-300 hover:text-stone-100 hover:underline focus:outline-none"
                onClick={clearConversation}
                aria-label="Clear conversation"
              >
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

          {/* Chat area with role="log" and aria-live="polite" */}
          <div
            className="flex-1 overflow-y-auto scroll-pt-3 py-3 scrollbar-thin scrollbar-emerald-600 dark:scrollbar-zinc-700 min-h-0 bg-transparent"
            role="log"
            aria-live="polite"
            ref={(ref) => {
              if (ref) messageEndRef.current = ref;
            }}
          >
            {/* Empty / Welcome State */}
            {messages.length === 0 && !isStreaming && (
              <div className="rounded-2xl border border-white/10 bg-transparent px-4 sm:px-5 py-4 space-y-3 text-[#e5dfd5]">
                <p className="mb-3">{INITIAL_GREETING}</p>
                <div className="flex flex-wrap gap-2.5 min-h-[120px]">
                  {STARTER_PROMPTS.map((prompt, i) => (
                    <button
                      key={i}
                      className="flex rounded-xl border border-white/10 bg-zinc-950/25 backdrop-blur-md hover:border-emerald-400/40 px-4 sm:px-5 py-2 text-sm text-emerald-400 transition-colors"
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
              <div className="px-4 pt-2 pb-4 flex flex-col space-y-3 max-w-md">
                {messages.map((msg) => renderMessage(msg, mode))}

                {/* Last user message waiting for response (streaming indicator) */}
                {isStreaming &&
                messages[messages.length - 1].role === "user" && (
                  <div className="p-4 rounded-lg bg-zinc-900/[0.92] backdrop-blur-md border border-white/[0.12] text-stone-300 text-sm max-w-[chalkboard]">
                    <p className="mb-2">Thinking…</p>
                    <div className="flex items-center gap-2.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    </div>
                  </div>
                )}

                {/* Typing indicator when not streaming */}
                {!isStreaming &&
                messages.length > 0 &&
                messages[messages.length - 1].role === "user" && (
                  <div className="p-4 rounded-lg bg-zinc-900/[0.92] backdrop-blur-md border border-white/[0.12] text-stone-300 text-sm max-w-[chalkboard]">
                    <div className="flex items-center gap-2.5">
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
                    className="p-4 rounded-lg bg-red-500/10 text-red-400 text-sm border border-red-500/20 mb-4"
                  >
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
          </div>

          {/* Streaming indicator at bottom while generating */}
          

          {/* Dismissible error banner: outside the message thread */}
          {error && (
            <div
              className="p-4 rounded-lg bg-red-500/10 backdrop-blur-md text-red-400 border border-red-500/20 mb-4 flex items-start gap-3"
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
              <div className="ml-auto flex gap-2.5">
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

          {/* Footer: Input + Send */}
          <div className="px-5 py-3 bg-zinc-950/35 backdrop-blur-md border-t border-white/15 flex gap-2.5">
            <input
              ref={(ref) => {
                if (ref) inputRef.current = ref;
              }}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  const val = inputRef.current?.value.trim();
                  if (val) {
                    sendMessage(val);
                  }
                }
                // Allow Shift+Enter to insert a newline without sending.
                if (e.key === "Enter" && e.shiftKey) {
                  e.preventDefault();
                  const input = inputRef.current;
                  if (input) {
                    const start = input.selectionStart ?? 0;
                    const end = input.selectionEnd ?? 0;
                    const text = input.value;
                    input.value =
                      text.slice(0, start) + "\n" + text.slice(end);
                    input.selectionStart = start + 1;
                    input.selectionEnd = start + 1;
                  }
                }
              }}
              value={inputValue}
              className="ai-twin-input flex-1 rounded-lg border border-white/[0.08] bg-zinc-950/35 backdrop-blur-md px-3 py-2 text-sm text-stone-200 placeholder:text-stone-400/75 transition-colors focus:outline-none focus-visible:border-white/20 focus-visible:ring-1 focus-visible:ring-white/15"
              placeholder="Type a message…"
              maxLength={MAX_CHARS}
              disabled={isStreaming}
            />
            {/* Conditional send/stop slot: streaming → Stop, idle → Send */}
            {isStreaming ? (
              <button
                onClick={() => {
                  abortControllerRef.current?.abort();
                  setIsStreaming(false);
                  setIsTyping(false);
                }}
                className="flex-shrink-0 rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-stone-100 hover:bg-red-400 transition-colors focus:outline-none focus:ring-2 focus:ring-red-400 focus:ring-offset-2"
                aria-label="Stop generating"
              >
                <StopCircle className="h-5 w-5" />
              </button>
            ) : (
              <button
                disabled={!inputValue.trim()}
                className="flex-shrink-0 rounded-lg border border-white/15 bg-zinc-900/60 px-4 py-2 text-sm font-medium text-stone-200 hover:bg-zinc-800/80 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2"
                onClick={() => {
                  const val = inputRef.current?.value.trim();
                  if (val) {
                    sendMessage(val);
                  }
                }}
                aria-label="Send message"
              >
                <Send className="h-5 w-5" />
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