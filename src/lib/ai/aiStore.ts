/**
 * AutoXcloser — Universal AI Provider & Agent Engine
 *
 * Supports:
 * 1. LM Studio (Bionic) Local Server (Auto-discovers ports 1235, 1234, etc.)
 * 2. Ollama (Local Desktop)
 * 3. Google Gemini API (AI Studio — Gemini 4 & 3 latest models only)
 * 4. OpenRouter.ai (Universal model gateway with live model catalog fetch)
 * 5. OpenAI API (GPT-4o, o3-mini, GPT-4.1)
 * 6. Anthropic Claude API
 * 7. Custom OpenAI-Compatible Provider (Groq, Together, DeepSeek, vLLM)
 */

import type {
  AISettings,
  AIModelInfo,
  ProposalDraftRequest,
  ExpenseCategorizationResult,
  AIProvider,
} from "./types";
import {
  validateEndpointUrl,
  sanitizeErrorMessage,
  wrapPromptWithDefenses,
} from "./security";
import {
  desktopVaultGet,
  desktopVaultSet,
  isTauriDesktop,
  secureHttpFetch,
} from "../secureBridge";

const STORAGE_KEY = "axc_ai_settings";
const VAULT_AI_SECRETS_KEY = "axc_ai_secrets";

export interface LatestGeminiModel {
  id: string;
  label: string;
  tier: "Frontier" | "Balanced" | "Fast" | "Preview";
  description: string;
}

