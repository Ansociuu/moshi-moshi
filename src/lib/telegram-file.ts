import type { Api } from "grammy";
import type { VoiceAudioInput } from "../modules/ai/ai.provider.js";

const DEFAULT_MAX_VOICE_BYTES = 2 * 1024 * 1024; // 2 MiB ceiling (~60s Opus OGG)
const DOWNLOAD_TIMEOUT_MS = 15_000;

/**
 * Downloads a Telegram voice message (.ogg Opus) into base64 for Gemini multimodal audio input.
 * Validates size ceiling and guarantees botToken can NEVER leak via thrown fetch errors.
 */
export async function downloadTelegramVoice(params: {
  botToken: string;
  api: Api;
  fileId: string;
  durationSeconds?: number;
  maxBytes?: number;
}): Promise<VoiceAudioInput> {
  const maxBytes = params.maxBytes ?? DEFAULT_MAX_VOICE_BYTES;
  const fileInfo = await params.api.getFile(params.fileId);

  if (!fileInfo.file_path) {
    throw new Error("Telegram did not return file_path for voice message");
  }
  if (fileInfo.file_size && fileInfo.file_size > maxBytes) {
    throw new Error("Voice message exceeds maximum allowed size (2 MB)");
  }

  const downloadUrl = `https://api.telegram.org/file/bot${params.botToken}/${fileInfo.file_path}`;
  let response: Response;
  try {
    response = await fetch(downloadUrl, {
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
  } catch (err) {
    // Throw a sanitized error without raw fetch cause/URL so botToken never appears in logs
    const errName = err instanceof Error ? err.name : "NetworkError";
    throw new Error(`Telegram voice download failed (${errName})`);
  }

  if (!response.ok) {
    throw new Error(`Failed to download Telegram voice file (HTTP ${response.status})`);
  }

  const arrayBuffer = await response.arrayBuffer();
  if (arrayBuffer.byteLength === 0) {
    throw new Error("Downloaded voice file is empty");
  }
  if (arrayBuffer.byteLength > maxBytes) {
    throw new Error("Downloaded voice file exceeds 2 MB limit");
  }

  return {
    mimeType: "audio/ogg",
    base64Audio: Buffer.from(arrayBuffer).toString("base64"),
    durationSeconds: params.durationSeconds,
  };
}
