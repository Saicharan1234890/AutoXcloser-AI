/**
 * AutoXcloser — Universal AI Provider & Agent Engine
 * 
 * Supports:
 * 1. LM Studio (Bionic) Local Server (Auto-discovers ports 1235, 1234, etc.)
 * 2. Ollama (Local Desktop)
 * 3. Google Gemini API (AI Studio)
 * 4. OpenRouter.ai (Universal model gateway)
 * 5. OpenAI API (GPT-4o, o3-mini)
 * 6. Anthropic Claude API (Claude 3.5 Sonnet)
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

interface AISecretsPayload {
  geminiKey: string;
  openrouterKey: string;
  openaiKey: string;
  claudeKey: string;
  customKey: string;
}

let cachedSecrets: AISecretsPayload = {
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
    activeModel: "llama3",
  },
  gemini: {
    apiKey: "",
    model: "gemini-2.5-flash",
  },
  openrouter: {
    apiKey: "",
    model: "anthropic/claude-3.5-sonnet",
  },
  openai: {
    apiKey: "",
    model: "gpt-4o",
  },
  claude: {
    apiKey: "",
    model: "claude-3-5-sonnet-20241022",
  },
  customOpenai: {
    providerName: "Groq / Together / DeepSeek",
    baseUrl: "https://api.groq.com/openai/v1",
    apiKey: "",
    model: "llama-3.3-70b-versatile",
  },
};

function mergeAISettings(parsed: any): AISettings {
  return {
    activeProvider: parsed?.activeProvider || DEFAULT_AI_SETTINGS.activeProvider,
    lmstudio: { ...DEFAULT_AI_SETTINGS.lmstudio, ...(parsed?.lmstudio || {}) },
    ollama: { ...DEFAULT_AI_SETTINGS.ollama, ...(parsed?.ollama || {}) },
    gemini: { ...DEFAULT_AI_SETTINGS.gemini, ...(parsed?.gemini || {}), apiKey: parsed?.gemini?.apiKey || cachedSecrets.geminiKey },
    openrouter: { ...DEFAULT_AI_SETTINGS.openrouter, ...(parsed?.openrouter || {}), apiKey: parsed?.openrouter?.apiKey || cachedSecrets.openrouterKey },
    openai: { ...DEFAULT_AI_SETTINGS.openai, ...(parsed?.openai || {}), apiKey: parsed?.openai?.apiKey || cachedSecrets.openaiKey },
    claude: { ...DEFAULT_AI_SETTINGS.claude, ...(parsed?.claude || {}), apiKey: parsed?.claude?.apiKey || cachedSecrets.claudeKey },
    customOpenai: { ...DEFAULT_AI_SETTINGS.customOpenai, ...(parsed?.customOpenai || {}), apiKey: parsed?.customOpenai?.apiKey || cachedSecrets.customKey },
  };
}

export async function hydrateAISecrets(): Promise<AISettings> {
  if (isTauriDesktop() && !secretsHydrated) {
    try {
      const vaultRaw = await desktopVaultGet(VAULT_AI_SECRETS_KEY);
      if (vaultRaw) {
        const parsedSecrets = JSON.parse(vaultRaw);
        cachedSecrets = {
          geminiKey: String(parsedSecrets?.geminiKey || ""),
          openrouterKey: String(parsedSecrets?.openrouterKey || ""),
          openaiKey: String(parsedSecrets?.openaiKey || ""),
          claudeKey: String(parsedSecrets?.claudeKey || ""),
          customKey: String(parsedSecrets?.customKey || ""),
        };
      }
      // Migrate any legacy plaintext localStorage keys into Rust AES-256-GCM vault
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const hadPlaintext = Boolean(
          parsed?.gemini?.apiKey ||
          parsed?.openrouter?.apiKey ||
          parsed?.openai?.apiKey ||
          parsed?.claude?.apiKey ||
          parsed?.customOpenai?.apiKey
        );
        if (hadPlaintext) {
          cachedSecrets = {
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
    cachedSecrets = {
      geminiKey: settings.gemini.apiKey || "",
      openrouterKey: settings.openrouter.apiKey || "",
      openaiKey: settings.openai.apiKey || "",
      claudeKey: settings.claude.apiKey || "",
      customKey: settings.customOpenai.apiKey || "",
    };

    if (isTauriDesktop()) {
      void desktopVaultSet(VAULT_AI_SECRETS_KEY, JSON.stringify(cachedSecrets));
      // Store ONLY non-secret configuration in localStorage on desktop
      const sanitizedForStorage: AISettings = {
        ...settings,
        gemini: { ...settings.gemini, apiKey: "" },
        openrouter: { ...settings.openrouter, apiKey: "" },
        openai: { ...settings.openai, apiKey: "" },
        claude: { ...settings.claude, apiKey: "" },
        customOpenai: { ...settings.customOpenai, apiKey: "" },
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizedForStorage));
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    }
  } catch (err) {
    console.error("Failed to persist AI settings:", sanitizeErrorMessage(String(err)));
  }
}

/**
 * Auto-detects active local LM Studio or Ollama server across common ports (1235, 1234, 11434, 8080)
 */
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
    } catch {}
  }

  return { found: false };
}