export const LATEST_GEMINI_MODELS: LatestGeminiModel[] = [
  { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash", tier: "Fast", description: "Fast, recommended default for agent tasks" },
  { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash", tier: "Fast", description: "High-speed next-gen multimodal flash" },
  { id: "gemini-4-carbon", label: "Gemini 4 Carbon", tier: "Frontier", description: "Strongest reasoning model for complex workflows" },
  { id: "gemini-4-neon", label: "Gemini 4 Neon", tier: "Frontier", description: "Frontier intelligence with fast task completion" },
  { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen", tier: "Balanced", description: "Versatile multimodal reasoning & analysis" },
  { id: "gemini-4-argon", label: "Gemini 4 Argon", tier: "Fast", description: "Ultra-low latency frontier efficiency" },
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", tier: "Fast", description: "Cost-efficient high-throughput tasks" },
  { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite", tier: "Fast", description: "Lightweight structured extraction" },
  { id: "gemini-3.1-pro-preview", label: "Gemini 3.1 Pro Preview", tier: "Preview", description: "Complex coding & financial synthesis preview" },
  { id: "gemini-3-flash-preview", label: "Gemini 3 Flash Preview", tier: "Preview", description: "Preview flash generation" },
  { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite", tier: "Fast", description: "Ultra-economical fallback model" },
];

const SHUTDOWN_GEMINI_MODELS = new Set([
  "gemini-2.0-flash",
  "gemini-2.0-flash-lite",
  "gemini-3.1-flash-lite-preview",
  "gemini-3-pro-preview",
  "gemini-2.5-flash",
  "gemini-2.5-pro",
  "gemini-1.5-flash",
  "gemini-1.5-pro",
]);

function normalizeGeminiModel(model?: string): string {
  const m = (model || "").trim();
  if (!m || SHUTDOWN_GEMINI_MODELS.has(m)) {
    return "gemini-3.6-flash";
  }
  return m;
}

interface AISecretsPayload {
  ollamaCloudKey: string;
  geminiKey: string;
  openrouterKey: string;
  openaiKey: string;
  claudeKey: string;
  customKey: string;
}

let cachedSecrets: AISecretsPayload = {
  ollamaCloudKey: "",
  geminiKey: "",
  openrouterKey: "",
  openaiKey: "",
  claudeKey: "",
  customKey: "",
};
let secretsHydrated = false;

export const DEFAULT_AI_SETTINGS: AISettings = {
  activeProvider: "lmstudio",
  lmstudio: {
    endpoint: "http://localhost:1235/v1",
    activeModel: "",
    autoFetchOnLoad: true,
    temperature: 0.7,
    maxTokens: 2048,
  },
  ollama: {
    endpoint: "http://127.0.0.1:11434",
    activeModel: "llama3.2",
  },
  ollamaCloud: {
    endpoint: "https://ollama.com/api",
    apiKey: "",
    model: "gemma4:31b",
  },
  gemini: {
    apiKey: "",
    model: "gemini-3.6-flash",
  },
  openrouter: {
    apiKey: "",
    model: "anthropic/claude-sonnet-4",
  },
  openai: {
    apiKey: "",
    model: "gpt-4.1",
  },
  claude: {
    apiKey: "",
    model: "claude-sonnet-4-20250514",
  },
  customOpenai: {
    providerName: "Groq / Together / DeepSeek",
    baseUrl: "https://api.groq.com/openai/v1",
    apiKey: "",
    model: "llama-3.3-70b-versatile",
  },
};

function mergeAISettings(parsed: any): AISettings {
  const geminiRaw = parsed?.gemini || {};
  return {
    activeProvider: parsed?.activeProvider || DEFAULT_AI_SETTINGS.activeProvider,
    lmstudio: { ...DEFAULT_AI_SETTINGS.lmstudio, ...(parsed?.lmstudio || {}) },
    ollama: { ...DEFAULT_AI_SETTINGS.ollama, ...(parsed?.ollama || {}) },
    ollamaCloud: {
      ...DEFAULT_AI_SETTINGS.ollamaCloud,
      ...(parsed?.ollamaCloud || {}),
      apiKey: parsed?.ollamaCloud?.apiKey || cachedSecrets.ollamaCloudKey,
    },
    gemini: {
      ...DEFAULT_AI_SETTINGS.gemini,
      ...geminiRaw,
      model: normalizeGeminiModel(geminiRaw?.model),
      apiKey: geminiRaw?.apiKey || cachedSecrets.geminiKey,
    },
    openrouter: {
      ...DEFAULT_AI_SETTINGS.openrouter,
      ...(parsed?.openrouter || {}),
      apiKey: parsed?.openrouter?.apiKey || cachedSecrets.openrouterKey,
    },
    openai: {
      ...DEFAULT_AI_SETTINGS.openai,
      ...(parsed?.openai || {}),
      apiKey: parsed?.openai?.apiKey || cachedSecrets.openaiKey,
    },
    claude: {
      ...DEFAULT_AI_SETTINGS.claude,
      ...(parsed?.claude || {}),
      apiKey: parsed?.claude?.apiKey || cachedSecrets.claudeKey,
    },
    customOpenai: {
      ...DEFAULT_AI_SETTINGS.customOpenai,
      ...(parsed?.customOpenai || {}),
      apiKey: parsed?.customOpenai?.apiKey || cachedSecrets.customKey,
    },
  };
}

export async function hydrateAISecrets(): Promise<AISettings> {
  if (isTauriDesktop() && !secretsHydrated) {
    try {
      const vaultRaw = await desktopVaultGet(VAULT_AI_SECRETS_KEY);
      if (vaultRaw) {
        const parsedSecrets = JSON.parse(vaultRaw);
        cachedSecrets = {
          ollamaCloudKey: String(parsedSecrets?.ollamaCloudKey || ""),
          geminiKey: String(parsedSecrets?.geminiKey || ""),
          openrouterKey: String(parsedSecrets?.openrouterKey || ""),
          openaiKey: String(parsedSecrets?.openaiKey || ""),
          claudeKey: String(parsedSecrets?.claudeKey || ""),
          customKey: String(parsedSecrets?.customKey || ""),
        };
      }
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const hadPlaintext = Boolean(
          parsed?.ollamaCloud?.apiKey ||
            parsed?.gemini?.apiKey ||
            parsed?.openrouter?.apiKey ||
            parsed?.openai?.apiKey ||
            parsed?.claude?.apiKey ||
            parsed?.customOpenai?.apiKey
        );
        if (hadPlaintext) {
          cachedSecrets = {
            ollamaCloudKey: parsed?.ollamaCloud?.apiKey || cachedSecrets.ollamaCloudKey,
            geminiKey: parsed?.gemini?.apiKey || cachedSecrets.geminiKey,
            openrouterKey: parsed?.openrouter?.apiKey || cachedSecrets.openrouterKey,
            openaiKey: parsed?.openai?.apiKey || cachedSecrets.openaiKey,
            claudeKey: parsed?.claude?.apiKey || cachedSecrets.claudeKey,
            customKey: parsed?.customOpenai?.apiKey || cachedSecrets.customKey,
          };
          await desktopVaultSet(VAULT_AI_SECRETS_KEY, JSON.stringify(cachedSecrets));
          const merged = mergeAISettings(parsed);
          saveAISettings(merged);
        }
      }
      secretsHydrated = true;
    } catch {
      // Non-fatal fallback
    }
  }
  return getAISettings();
}

export function getAISettings(): AISettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return mergeAISettings({});
    }
    const parsed = JSON.parse(raw);
    return mergeAISettings(parsed);
  } catch {
    return mergeAISettings({});
  }
}

export function saveAISettings(settings: AISettings): void {
  try {
    const normalized: AISettings = {
      ...settings,
      gemini: {
        ...settings.gemini,
        model: normalizeGeminiModel(settings.gemini.model),
      },
    };
    cachedSecrets = {
      ollamaCloudKey: normalized.ollamaCloud.apiKey || "",
      geminiKey: normalized.gemini.apiKey || "",
      openrouterKey: normalized.openrouter.apiKey || "",
      openaiKey: normalized.openai.apiKey || "",
      claudeKey: normalized.claude.apiKey || "",
      customKey: normalized.customOpenai.apiKey || "",
    };

    if (isTauriDesktop()) {
      void desktopVaultSet(VAULT_AI_SECRETS_KEY, JSON.stringify(cachedSecrets));
      const sanitizedForStorage: AISettings = {
        ...normalized,
        ollamaCloud: { ...normalized.ollamaCloud, apiKey: "" },
        gemini: { ...normalized.gemini, apiKey: "" },
        openrouter: { ...normalized.openrouter, apiKey: "" },
        openai: { ...normalized.openai, apiKey: "" },
        claude: { ...normalized.claude, apiKey: "" },
        customOpenai: { ...normalized.customOpenai, apiKey: "" },
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizedForStorage));
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("axc:ai-changed", { detail: normalized }));
    }
  } catch (err) {
    console.error("Failed to persist AI settings:", sanitizeErrorMessage(String(err)));
  }
}

