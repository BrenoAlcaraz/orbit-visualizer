// Microsoft Foundry (Azure OpenAI v1 API). Target provider for real data.
// Endpoint examples: https://<resource>.openai.azure.com or https://<resource>.services.ai.azure.com
// `model` in each request is the deployment name.

import { AiError } from "./provider";
import { OpenAICompatibleProvider } from "./openai-compatible.server";

export type FoundryConfig = {
  endpoint: string;
  authMode: "key" | "entra";
  apiKey: string | undefined;
  chatDeployment: string;
  embedDeployment: string;
};

export function createFoundryProvider(cfg: FoundryConfig): OpenAICompatibleProvider {
  return new OpenAICompatibleProvider({
    name: "foundry",
    baseUrl: foundryBaseUrl(cfg.endpoint),
    chatModel: cfg.chatDeployment,
    embedModel: cfg.embedDeployment,
    maxTokensParam: "max_completion_tokens",
    authHeaders: async () => {
      if (cfg.authMode === "entra") {
        // Decision D-06: added once the Foundry owner confirms the method
        // (service principal or managed identity). See psrVisualizerChatBotDecisions.md S-03.
        throw new AiError("not_configured", "foundry: Entra ID auth is not implemented yet");
      }
      if (!cfg.apiKey)
        throw new AiError("not_configured", "foundry: AZURE_FOUNDRY_API_KEY is missing");
      return { "api-key": cfg.apiKey };
    },
  });
}

/** Accepts the resource root or a URL that already ends in /openai/v1. */
export function foundryBaseUrl(endpoint: string): string {
  const root = endpoint.trim().replace(/\/+$/, "");
  return /\/openai\/v1$/.test(root) ? root : `${root}/openai/v1`;
}
