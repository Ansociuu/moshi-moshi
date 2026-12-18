import { Constants, EdgeTTS } from "@andresaya/edge-tts";
import type { TtsProvider, TtsSynthesisResult } from "./tts.provider.js";

export class EdgeTtsProvider implements TtsProvider {
  constructor(private readonly defaultVoice: string = "ja-JP-NanamiNeural") {}

  async synthesize(text: string, voice?: string): Promise<TtsSynthesisResult> {
    const cleanText = text.trim();
    if (!cleanText) {
      throw new Error("Cannot synthesize empty TTS text");
    }

    const tts = new EdgeTTS();
    const result = await tts.generate(cleanText, voice ?? this.defaultVoice, {
      outputFormat: Constants.OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3,
    });

    if (!result.audio || result.audio.length === 0) {
      throw new Error("Edge TTS returned empty audio buffer");
    }

    return {
      audioBuffer: result.audio,
      filename: "moshi_moshi.mp3",
    };
  }
}