export async function autoDetectLocalLMStudioPort(): Promise<{
  found: boolean;
  activeEndpoint?: string;
  models?: AIModelInfo[];
  latencyMs?: number;
}> {
  const candidatePorts = [1235, 1234, 11434, 8080];

  for (const port of candidatePorts) {
    const url = `http://localhost:${port}/v1`;
    try {
      const res = await testLMStudioConnection(url);
      if (res.ok) {
        const settings = getAISettings();
        settings.lmstudio.endpoint = url;
        if (res.models.length > 0 && !settings.lmstudio.activeModel) {
          settings.lmstudio.activeModel = res.models[0].id;
        }
        saveAISettings(settings);

        return {
          found: true,
          activeEndpoint: url,
          models: res.models,
          latencyMs: res.latencyMs,
        };
      }
    } catch {
      // continue scanning
    }
  }

  return { found: false };
}

export async function testLMStudioConnection(customEndpoint?: string): Promise<{
  ok: boolean;
  latencyMs: number;
  models: AIModelInfo[];
  activeModelLoaded?: string;
  error?: string;
}> {
  const settings = getAISettings();
  const rawTarget = customEndpoint || settings.lmstudio.endpoint;

  const validation = validateEndpointUrl(rawTarget, true);
  if (!validation.valid || !validation.normalizedUrl) {
    return { ok: false, latencyMs: 0, models: [], error: validation.error };
  }

  let base = validation.normalizedUrl;
  if (!base.endsWith("/v1")) {
    base = `${base}/v1`;
  }

  const url = `${base}/models`;
  const startTime = performance.now();

  try {
    const res = await secureHttpFetch(url, {
      method: "GET",
      headers: { "Content-Type": "application/json" },
      allowLoopbackHttp: true,
      timeoutMs: 4000,
    });

    const latencyMs = Math.round(performance.now() - startTime);

    if (!res.ok) {
      return {
        ok: false,
        latencyMs,
        models: [],
        error: sanitizeErrorMessage(`LM Studio responded with HTTP ${res.status}`),
      };
    }

    const data = JSON.parse(res.body);
    const rawModels: any[] = Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data)
      ? data
      : [];

    const models: AIModelInfo[] = rawModels.map((m) => {
      const id = typeof m === "string" ? m : m.id || m.name || "local-model";
      return {
        id,
        name: formatModelName(id),
        provider: "lmstudio",
        size: m.size || undefined,
        isLoaded: Boolean(m.is_loaded || m.loaded),
      };
    });

    let activeModel = settings.lmstudio.activeModel;
    if (!activeModel && models.length > 0) {
      activeModel = models[0].id;
      settings.lmstudio.activeModel = activeModel;
      saveAISettings(settings);
    }

    return { ok: true, latencyMs, models, activeModelLoaded: activeModel };
  } catch (err: any) {
    const latencyMs = Math.round(performance.now() - startTime);
    let errMsg = err.message || "Failed to reach LM Studio server.";
    if (err.name === "AbortError") {
      errMsg = "Connection timed out after 4 seconds.";
    }
    return { ok: false, latencyMs, models: [], error: sanitizeErrorMessage(errMsg) };
  }
}

