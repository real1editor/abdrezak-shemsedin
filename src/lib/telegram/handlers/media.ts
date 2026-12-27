/**
 * Voice/audio and photo/document handlers for the multimodal AI Twin.
 *
 * - Voice notes & audio: download via getFile + Telegram file endpoint, guard
 *   duration (<= 120s) and size (<= 20MB), then process directly with a
 *   multimodal model (Gemini inline audio) or transcribe (OpenAI-compatible) and
 *   answer through the grounded AI Twin.
 * - Photos & documents: pick the highest-resolution photo (or image/text
 *   document), download it, analyze it with any caption, and offer a one-tap
 *   Hire / Request Service button pre-tagged with the inferred service category.
 */

import {
  resolveAiConfig,
  transcribeAudioWithAi,
  type AiMediaAttachment,
} from "../ai-twin";
import { callTelegram, type TelegramMessage } from "../client";
import { t, type LocaleCode } from "../i18n";
import type { LeadServiceCategory } from "../session";
import {
  sendChatActionSafe,
  sendMessage,
  type HandlerTarget,
} from "../ui";
import { mainMenuKeyboard } from "../views";
import { handleAiTwinTurn } from "./ai";

export const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
export const MAX_AUDIO_DURATION_SECONDS = 120;

type MediaKind = "video" | "image" | "audio" | "text";

interface MediaDescriptor {
  kind: MediaKind;
  fileId: string;
  durationSeconds?: number;
  fileSize?: number;
  declaredMime?: string;
  fileName?: string;
  caption: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asNonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  bmp: "image/bmp",
  heic: "image/heic",
  heif: "image/heif",
};

const AUDIO_MIME_BY_EXT: Record<string, string> = {
  ogg: "audio/ogg",
  oga: "audio/ogg",
  opus: "audio/ogg",
  mp3: "audio/mp3",
  mpeg: "audio/mp3",
  mpga: "audio/mp3",
  wav: "audio/wav",
  m4a: "audio/mp4",
  aac: "audio/aac",
  flac: "audio/flac",
  aiff: "audio/aiff",
};

const TEXT_MIME_BY_EXT: Record<string, string> = {
  txt: "text/plain",
  md: "text/markdown",
  markdown: "text/markdown",
  json: "application/json",
  csv: "text/csv",
  yaml: "text/yaml",
  yml: "text/yaml",
  log: "text/plain",
  xml: "application/xml",
  html: "text/html",
  css: "text/css",
  js: "text/javascript",
  ts: "text/plain",
  tsx: "text/plain",
  jsx: "text/plain",
  py: "text/plain",
  sql: "text/plain",
};

const TEXT_FILE_EXTENSIONS = new Set(Object.keys(TEXT_MIME_BY_EXT));

