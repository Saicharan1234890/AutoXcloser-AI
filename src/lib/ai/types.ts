/**
 * AutoXcloser — AI & Agent Types
 * Supports Local AI (LM Studio, Ollama) and Cloud AI (Gemini, OpenRouter)
 */

export type AIProvider = "lmstudio" | "ollama" | "gemini" | "openrouter";

export interface AIModelInfo {
  id: string;
  name: string;
  provider: AIProvider;
  size?: string;
  isLoaded?: boolean;
}

export interface LMStudioConfig {
  endpoint: string;          // e.g. "http://127.0.0.1:1234/v1"
  activeModel: string;       // e.g. "mistral-7b-instruct" or "deepseek-r1-distill-qwen-7b"
  autoFetchOnLoad: boolean;  // Automatically probe port 1234
  temperature: number;       // e.g. 0.7
  maxTokens: number;         // e.g. 2048
}

export interface OllamaConfig {
  endpoint: string;          // e.g. "http://127.0.0.1:11434"
  activeModel: string;
}

export interface CloudAIConfig {
  geminiApiKey: string;
  geminiModel: string;       // e.g. "gemini-2.5-flash"
  openrouterApiKey: string;
  openrouterModel: string;   // e.g. "anthropic/claude-3.5-sonnet"
}

export interface AISettings {
  activeProvider: AIProvider;
  lmstudio: LMStudioConfig;
  ollama: OllamaConfig;
  cloud: CloudAIConfig;
}

export interface ConnectionStatus {
  isConnected: boolean;
  latencyMs?: number;
  modelsCount?: number;
  activeModelLoaded?: string;
  error?: string;
  lastChecked?: string;
}

export interface AgentChatMessage {
  id: string;
  role: "system" | "user" | "assistant";
  content: string;
  timestamp: string;
  provider?: AIProvider;
  modelUsed?: string;
}

export interface ProposalDraftRequest {
  clientName: string;
  companyName: string;
  projectGoal: string;
  deliverables: string;
  budget: string;
  currency: string;
  timeline: string;
  specialConditions?: string;
}

export interface ExpenseCategorizationResult {
  debitAccount: string;
  creditAccount: string;
  sacCode: string;
  gstRate: number;
  isInputTaxCreditEligible: boolean;
  explanation: string;
}