export async function fetchOllamaModels(customEndpoint?: string): Promise<{
  ok: boolean;
  endpoint?: string;
  models: AIModelInfo[];
  error?: string;
}> {
  const settings = getAISettings();
  const validation = validateEndpointUrl(customEndpoint || settings.ollama.endpoint, true);
  if (!validation.valid || !validation.normalizedUrl) {
    return { ok: false, models: [], error: validation.error };
  }
  try {
    const res = await secureHttpFetch(`${validation.normalizedUrl}/api/tags`, {
      method: "GET",
      headers: { "Content-Type": "application/json" },
      allowLoopbackHttp: true,
      timeoutMs: 3500,
    });
    if (!res.ok) {
      return { ok: false, models: [], error: `Ollama returned HTTP ${res.status}` };
    }
    const json = JSON.parse(res.body);
    const list: any[] = Array.isArray(json?.models) ? json.models : [];
    const models: AIModelInfo[] = list.map((m) => ({
      id: m.name || m.model || "llama3.2",
      name: formatModelName(m.name || m.model || "llama3.2"),
      provider: "ollama",
      size: m.size ? `${(m.size / 1e9).toFixed(1)} GB` : undefined,
    }));
    return { ok: true, endpoint: validation.normalizedUrl, models };
  } catch (err: any) {
    return { ok: false, models: [], error: sanitizeErrorMessage(err.message || "Ollama unreachable") };
  }
}

export async function autoDetectOllamaLocal(): Promise<{
  found: boolean;
  endpoint?: string;
  models: AIModelInfo[];
}> {
  const settings = getAISettings();
  const candidates = Array.from(
    new Set([settings.ollama.endpoint, "http://127.0.0.1:11434", "http://localhost:11434"])
  );
  for (const ep of candidates) {
    const probe = await fetchOllamaModels(ep);
    if (probe.ok) {
      const updated = { ...settings };
      updated.ollama.endpoint = probe.endpoint || ep;
      if (probe.models.length > 0 && !probe.models.some((m) => m.id === updated.ollama.activeModel)) {
        updated.ollama.activeModel = probe.models[0].id;
      }
      saveAISettings(updated);
      return { found: true, endpoint: updated.ollama.endpoint, models: probe.models };
    }
  }
  return { found: false, models: [] };
}

export async function fetchOllamaCloudModels(customApiKey?: string): Promise<{
  ok: boolean;
  models: AIModelInfo[];
  error?: string;
}> {
  const settings = await hydrateAISecrets();
  const apiKey = customApiKey ?? settings.ollamaCloud.apiKey;
  const base = (settings.ollamaCloud.endpoint || "https://ollama.com/api").replace(/\/$/, "");
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;

    const res = await secureHttpFetch(`${base}/tags`, {
      method: "GET",
      headers,
      timeoutMs: 6000,
    });
    if (!res.ok) {
      return { ok: false, models: [], error: `Ollama Cloud returned HTTP ${res.status}` };
    }
    const json = JSON.parse(res.body);
    const list: any[] = Array.isArray(json?.models) ? json.models : [];
    const models: AIModelInfo[] = list.map((m) => ({
      id: m.name || m.model,
      name: formatModelName(m.name || m.model),
      provider: "ollama_cloud",
    }));
    return { ok: true, models };
  } catch (err: any) {
    return { ok: false, models: [], error: sanitizeErrorMessage(err.message || "Ollama Cloud unreachable") };
  }
}

export async function fetchOpenRouterModels(customApiKey?: string): Promise<{
  ok: boolean;
  models: AIModelInfo[];
  error?: string;
}> {
  const settings = await hydrateAISecrets();
  const apiKey = customApiKey ?? settings.openrouter.apiKey;
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;

    const res = await secureHttpFetch("https://openrouter.ai/api/v1/models", {
      method: "GET",
      headers,
      timeoutMs: 6000,
    });
    if (!res.ok) {
      return { ok: false, models: [], error: `OpenRouter returned HTTP ${res.status}` };
    }
    const json = JSON.parse(res.body);
    const list: any[] = Array.isArray(json?.data) ? json.data : [];
    const models: AIModelInfo[] = list.slice(0, 80).map((m) => ({
      id: m.id,
      name: m.name || m.id,
      provider: "openrouter",
    }));
    return { ok: true, models };
  } catch (err: any) {
    return { ok: false, models: [], error: sanitizeErrorMessage(err.message || "OpenRouter unreachable") };
  }
}

