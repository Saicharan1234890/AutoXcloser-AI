/**
 * AutoXcloser — AI Provider & Agent Engine
 * 
 * Directly connects to LM Studio (Bionic) on localhost:1234
 * Fetches downloaded local models dynamically and runs real offline agent workflows.
 * Also supports Ollama, OpenRouter, and Google Gemini API.
 */

import type {
  AISettings,
  AIModelInfo,
  ConnectionStatus,
  ProposalDraftRequest,
  ExpenseCategorizationResult,
  AIProvider,
} from "./types";

const STORAGE_KEY = "axc_ai_settings";

export const DEFAULT_AI_SETTINGS: AISettings = {
  activeProvider: "lmstudio",
  lmstudio: {
    endpoint: "http://127.0.0.1:1234/v1",
    activeModel: "",
    autoFetchOnLoad: true,
    temperature: 0.7,
    maxTokens: 2048,
  },
  ollama: {
    endpoint: "http://127.0.0.1:11434",
    activeModel: "llama3",
  },
  cloud: {
    geminiApiKey: "",
    geminiModel: "gemini-2.5-flash",
    openrouterApiKey: "",
    openrouterModel: "anthropic/claude-3.5-sonnet",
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
 * Pings LM Studio local server, calculates response latency,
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
  let base = (customEndpoint || settings.lmstudio.endpoint).trim().replace(/\/+$/, "");
  if (!base.endsWith("/v1")) {
    base = `${base}/v1`;
  }

  const url = `${base}/models`;
  const startTime = performance.now();

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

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
        error: `LM Studio responded with HTTP status ${res.status}: ${res.statusText}`,
      };
    }

    const data = await res.json();
    const rawModels: any[] = Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data)
      ? data
      : [];

    const models: AIModelInfo[] = rawModels.map((m) => {
      const id = typeof m === "string" ? m : m.id || m.name || "unknown-model";
      return {
        id,
        name: formatModelName(id),
        provider: "lmstudio",
        size: m.size || undefined,
        isLoaded: Boolean(m.is_loaded || m.loaded),
      };
    });

    // Check if an active model was already chosen or pick the first available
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
      errMsg = "Connection timed out after 4 seconds.";
    }

    return {
      ok: false,
      latencyMs,
      models: [],
      error: errMsg,
    };
  }
}

function formatModelName(id: string): string {
  // Beautify strings like "bartowski/Llama-3.2-3B-Instruct-GGUF" or "mistral-7b-instruct-v0.2.Q4_K_M.gguf"
  const clean = id.split("/").pop() || id;
  return clean.replace(/\.gguf$/i, "").replace(/[-_]/g, " ");
}

/**
 * Universal text generation dispatching to LM Studio or cloud provider
 */
