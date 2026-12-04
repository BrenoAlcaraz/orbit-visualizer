// Single place that picks the AI provider from environment variables.
// AI_PROVIDER=foundry (default, real data) | gemini (development with synthetic data only).

import { AiError, type ChatProvider } from "./provider";
import { createFoundryProvider } from "./foundry.server";
import { createGeminiProvider } from "./gemini.server";

export * from "./provider";

type Env = Record<string, string | undefined>;

let cached: { signature: string; provider: ChatProvider } | null = null;

export function getProvider(env: Env = process.env): ChatProvider {
  const signature = PROVIDER_VARS.map((k) => `${k}=${env[k] ?? ""}`).join("\n");
  if (cached?.signature === signature) return cached.provider;
  const provider = createProvider(env);
  cached = { signature, provider };
  return provider;
}

export function createProvider(env: Env): ChatProvider {
  const kind = (env["AI_PROVIDER"] ?? "foundry").trim().toLowerCase();

  if (kind === "foundry") {
    const authMode = (env["AZURE_FOUNDRY_AUTH_MODE"] ?? "key").trim().toLowerCase();
    if (authMode !== "key" && authMode !== "entra") {
      throw new AiError("not_configured", `AZURE_FOUNDRY_AUTH_MODE must be "key" or "entra"`);
    }
    requireVars(env, [
      "AZURE_FOUNDRY_ENDPOINT",
      "AZURE_FOUNDRY_CHAT_DEPLOYMENT",
      "AZURE_FOUNDRY_EMBED_DEPLOYMENT",
      ...(authMode === "key" ? ["AZURE_FOUNDRY_API_KEY"] : []),
    ]);
    return createFoundryProvider({
      endpoint: env["AZURE_FOUNDRY_ENDPOINT"]!,
      authMode,
      apiKey: env["AZURE_FOUNDRY_API_KEY"],
      chatDeployment: env["AZURE_FOUNDRY_CHAT_DEPLOYMENT"]!,
      embedDeployment: env["AZURE_FOUNDRY_EMBED_DEPLOYMENT"]!,
    });
  }

  if (kind === "gemini") {
    requireVars(env, ["GEMINI_API_KEY", "GEMINI_CHAT_MODEL", "GEMINI_EMBED_MODEL"]);
    return createGeminiProvider({
      apiKey: env["GEMINI_API_KEY"]!,
      chatModel: env["GEMINI_CHAT_MODEL"]!,
      embedModel: env["GEMINI_EMBED_MODEL"]!,
    });
  }

  throw new AiError("not_configured", `AI_PROVIDER must be "foundry" or "gemini", got "${kind}"`);
}

const PROVIDER_VARS = [
  "AI_PROVIDER",
  "AZURE_FOUNDRY_ENDPOINT",
  "AZURE_FOUNDRY_AUTH_MODE",
  "AZURE_FOUNDRY_API_KEY",
  "AZURE_FOUNDRY_CHAT_DEPLOYMENT",
  "AZURE_FOUNDRY_EMBED_DEPLOYMENT",
  "GEMINI_API_KEY",
  "GEMINI_CHAT_MODEL",
  "GEMINI_EMBED_MODEL",
];

function requireVars(env: Env, names: string[]): void {
  const missing = names.filter((n) => !env[n]?.trim());
  if (missing.length) {
    throw new AiError("not_configured", `Missing environment variables: ${missing.join(", ")}`);
  }
}