function formatModelName(id: string): string {
  const clean = id.split("/").pop() || id;
  return clean.replace(/\.gguf$/i, "").replace(/[-_]/g, " ");
}

function extractChatText(choiceMessage: any): string {
  if (!choiceMessage) return "";
  if (typeof choiceMessage.content === "string" && choiceMessage.content.trim()) {
    return choiceMessage.content;
  }
  if (Array.isArray(choiceMessage.content)) {
    return choiceMessage.content
      .map((part: any) => (typeof part === "string" ? part : part?.text || ""))
      .join("\n")
      .trim();
  }
  if (typeof choiceMessage.reasoning_content === "string" && choiceMessage.reasoning_content.trim()) {
    return choiceMessage.reasoning_content;
  }
  return "";
}

export async function generateWithAI(
  prompt: string,
  systemPrompt?: string,
  override?: { provider?: AIProvider; model?: string }
): Promise<{ text: string; modelUsed: string; provider: AIProvider }> {
  const settings = await hydrateAISecrets();
  const provider = override?.provider || settings.activeProvider;

  // 1. LM Studio Local Desktop
  if (provider === "lmstudio") {
    const validation = validateEndpointUrl(settings.lmstudio.endpoint, true);
    if (!validation.valid || !validation.normalizedUrl) {
      throw new Error(validation.error || "Invalid LM Studio loopback URL.");
    }
    let base = validation.normalizedUrl;
    if (!base.endsWith("/v1")) {
      base = `${base}/v1`;
    }

    let modelToUse = (override?.model || settings.lmstudio.activeModel || "").trim();
    if (!modelToUse) {
      // Try auto-discovering active loaded model on the fly
      const probe = await testLMStudioConnection(base);
      if (probe.ok && probe.models.length > 0) {
        modelToUse = probe.models[0].id;
      }
    }
    const url = `${base}/chat/completions`;

    try {
      const res = await secureHttpFetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        allowLoopbackHttp: true,
        timeoutMs: 60000,
        body: JSON.stringify({
          ...(modelToUse ? { model: modelToUse } : {}),
          messages: [
            {
              role: "system",
              content:
                systemPrompt ||
                "You are AutoXcloser AI, an elite autonomous agent specializing in CRM client conversion, SOW drafting, and Accounting Prime double-entry bookkeeping.",
            },
            { role: "user", content: prompt },
          ],
          temperature: settings.lmstudio.temperature ?? 0.7,
          max_tokens: settings.lmstudio.maxTokens || 2048,
        }),
      });

      if (!res.ok) {
        throw new Error(`LM Studio Server Error (${res.status}): ${sanitizeErrorMessage(res.body)}`);
      }

      const json = JSON.parse(res.body);
      const content = extractChatText(json.choices?.[0]?.message) || json.choices?.[0]?.text || "";
      if (!content) {
        throw new Error("LM Studio returned an empty response. Ensure a chat/instruct model is loaded.");
      }

      return {
        text: content,
        modelUsed: modelToUse || json.model || "LM Studio Local Model",
        provider: "lmstudio",
      };
    } catch (err: any) {
      if (err.message?.includes("Failed to fetch") || err.name === "TypeError") {
        throw new Error(
          sanitizeErrorMessage(
            `Cannot connect to LM Studio at ${base}. Make sure LM Studio Developer Server is ON.`
          )
        );
      }
      throw new Error(sanitizeErrorMessage(err.message));
    }
  }

  // 2. Google Gemini API (AI Studio) — Latest Gemini 4 & 3 Models
  if (provider === "gemini") {
    if (!settings.gemini.apiKey) {
      throw new Error("Google Gemini API Key is missing. Configure it in Model Providers.");
    }
    const model = normalizeGeminiModel(override?.model || settings.gemini.model);
    if (!/^[a-zA-Z0-9._-]+$/.test(model)) {
      throw new Error("Invalid Gemini model identifier.");
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    try {
      const res = await secureHttpFetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": settings.gemini.apiKey,
        },
        timeoutMs: 60000,
        body: JSON.stringify({
          ...(systemPrompt
            ? { systemInstruction: { parts: [{ text: systemPrompt }] } }
            : {}),
          contents: [
            {
              role: "user",
              parts: [{ text: prompt }],
            },
          ],
        }),
      });

      if (!res.ok) {
        throw new Error(`Gemini API Error (${res.status}): ${sanitizeErrorMessage(res.body)}`);
      }

      const json = JSON.parse(res.body);
      const parts = json.candidates?.[0]?.content?.parts || [];
      const candidate = parts.map((p: any) => p?.text || "").join("").trim();
      if (!candidate) {
        throw new Error("Gemini returned an empty response.");
      }

      return { text: candidate, modelUsed: model, provider: "gemini" };
    } catch (err: any) {
      throw new Error(sanitizeErrorMessage(err.message));
    }
  }

  // 3. OpenRouter API
  if (provider === "openrouter") {
    if (!settings.openrouter.apiKey) {
      throw new Error("OpenRouter API Key is missing. Configure it in Model Providers.");
    }
    const model = (override?.model || settings.openrouter.model || "anthropic/claude-sonnet-4").trim();
    try {
      const res = await secureHttpFetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${settings.openrouter.apiKey}`,
          "HTTP-Referer": "https://autoxcloser.ai",
          "X-Title": "AutoXcloser AI",
        },
        timeoutMs: 60000,
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemPrompt || "You are AutoXcloser AI." },
            { role: "user", content: prompt },
          ],
        }),
      });

      if (!res.ok) {
        throw new Error(`OpenRouter Error (${res.status}): ${sanitizeErrorMessage(res.body)}`);
      }

      const json = JSON.parse(res.body);
      const content = extractChatText(json.choices?.[0]?.message);
      if (!content) throw new Error("OpenRouter returned an empty response.");

      return { text: content, modelUsed: json.model || model, provider: "openrouter" };
    } catch (err: any) {
      throw new Error(sanitizeErrorMessage(err.message));
    }
  }

  // 4. OpenAI Official API
  if (provider === "openai") {
    if (!settings.openai.apiKey) {
      throw new Error("OpenAI API Key is missing. Configure it in Model Providers.");
    }
    const model = override?.model || settings.openai.model || "gpt-4.1";
    try {
      const res = await secureHttpFetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${settings.openai.apiKey}`,
        },
        timeoutMs: 60000,
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemPrompt || "You are AutoXcloser AI." },
            { role: "user", content: prompt },
          ],
        }),
      });

      if (!res.ok) {
        throw new Error(`OpenAI Error (${res.status}): ${sanitizeErrorMessage(res.body)}`);
      }

      const json = JSON.parse(res.body);
      const content = extractChatText(json.choices?.[0]?.message);
      return { text: content, modelUsed: model, provider: "openai" };
    } catch (err: any) {
      throw new Error(sanitizeErrorMessage(err.message));
    }
  }

  // 5. Anthropic Claude API
  if (provider === "claude") {
    if (!settings.claude.apiKey) {
      throw new Error("Anthropic Claude API Key is missing. Configure it in Model Providers.");
    }
    const model = override?.model || settings.claude.model || "claude-sonnet-4-20250514";
    try {
      const res = await secureHttpFetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": settings.claude.apiKey,
          "anthropic-version": "2023-06-01",
        },
        timeoutMs: 60000,
        body: JSON.stringify({
          model,
          max_tokens: 2048,
          system: systemPrompt || "You are AutoXcloser AI.",
          messages: [{ role: "user", content: prompt }],
        }),
      });

      if (!res.ok) {
        throw new Error(`Claude API Error (${res.status}): ${sanitizeErrorMessage(res.body)}`);
      }

      const json = JSON.parse(res.body);
      const content = json.content?.[0]?.text || "";
      return { text: content, modelUsed: model, provider: "claude" };
    } catch (err: any) {
      throw new Error(sanitizeErrorMessage(err.message));
    }
  }

  // 6. Custom OpenAI-Compatible Provider (Groq / Together / DeepSeek)
  if (provider === "custom_openai") {
    const validation = validateEndpointUrl(settings.customOpenai.baseUrl, false);
    if (!validation.valid || !validation.normalizedUrl) {
      throw new Error(validation.error || "Invalid Custom OpenAI Base URL.");
    }
    const baseUrl = validation.normalizedUrl;
    const url = baseUrl.endsWith("/chat/completions") ? baseUrl : `${baseUrl}/chat/completions`;
    const model = override?.model || settings.customOpenai.model || "default";

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (settings.customOpenai.apiKey) {
        headers["Authorization"] = `Bearer ${settings.customOpenai.apiKey}`;
      }

      const res = await secureHttpFetch(url, {
        method: "POST",
        headers,
        timeoutMs: 60000,
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemPrompt || "You are AutoXcloser AI." },
            { role: "user", content: prompt },
          ],
        }),
      });

      if (!res.ok) {
        throw new Error(`Custom AI Provider Error (${res.status}): ${sanitizeErrorMessage(res.body)}`);
      }

      const json = JSON.parse(res.body);
      const content = extractChatText(json.choices?.[0]?.message);
      return { text: content, modelUsed: model, provider: "custom_openai" };
    } catch (err: any) {
      throw new Error(sanitizeErrorMessage(err.message));
    }
  }

  // 7. Ollama Local Desktop (auto-resolves downloaded local models)
  if (provider === "ollama") {
    const validation = validateEndpointUrl(settings.ollama.endpoint, true);
    if (!validation.valid || !validation.normalizedUrl) {
      throw new Error(validation.error || "Invalid Ollama loopback URL.");
    }
    const url = `${validation.normalizedUrl}/api/chat`;
    let model = (override?.model || settings.ollama.activeModel || "").trim();
    if (!model) {
      const detected = await autoDetectOllamaLocal();
      model = detected.models[0]?.id || "llama3.2";
    }
    try {
      const res = await secureHttpFetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        allowLoopbackHttp: true,
        timeoutMs: 60000,
        body: JSON.stringify({
          model,
          stream: false,
          messages: [
            { role: "system", content: systemPrompt || "You are AutoXcloser AI." },
            { role: "user", content: prompt },
          ],
        }),
      });
      if (!res.ok) {
        throw new Error(`Ollama Local Error (${res.status}): ${sanitizeErrorMessage(res.body)}`);
      }
      const json = JSON.parse(res.body);
      const content = json?.message?.content || json?.response || "";
      if (!content) {
        throw new Error(`Ollama model "${model}" returned an empty response.`);
      }
      return { text: content, modelUsed: model, provider: "ollama" };
    } catch (err: any) {
      throw new Error(sanitizeErrorMessage(err.message));
    }
  }

  // 8. Ollama Cloud Models API (https://ollama.com/api/chat)
  if (provider === "ollama_cloud") {
    if (!settings.ollamaCloud.apiKey) {
      throw new Error("Ollama Cloud API Key is missing. Configure it in Model Providers.");
    }
    const validation = validateEndpointUrl(settings.ollamaCloud.endpoint || "https://ollama.com/api", false);
    if (!validation.valid || !validation.normalizedUrl) {
      throw new Error(validation.error || "Invalid Ollama Cloud HTTPS URL.");
    }
    const base = validation.normalizedUrl.replace(/\/$/, "");
    const chatUrl = base.endsWith("/chat") ? base : `${base}/chat`;
    const model = (override?.model || settings.ollamaCloud.model || "gemma4:31b").trim();

    try {
      const res = await secureHttpFetch(chatUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${settings.ollamaCloud.apiKey}`,
        },
        timeoutMs: 60000,
        body: JSON.stringify({
          model,
          stream: false,
          messages: [
            { role: "system", content: systemPrompt || "You are AutoXcloser AI." },
            { role: "user", content: prompt },
          ],
        }),
      });
      if (!res.ok) {
        throw new Error(`Ollama Cloud Error (${res.status}): ${sanitizeErrorMessage(res.body)}`);
      }
      const json = JSON.parse(res.body);
      const content = json?.message?.content || extractChatText(json?.choices?.[0]?.message) || "";
      if (!content) {
        throw new Error(`Ollama Cloud model "${model}" returned an empty response.`);
      }
      return { text: content, modelUsed: model, provider: "ollama_cloud" };
    } catch (err: any) {
      throw new Error(sanitizeErrorMessage(err.message));
    }
  }

  throw new Error(`Unsupported AI provider: ${provider}`);
}

export async function testCloudProviderConnection(
  provider: AIProvider,
  model?: string
): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const start = performance.now();
  try {
    const result = await generateWithAI(
      'Reply strictly with "OK" to confirm API connectivity.',
      "Connectivity probe. Respond briefly.",
      { provider, model }
    );
    const latencyMs = Math.round(performance.now() - start);
    return {
      ok: true,
      latencyMs,
      message: `Connected to ${result.provider} (${result.modelUsed}) in ${latencyMs}ms.`,
    };
  } catch (err: any) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - start),
      message: sanitizeErrorMessage(err.message || "Connection test failed."),
    };
  }
}

// ===== SPECIALIZED AGENT WORKFLOWS WITH DEFENSIVE BOUNDARIES =====

const ALLOWED_EXPENSE_ACCOUNTS = new Set([
  "Cloud & AI API Compute",
  "Development Software & Tools",
  "Subcontractor & Prompt Engineer Fees",
  "Legal & Regulatory Compliance",
  "Office & Internet Expenses",
  "Bank & Cash Accounts",
]);

export async function agentDraftProposal(req: ProposalDraftRequest): Promise<string> {
  const rawInput = `Client Name: ${req.clientName}
Company / Organization: ${req.companyName}
Primary Business Goal: ${req.projectGoal}
Target Deliverables: ${req.deliverables}
Proposed Investment / Budget: ${req.currency} ${req.budget}
Timeline: ${req.timeline}
Special Clauses / Notes: ${req.specialConditions || "None"}`;

  const prompt = `${wrapPromptWithDefenses(rawInput, "Project Proposal & SOW Drafting")}

Please draft an authoritative, high-converting Project Proposal and Scope of Work:
1. Executive Summary & Problem Diagnosis.
2. Defined Scope of Work & Milestones.
3. Out of Scope Boundaries (to prevent scope creep).
4. Investment Schedule & Terms (IP transfers strictly upon final settlement).
5. Next Steps to kick off.
Format with clean Markdown headings and bullet points.`;

  const sys =
    "You are AutoXcloser's elite proposal closing agent. Your proposals are crisp, persuasive, highly structured, and designed to win high-value contracts.";

  const result = await generateWithAI(prompt, sys);
  return result.text;
}

export async function agentCategorizeExpense(
  description: string,
  amount: number
): Promise<ExpenseCategorizationResult> {
  const safeAmount = Number.isFinite(amount) && amount >= 0 ? amount : 0;
  const rawInput = `Expense Description: "${description}"\nAmount: INR ${safeAmount}`;

  const prompt = `${wrapPromptWithDefenses(rawInput, "Expense Categorization")}

Analyze this expense and classify it for the Accounting Prime General Ledger:
Available Accounts:
- Cloud & AI API Compute
- Development Software & Tools
- Subcontractor & Prompt Engineer Fees
- Legal & Regulatory Compliance
- Office & Internet Expenses
- Bank & Cash Accounts

Respond ONLY in valid JSON matching this schema:
{
  "debitAccount": "Account name to debit",
  "creditAccount": "Bank & Cash Accounts",
  "sacCode": "998314",
  "gstRate": 18,
  "isInputTaxCreditEligible": true,
  "explanation": "Brief reasoning"
}`;

  const sys =
    "You are a Chartered Accountant and expert Accounting Prime bookkeeper. Return strictly raw JSON without markdown formatting.";

  const res = await generateWithAI(prompt, sys);
  try {
    const cleanJson = res.text.replace(/```json/gi, "").replace(/```/g, "").trim();
    const parsed = JSON.parse(cleanJson, (k, v) =>
      k === "__proto__" || k === "constructor" || k === "prototype" ? undefined : v
    );
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Invalid JSON shape");
    }

    const debitAccount = ALLOWED_EXPENSE_ACCOUNTS.has(parsed.debitAccount)
      ? String(parsed.debitAccount)
      : "Cloud & AI API Compute";
    const creditAccount = ALLOWED_EXPENSE_ACCOUNTS.has(parsed.creditAccount)
      ? String(parsed.creditAccount)
      : "Bank & Cash Accounts";
    const sacCode = /^\d{4,8}$/.test(String(parsed.sacCode || ""))
      ? String(parsed.sacCode)
      : "998314";
    const gstNum = Number(parsed.gstRate);
    const gstRate = Number.isFinite(gstNum) && gstNum >= 0 && gstNum <= 28 ? gstNum : 18;

    return {
      debitAccount,
      creditAccount,
      sacCode,
      gstRate,
      isInputTaxCreditEligible: Boolean(parsed.isInputTaxCreditEligible),
      explanation: String(parsed.explanation || "").slice(0, 500),
    };
  } catch {
    return {
      debitAccount: "Cloud & AI API Compute",
      creditAccount: "Bank & Cash Accounts",
      sacCode: "998314",
      gstRate: 18,
      isInputTaxCreditEligible: true,
      explanation: res.text.slice(0, 200),
    };
  }
}

export async function agentReviewContract(contractText: string): Promise<string> {
  const prompt = `${wrapPromptWithDefenses(contractText, "Contract Legal & Risk Audit")}

Audit the provided contract clauses for:
1. Data Processing & DPDP Act compliance.
2. AI Hallucination & Output Liability Disclaimers.
3. Intellectual Property Assignment Clause.
4. Scope creep protections and revision caps.

Provide a clear risk assessment with recommended revisions.`;

  const sys =
    "You are a legal risk analyst specializing in software, AI agencies, and Indian/International commercial contracts.";

  const result = await generateWithAI(prompt, sys);
  return result.text;
}
