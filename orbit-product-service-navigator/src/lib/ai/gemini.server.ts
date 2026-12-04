// Google Gemini through its OpenAI-compatible endpoint. DEVELOPMENT ONLY (decision D-30):
// the free tier may use requests to improve Google's products, so only synthetic data may go
// through it. Production uses Microsoft Foundry.

import { AiError } from "./provider";
import { OpenAICompatibleProvider } from "./openai-compatible.server";

export const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";

export type GeminiConfig = {
  apiKey: string;
  chatModel: string;
  embedModel: string;
};

export function createGeminiProvider(cfg: GeminiConfig): OpenAICompatibleProvider {
  return new OpenAICompatibleProvider({
    name: "gemini",
    baseUrl: GEMINI_BASE_URL,
    chatModel: cfg.chatModel,
    embedModel: cfg.embedModel,
    maxTokensParam: "max_tokens",
    // Free tier has low per-minute limits; wait a bit longer before giving up.
    maxRetries: 3,
    authHeaders: async () => {
      if (!cfg.apiKey) throw new AiError("not_configured", "gemini: GEMINI_API_KEY is missing");
      return { Authorization: `Bearer ${cfg.apiKey}` };
    },
  });
}
