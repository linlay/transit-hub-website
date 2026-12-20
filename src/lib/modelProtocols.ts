import type { BillingMode } from "./finance";

// The first mode is the initial selection for a new public tariff.
// Gemini requires an explicit "Save as free" because it has no paid Hub tariff.
export const modelProtocols: ReadonlyArray<{
  id: string;
  label: string;
  modes: readonly BillingMode[];
}> = [
  { id: "openai", label: "OpenAI", modes: ["tokens", "image", "free"] },
  { id: "anthropic", label: "Anthropic", modes: ["tokens", "image", "free"] },
  { id: "gemini", label: "Gemini", modes: ["free"] },
  { id: "dashscope_tts", label: "DashScope TTS", modes: ["characters", "free"] },
  { id: "dashscope_asr", label: "DashScope ASR", modes: ["audio_seconds", "free"] },
  { id: "minimax_tts", label: "MiniMax TTS", modes: ["characters", "free"] },
  { id: "minimax_video_v2", label: "MiniMax Video V2", modes: ["tokens", "free"] },
];

export function modelBillingModes(protocol: string, modelType?: string): readonly BillingMode[] {
  const modes = modelProtocols.find(item => item.id === protocol)?.modes ?? [];
  // Permit preconfiguration before the model is registered. Once known, only
  // image-generation routes can use an image tariff.
  return modelType && modelType !== "image-generation" ? modes.filter(mode => mode !== "image") : modes;
}
