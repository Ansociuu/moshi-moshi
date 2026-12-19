export interface TtsSynthesisResult {
  audioBuffer: Buffer;
  filename: string;
}

export interface TtsProvider {
  synthesize(text: string, voice?: string): Promise<TtsSynthesisResult>;
}