function extensionOf(fileName?: string): string | undefined {
  if (!fileName) return undefined;
  const clean = fileName.split(/[?#]/)[0] ?? fileName;
  const parts = clean.split(".");
  if (parts.length < 2) return undefined;
  return parts[parts.length - 1]?.toLowerCase();
}

function inferImageMime(
  filePath: string,
  fileName: string | undefined,
  declared?: string,
): string {
  const declaredMime = declared?.split(";")[0]?.trim().toLowerCase();
  if (declaredMime && declaredMime.startsWith("image/")) return declaredMime;
  const ext = extensionOf(fileName) ?? extensionOf(filePath);
  return (ext && IMAGE_MIME_BY_EXT[ext]) || "image/jpeg";
}

function inferAudioMime(
  filePath: string,
  fileName: string | undefined,
  declared?: string,
): string {
  const declaredMime = declared?.split(";")[0]?.trim().toLowerCase();
  if (declaredMime && declaredMime.startsWith("audio/")) {
    if (declaredMime === "audio/mpeg") return "audio/mp3";
    if (declaredMime === "audio/x-wav" || declaredMime === "audio/wave") {
      return "audio/wav";
    }
    return declaredMime;
  }
  const ext = extensionOf(fileName) ?? extensionOf(filePath);
  return (ext && AUDIO_MIME_BY_EXT[ext]) || "audio/ogg";
}

function pickLargestPhoto(
  photos: unknown[],
): { fileId: string; fileSize?: number } | null {
  let best: { fileId: string; fileSize?: number; score: number } | null = null;
  for (const item of photos) {
    if (!isRecord(item)) continue;
    const fileId = asNonEmptyString(item.file_id);
    if (!fileId) continue;
    const width = asNumber(item.width) ?? 0;
    const height = asNumber(item.height) ?? 0;
    const fileSize = asNumber(item.file_size);
    const score = width * height || fileSize || 0;
    if (!best || score >= best.score) {
      best = { fileId, fileSize, score };
    }
  }
  return best ? { fileId: best.fileId, fileSize: best.fileSize } : null;
}

function resolveMediaDescriptor(message: TelegramMessage): MediaDescriptor | null {
  const raw = message as Record<string, unknown>;
  const caption =
    typeof raw.caption === "string" ? raw.caption.trim().slice(0, 2000) : "";

  const voice = isRecord(raw.voice) ? raw.voice : undefined;
  const audio = isRecord(raw.audio) ? raw.audio : undefined;
  const audioLike = voice ?? audio;
  if (audioLike) {
    const fileId = asNonEmptyString(audioLike.file_id);
    if (!fileId) return null;
    return {
      kind: "audio",
      fileId,
      durationSeconds: asNumber(audioLike.duration),
      fileSize: asNumber(audioLike.file_size),
      declaredMime: asNonEmptyString(audioLike.mime_type),
      fileName: asNonEmptyString(audioLike.file_name),
      caption,
    };
  }

  if (Array.isArray(raw.photo) && raw.photo.length > 0) {
    const best = pickLargestPhoto(raw.photo);
    if (!best) return null;
    return {
      kind: "image",
      fileId: best.fileId,
      fileSize: best.fileSize,
      caption,
    };
  }

  const document = isRecord(raw.document) ? raw.document : undefined;
  if (document) {
    const fileId = asNonEmptyString(document.file_id);
    if (!fileId) return null;
    const fileName = asNonEmptyString(document.file_name);
    const declaredMime = asNonEmptyString(document.mime_type);
    const fileSize = asNumber(document.file_size);
    const ext = extensionOf(fileName);
    const isImage =
      declaredMime?.toLowerCase().startsWith("image/") ||
      (ext !== undefined && ext in IMAGE_MIME_BY_EXT);
    const isText =
      declaredMime?.toLowerCase().startsWith("text/") ||
      declaredMime?.toLowerCase() === "application/json" ||
      declaredMime?.toLowerCase() === "application/xml" ||
      (ext !== undefined && TEXT_FILE_EXTENSIONS.has(ext));

    if (isImage) {
      return {
        kind: "image",
        fileId,
        fileSize,
        declaredMime,
        fileName,
        caption,
      };
    }
    if (isText) {
      return {
        kind: "text",
        fileId,
        fileSize,
        declaredMime,
        fileName,
        caption,
      };
    }
    return {
      kind: "video",
      fileId,
      fileSize,
      declaredMime,
      fileName,
      caption,
    };
  }

  return null;
}

class MediaLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MediaLimitError";
  }
}

export async function downloadTelegramFile(
  fileId: string,
  knownSize?: number,
): Promise<{ bytes: Uint8Array; filePath: string }> {
  if (typeof knownSize === "number" && knownSize > MAX_MEDIA_BYTES) {
    throw new MediaLimitError("File exceeds 20 MB limit.");
  }
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not configured.");

  const file = await callTelegram("getFile", { file_id: fileId });
  if (
    typeof file.file_size === "number" &&
    file.file_size > MAX_MEDIA_BYTES
  ) {
    throw new MediaLimitError("File exceeds 20 MB limit.");
  }
  if (!file.file_path) {
    throw new Error("Telegram did not return a file_path for the attachment.");
  }
  const filePath = file.file_path.replace(/^\/+/, "");
  const response = await fetch(
    `https://api.telegram.org/file/bot${token}/${filePath}`,
    { cache: "no-store" },
  );
  if (!response.ok) {
    throw new Error(`Telegram file download failed (${response.status}).`);
  }
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength > MAX_MEDIA_BYTES) {
    throw new MediaLimitError("File exceeds 20 MB limit.");
  }
  return { bytes: new Uint8Array(buffer), filePath };
}