export async function generateWithAI(
  prompt: string,
  systemPrompt?: string
): Promise<{ text: string; modelUsed: string; provider: AIProvider }> {
  const settings = getAISettings();
  const provider = settings.activeProvider;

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
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: modelToUse || undefined,
          messages: [
            {
              role: "system",
              content:
                systemPrompt ||
                "You are AutoXcloser AI, an elite autonomous agent specializing in high-ticket client closing, SOW/proposal drafting, and Tally-style Indian & international accounting compliance.",
            },
            {
              role: "user",
              content: prompt,
            },
          ],
          temperature: settings.lmstudio.temperature || 0.7,
          max_tokens: settings.lmstudio.maxTokens || 2048,
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(
          `LM Studio Server Error (${res.status}): ${errText || res.statusText}`
        );
      }

      const json = await res.json();
      const content = json.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error("LM Studio returned an empty response.");
      }

      return {
        text: content,
        modelUsed: modelToUse || json.model || "LM Studio Local Model",
        provider: "lmstudio",
      };
    } catch (err: any) {
      if (err.message?.includes("Failed to fetch") || err.name === "TypeError") {
        throw new Error(
          `Cannot connect to LM Studio at ${settings.lmstudio.endpoint}.\n\n` +
            `👉 Please make sure LM Studio (Bionic) is running, and click "Start Server" in the Local Server tab on port 1234.`
        );
      }
      throw err;
    }
  }

  // Cloud Fallback: OpenRouter
  if (provider === "openrouter") {
    if (!settings.cloud.openrouterApiKey) {
      throw new Error("OpenRouter API Key is missing. Please configure it in AI Settings.");
    }
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${settings.cloud.openrouterApiKey}`,
        "HTTP-Referer": "https://autoxcloser.ai",
        "X-Title": "AutoXcloser AI",
      },
      body: JSON.stringify({
        model: settings.cloud.openrouterModel || "anthropic/claude-3.5-sonnet",
        messages: [
          { role: "system", content: systemPrompt || "You are AutoXcloser AI." },
          { role: "user", content: prompt },
        ],
      }),
    });
    const json = await res.json();
    return {
      text: json.choices?.[0]?.message?.content || "",
      modelUsed: settings.cloud.openrouterModel,
      provider: "openrouter",
    };
  }

  // Cloud Fallback: Gemini
  if (provider === "gemini") {
    if (!settings.cloud.geminiApiKey) {
      throw new Error("Gemini API Key is missing. Please configure it in AI Settings.");
    }
    const model = settings.cloud.geminiModel || "gemini-2.5-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${settings.cloud.geminiApiKey}`;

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
    const json = await res.json();
    const candidate = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!candidate) throw new Error("Gemini returned an empty response.");
    return {
      text: candidate,
      modelUsed: model,
      provider: "gemini",
    };
  }

  throw new Error(`Unsupported AI provider: ${provider}`);
}

// ===== SPECIALIZED AGENT WORKFLOWS =====

/**
 * Autonomous Agent Workflow 1: Auto-Draft Proposals from CRM Deal Data
 */
export async function agentDraftProposal(req: ProposalDraftRequest): Promise<string> {
  const prompt = `Please draft an authoritative, high-converting Project Proposal and Scope of Work for the following client:

Client Name: ${req.clientName}
Company / Organization: ${req.companyName}
Primary Business Goal: ${req.projectGoal}
Target Deliverables: ${req.deliverables}
Proposed Investment / Budget: ${req.currency} ${req.budget}
Timeline: ${req.timeline}
Special Clauses / Notes: ${req.specialConditions || "None"}

Requirements for the proposal:
1. Executive Summary & Problem Diagnosis (written in confident, value-first language).
2. Defined Scope of Work & Milestones (concrete milestones with delivery windows).
3. Out of Scope Boundaries (to prevent scope creep).
4. Investment Schedule & Terms (state that IP transfers strictly upon final settlement).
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
  const prompt = `Analyze this business agency expense and provide accounting categorization:
Expense Description: "${description}"
Amount: ₹${amount}

Common Tally Ledger Accounts available:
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
  "sacCode": "SAC or HSN code (e.g. 998314 or 9984)",
  "gstRate": 18,
  "isInputTaxCreditEligible": true,
  "explanation": "Brief explanation why this account and tax rate was chosen"
}`;

  const sys =
    "You are an Indian Chartered Accountant and expert Tally bookkeeper for AI software agencies. Return strictly raw JSON with no Markdown backticks.";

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
  const prompt = `Review the following agency contract / SOW text for legal and financial risks:

"${contractText}"

Audit for:
1. Data Processing & DPDP Act 2023 compliance (protection of personal data, offline data guarantees).
2. AI Hallucination & Output Liability Disclaimers (agency should not be liable for generative AI unpredictability).
3. Intellectual Property (IP) Assignment Clause (ensure IP transfers only upon 100% receipt of payment).
4. Scope creep protections and revision caps.

Provide a clear risk assessment with recommended revisions or substitute clauses.`;

  const sys =
    "You are a legal risk analyst specializing in software, AI agencies, and Indian/International commercial contracts.";

  const result = await generateWithAI(prompt, sys);
  return result.text;
}
