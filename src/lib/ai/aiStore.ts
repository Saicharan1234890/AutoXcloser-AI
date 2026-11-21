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

const STORAGE_KEY = "axc_ai_settings";

export const DEFAULT_AI_SETTINGS: AISettings = {
  activeProvider: "lmstudio",
  lmstudio: {
    endpoint: "http://localhost:1235/v1", // Default set to 1235, but fully customizable & auto-detectable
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

export function getAISettings(): AISettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_AI_SETTINGS));
      return DEFAULT_AI_SETTINGS;
    }
    return { ...DEFAULT_AI_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}

export function saveAISettings(settings: AISettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (err) {
    console.error("Failed to persist AI settings:", err);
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
        // Automatically save detected working endpoint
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

  // SSRF validation
  const validation = validateEndpointUrl(rawTarget, true);
  if (!validation.valid) {
    return {
      ok: false,
      latencyMs: 0,
      models: [],
      error: validation.error,
    };
  }

  let base = rawTarget.trim().replace(/\/+$/, "");
  if (!base.endsWith("/v1")) {
    base = `${base}/v1`;
  }

  const url = `${base}/models`;
  const startTime = performance.now();

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);

    const res = await fetch(url, {
      method: "GET",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const latencyMs = Math.round(performance.now() - startTime);

    if (!res.ok) {
      return {
        ok: false,
        latencyMs,
        models: [],
        error: `LM Studio responded with HTTP ${res.status}: ${res.statusText}`,
      };
    }

    const data = await res.json();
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
  const settings = getAISettings();
  const provider = settings.activeProvider;

  // 1. LM Studio Local Desktop
  if (provider === "lmstudio") {
    let base = settings.lmstudio.endpoint.trim().replace(/\/+$/, "");
    if (!base.endsWith("/v1")) {
      base = `${base}/v1`;
    }

    const modelToUse = settings.lmstudio.activeModel;
    const url = `${base}/chat/completions`;

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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
        const errText = await res.text();
        throw new Error(`LM Studio Server Error (${res.status}): ${sanitizeErrorMessage(errText || res.statusText)}`);
      }

      const json = await res.json();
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
          `Cannot connect to LM Studio at ${settings.lmstudio.endpoint}.\n\n` +
            `👉 Please make sure LM Studio (Bionic) is running and 'Start Server' is ON.`
        );
      }
      throw new Error(sanitizeErrorMessage(err.message));
    }
  }

  // 2. Google Gemini API (AI Studio)
  if (provider === "gemini") {
    if (!settings.gemini.apiKey) {
      throw new Error("Google Gemini API Key is missing. Please configure it in AI Settings.");
    }
    const model = settings.gemini.model || "gemini-2.5-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${settings.gemini.apiKey}`;

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: `${systemPrompt ? systemPrompt + "\n\n" : ""}${prompt}` }],
            },
          ],
        }),
      });

      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Gemini API Error (${res.status}): ${sanitizeErrorMessage(err)}`);
      }

      const json = await res.json();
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
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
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
        const err = await res.text();
        throw new Error(`OpenRouter Error (${res.status}): ${sanitizeErrorMessage(err)}`);
      }

      const json = await res.json();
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
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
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
        const err = await res.text();
        throw new Error(`OpenAI Error (${res.status}): ${sanitizeErrorMessage(err)}`);
      }

      const json = await res.json();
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
      const res = await fetch("https://api.anthropic.com/v1/messages", {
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
        const err = await res.text();
        throw new Error(`Claude API Error (${res.status}): ${sanitizeErrorMessage(err)}`);
      }

      const json = await res.json();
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

  // 6. Custom OpenAI-Compatible Provider (Groq / Together / DeepSeek / vLLM)
  if (provider === "custom_openai") {
    if (!settings.customOpenai.baseUrl) {
      throw new Error("Custom OpenAI Base URL is missing.");
    }
    const baseUrl = settings.customOpenai.baseUrl.trim().replace(/\/+$/, "");
    const url = baseUrl.endsWith("/chat/completions") ? baseUrl : `${baseUrl}/chat/completions`;
    const model = settings.customOpenai.model || "default";

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (settings.customOpenai.apiKey) {
        headers["Authorization"] = `Bearer ${settings.customOpenai.apiKey}`;
      }

      const res = await fetch(url, {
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
        const err = await res.text();
        throw new Error(`Custom AI Provider Error (${res.status}): ${sanitizeErrorMessage(err)}`);
      }

      const json = await res.json();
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

  throw new Error(`Unsupported AI provider: ${provider}`);
}

// ===== SPECIALIZED AGENT WORKFLOWS WITH DEFENSIVE BOUNDARIES =====

/**
 * Autonomous Agent Workflow 1: Auto-Draft Proposals from CRM Deal Data
 */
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

/**
 * Autonomous Agent Workflow 2: Smart Tally Bookkeeper & Expense Categorizer
 */
export async function agentCategorizeExpense(
  description: string,
  amount: number
): Promise<ExpenseCategorizationResult> {
  const rawInput = `Expense Description: "${description}"\nAmount: ₹${amount}`;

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
    return JSON.parse(cleanJson);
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

/**
 * Autonomous Agent Workflow 3: Contract Compliance & Risk Scanner
 */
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