export function inferLeadCategory(
  text: string,
  kind: MediaKind,
): LeadServiceCategory {
  const haystack = text.toLowerCase();
  if (/(video|edit|motion|creative|reel|youtube|short|design|poster|graphic|thumbnail|animation)/.test(haystack)) {
    return "creative";
  }
  if (/(network|cisco|router|switch|server|infra|lan|wan|system admin|cable|bpc|topology)/.test(haystack)) {
    return "network";
  }
  if (/(\bai\b|bot|automation|agent|llm|chatbot|machine learning|ml|data|annotation|\bqa\b|test)/.test(haystack)) {
    return "ai";
  }
  if (/(web|website|site|mini app|app|next|react|full.?stack|frontend|backend|saas|dashboard|api)/.test(haystack)) {
    return "web";
  }
  if (kind === "audio") return "ai";
  if (kind === "image" || kind === "text") return "web";
  return "other";
}

export async function handleMediaMessage(
  message: TelegramMessage,
  target: HandlerTarget,
  locale: LocaleCode,
): Promise<boolean> {
  const descriptor = resolveMediaDescriptor(message);
  if (!descriptor) return false;

  const copy = t(locale);
  // Immediately show typing while downloading/analyzing the attachment.
  await sendChatActionSafe(target, "typing");

  if (descriptor.kind === "video") {
    await sendMessage(target, copy.ai.mediaUnsupported, mainMenuKeyboard(locale));
    return true;
  }

  if (
    descriptor.kind === "audio" &&
    typeof descriptor.durationSeconds === "number" &&
    descriptor.durationSeconds > MAX_AUDIO_DURATION_SECONDS
  ) {
    await sendMessage(target, copy.ai.voiceTooLong, mainMenuKeyboard(locale));
    return true;
  }

  if (
    typeof descriptor.fileSize === "number" &&
    descriptor.fileSize > MAX_MEDIA_BYTES
  ) {
    await sendMessage(target, copy.ai.fileTooLarge, mainMenuKeyboard(locale));
    return true;
  }

  const config = resolveAiConfig();
  if (!config) {
    await sendMessage(target, copy.ai.unavailable, mainMenuKeyboard(locale));
    return true;
  }

  try {
    const { bytes, filePath } = await downloadTelegramFile(
      descriptor.fileId,
      descriptor.fileSize,
    );

    if (descriptor.kind === "audio") {
      const mimeType = inferAudioMime(
        filePath,
        descriptor.fileName,
        descriptor.declaredMime,
      );
      const dataBase64 = Buffer.from(bytes).toString("base64");
      const fileName = descriptor.fileName || `voice-note.${extensionOf(filePath) ?? "ogg"}`;

      if (config.provider === "openai") {
        const transcript = await transcribeAudioWithAi(config, {
          dataBase64,
          mimeType,
          fileName,
        });
        if (!transcript) {
          throw new Error("Audio transcription returned empty text.");
        }
        const captionNote = descriptor.caption
          ? `\nCaption from the visitor: ${descriptor.caption}`
          : "";
        await handleAiTwinTurn({
          target,
          locale,
          userMessage: [
            "[The visitor sent a voice note. Its transcription is below. Answer the spoken request as Abdrezak's official AI twin using only the portfolio knowledge snapshot.]",
            `Voice transcription: ${transcript}${captionNote}`,
            `Reply in the visitor's language (${locale}).`,
          ].join("\n\n"),
          historyText: `[Voice note] ${transcript}`,
          forceHire: true,
          leadCategory: inferLeadCategory(
            `${transcript} ${descriptor.caption}`,
            "audio",
          ),
        });
      } else {
        const attachment: AiMediaAttachment = {
          kind: "audio",
          mimeType,
          dataBase64,
          fileName,
        };
        await handleAiTwinTurn({
          target,
          locale,
          userMessage: [
            "[The visitor sent a voice note. Listen to the attached audio and answer the spoken question as Abdrezak's official AI twin using only the portfolio knowledge snapshot. The speaker may use English, Amharic, Arabic, or Chinese.]",
            descriptor.caption
              ? `Caption from the visitor: ${descriptor.caption}`
              : "No caption was provided.",
            `Reply in the visitor's language (${locale}).`,
          ].join("\n\n"),
          historyText: `[Voice note${descriptor.caption ? `: ${descriptor.caption}` : ""}]`,
          attachment,
          forceHire: true,
          leadCategory: inferLeadCategory(descriptor.caption, "audio"),
        });
      }
      return true;
    }

    if (descriptor.kind === "text") {
      const decoded = new TextDecoder("utf-8", { fatal: false })
        .decode(bytes)
        .replace(/\u0000/g, "")
        .slice(0, 20_000);
      const fileName = descriptor.fileName || filePath.split("/").pop() || "document.txt";
      const mimeType = descriptor.declaredMime || "text/plain";
      const attachment: AiMediaAttachment = {
        kind: "text",
        mimeType,
        text: decoded,
        fileName,
      };
      await handleAiTwinTurn({
        target,
        locale,
        userMessage: [
          `[The visitor attached a document named "${fileName}"${descriptor.caption ? ` with caption: "${descriptor.caption}"` : ""}. Read it, summarize what matters, explain specifically how Abdrezak's skills and digital services apply, and recommend the best-fitting service category (web, ai, network, creative, or other).]`,
          `Reply in the visitor's language (${locale}).`,
        ].join("\n\n"),
        historyText: `[Document${descriptor.caption ? `: ${descriptor.caption}` : ""}]`,
        attachment,
        forceHire: true,
        leadCategory: inferLeadCategory(
          `${descriptor.caption} ${fileName}`,
          "text",
        ),
      });
      return true;
    }

    // Image attachment (photo or image document).
    const mimeType = inferImageMime(
      filePath,
      descriptor.fileName,
      descriptor.declaredMime,
    );
    const dataBase64 = Buffer.from(bytes).toString("base64");
    const fileName = descriptor.fileName || filePath.split("/").pop() || "image.jpg";
    const attachment: AiMediaAttachment = {
      kind: "image",
      mimeType,
      dataBase64,
      fileName,
    };
    const captionLine = descriptor.caption
      ? `Caption from the visitor: "${descriptor.caption}".`
      : "No caption was provided.";
    await handleAiTwinTurn({
      target,
      locale,
      userMessage: [
        "[The visitor attached an image/screenshot/diagram. Analyze what is shown and explain concretely how Abdrezak's skills and digital services apply. Recommend the best-fitting service category (web, ai, network, creative, or other) and suggest next steps.]",
        captionLine,
        `Reply in the visitor's language (${locale}).`,
      ].join("\n\n"),
      historyText: `[Image attached${descriptor.caption ? `: ${descriptor.caption}` : ""}]`,
      attachment,
      forceHire: true,
      leadCategory: inferLeadCategory(descriptor.caption, "image"),
    });
    return true;
  } catch (error) {
    if (error instanceof MediaLimitError) {
      await sendMessage(target, copy.ai.fileTooLarge, mainMenuKeyboard(locale));
      return true;
    }
    console.error(
      "[telegram] media processing failed:",
      error instanceof Error ? error.message : error,
    );
    await sendMessage(target, copy.ai.mediaFailed, mainMenuKeyboard(locale));
    return true;
  }
}