/**
 * Pings LM Studio local server, validates against SSRF, calculates latency,
 * and extracts all downloaded models.
 */
export async function testLMStudioConnection(
  customEndpoint?: string
): Promise<{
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
    return {
      ok: false,
      latencyMs: 0,
      models: [],
      error: validation.error,
    };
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
      timeoutMs: 3500,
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

    return {
      ok: true,
      latencyMs,
      models,
      activeModelLoaded: activeModel,
    };
  } catch (err: any) {
    const latencyMs = Math.round(performance.now() - startTime);
    let errMsg = err.message || "Failed to reach LM Studio server.";
    if (err.name === "AbortError") {
      errMsg = "Connection timed out after 3.5 seconds.";
    }

    return {
      ok: false,
      latencyMs,
      models: [],
      error: sanitizeErrorMessage(errMsg),
    };
  }
}

function formatModelName(id: string): string {
  const clean = id.split("/").pop() || id;
  return clean.replace(/\.gguf$/i, "").replace(/[-_]/g, " ");
}

/**
 * Universal text generation dispatching to any local or cloud AI provider
 */
export async function generateWithAI(
  prompt: string,
  systemPrompt?: string
): Promise<{ text: string; modelUsed: string; provider: AIProvider }> {
  const settings = await hydrateAISecrets();
  const provider = settings.activeProvider;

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

    const modelToUse = settings.lmstudio.activeModel;
    const url = `${base}/chat/completions`;

    try {
      const res = await secureHttpFetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        allowLoopbackHttp: true,
        body: JSON.stringify({
          model: modelToUse || undefined,
          messages: [
            {
              role: "system",
              content:
                systemPrompt ||
                "You are AutoXcloser AI, an elite autonomous agent specializing in CRM client conversion, high-converting SOW drafting, and Tally-style Indian GST accounting.",
            },
            { role: "user", content: prompt },
          ],
          temperature: settings.lmstudio.temperature || 0.7,
          max_tokens: settings.lmstudio.maxTokens || 2048,
        }),
      });

      if (!res.ok) {
        throw new Error(`LM Studio Server Error (${res.status}): ${sanitizeErrorMessage(res.body)}`);
      }

      const json = JSON.parse(res.body);
      const content = json.choices?.[0]?.message?.content;
      if (!content) throw new Error("LM Studio returned an empty response.");

      return {
        text: content,
        modelUsed: modelToUse || json.model || "LM Studio Local Model",
        provider: "lmstudio",
      };
    } catch (err: any) {
      if (err.message?.includes("Failed to fetch") || err.name === "TypeError") {
        throw new Error(
          sanitizeErrorMessage(
            `Cannot connect to LM Studio at ${base}.\n\nPlease make sure LM Studio is running and 'Start Server' is ON.`
          )
        );
      }
      throw new Error(sanitizeErrorMessage(err.message));
    }
  }

  // 2. Google Gemini API (AI Studio) — Key sent in header, not URL query string
  if (provider === "gemini") {
    if (!settings.gemini.apiKey) {
      throw new Error("Google Gemini API Key is missing. Please configure it in AI Settings.");
    }
    const model = (settings.gemini.model || "gemini-2.5-flash").trim();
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
      const candidate = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!candidate) throw new Error("Gemini returned an empty response.");

      return {
        text: candidate,
        modelUsed: model,
        provider: "gemini",
      };
    } catch (err: any) {
      throw new Error(sanitizeErrorMessage(err.message));
    }
  }

  // 3. OpenRouter API
  if (provider === "openrouter") {
    if (!settings.openrouter.apiKey) {
      throw new Error("OpenRouter API Key is missing. Please configure it in AI Settings.");
    }
    const model = settings.openrouter.model || "anthropic/claude-3.5-sonnet";
    try {
      const res = await secureHttpFetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${settings.openrouter.apiKey}`,
          "HTTP-Referer": "https://autoxcloser.ai",
          "X-Title": "AutoXcloser AI",
        },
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
      const content = json.choices?.[0]?.message?.content;
      if (!content) throw new Error("OpenRouter returned an empty response.");

      return {
        text: content,
        modelUsed: model,
        provider: "openrouter",
      };
    } catch (err: any) {
      throw new Error(sanitizeErrorMessage(err.message));
    }
  }

  // 4. OpenAI Official API (GPT-4o / o3-mini)
  if (provider === "openai") {
    if (!settings.openai.apiKey) {
      throw new Error("OpenAI API Key is missing. Please configure it in AI Settings.");
    }
    const model = settings.openai.model || "gpt-4o";
    try {
      const res = await secureHttpFetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${settings.openai.apiKey}`,
        },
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
      const content = json.choices?.[0]?.message?.content;
      return {
        text: content || "",
        modelUsed: model,
        provider: "openai",
      };
    } catch (err: any) {
      throw new Error(sanitizeErrorMessage(err.message));
    }
  }

  // 5. Anthropic Claude API
  if (provider === "claude") {
    if (!settings.claude.apiKey) {
      throw new Error("Anthropic Claude API Key is missing. Please configure it in AI Settings.");
    }
    const model = settings.claude.model || "claude-3-5-sonnet-20241022";
    try {
      const res = await secureHttpFetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": settings.claude.apiKey,
          "anthropic-version": "2023-06-01",
        },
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
      const content = json.content?.[0]?.text;
      return {
        text: content || "",
        modelUsed: model,
        provider: "claude",
      };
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
    const model = settings.customOpenai.model || "default";

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (settings.customOpenai.apiKey) {
        headers["Authorization"] = `Bearer ${settings.customOpenai.apiKey}`;
      }

      const res = await secureHttpFetch(url, {
        method: "POST",
        headers,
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
      const content = json.choices?.[0]?.message?.content;
      return {
        text: content || "",
        modelUsed: model,
        provider: "custom_openai",
      };
    } catch (err: any) {
      throw new Error(sanitizeErrorMessage(err.message));
    }
  }

  // 7. Ollama Local Desktop
  if (provider === "ollama") {
    const validation = validateEndpointUrl(settings.ollama.endpoint, true);
    if (!validation.valid || !validation.normalizedUrl) {
      throw new Error(validation.error || "Invalid Ollama loopback URL.");
    }
    const url = `${validation.normalizedUrl}/api/chat`;
    const model = settings.ollama.activeModel || "llama3";
    try {
      const res = await secureHttpFetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        allowLoopbackHttp: true,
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
        throw new Error(`Ollama Error (${res.status}): ${sanitizeErrorMessage(res.body)}`);
      }
      const json = JSON.parse(res.body);
      return {
        text: json?.message?.content || "",
        modelUsed: model,
        provider: "ollama",
      };
    } catch (err: any) {
      throw new Error(sanitizeErrorMessage(err.message));
    }
  }

  throw new Error(`Unsupported AI provider: ${provider}`);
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
    "You are AutoXcloser's elite proposal closing agent. Your proposals are crisp, persuasive, highly structured, and designed to win 5-figure agency contracts.";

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

Analyze this agency expense and classify it for Tally General Ledger:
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
    "You are an Indian Chartered Accountant and expert Tally bookkeeper for AI software agencies. Return strictly raw JSON without markdown formatting.";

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
1. Data Processing & DPDP Act 2023 compliance (protection of personal data, offline guarantees).
2. AI Hallucination & Output Liability Disclaimers (agency protection).
3. Intellectual Property (IP) Assignment Clause (IP transfers only upon 100% receipt of payment).
4. Scope creep protections and revision caps.

Provide a clear risk assessment with recommended revisions.`;

  const sys =
    "You are a legal risk analyst specializing in software, AI agencies, and Indian/International commercial contracts.";

  const result = await generateWithAI(prompt, sys);
  return result.text;
}
