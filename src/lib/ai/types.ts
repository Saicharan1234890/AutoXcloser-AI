/**
 * AutoXcloser — AI, Cloud Providers & MCP Types
 * Supports Local AI (LM Studio, Ollama) and Cloud AI (Gemini, OpenRouter, OpenAI, Claude, Custom)
 */

export type AIProvider =
  | "lmstudio"
  | "ollama"
  | "ollama_cloud"
  | "gemini"
  | "openrouter"
  | "openai"
  | "claude"
  | "custom_openai";

export interface AIModelInfo {
  id: string;
  name: string;
  provider: AIProvider;
  size?: string;
  isLoaded?: boolean;
}

export interface LMStudioConfig {
  endpoint: string;          // User-configurable, e.g. "http://localhost:1235/v1" or "http://127.0.0.1:1234/v1"
  activeModel: string;       // Dynamic model ID from LM Studio
  autoFetchOnLoad: boolean;  // Automatically probe endpoint
  temperature: number;       // Default: 0.7
  maxTokens: number;         // Default: 2048
}

export interface OllamaConfig {
  endpoint: string;          // Default: "http://127.0.0.1:11434"
  activeModel: string;
}

export interface OllamaCloudConfig {
  endpoint: string;          // Default: "https://ollama.com/api"
  apiKey: string;            // Ollama.com API Key
  model: string;             // e.g. "gemma4:31b", "qwen3-coder:480b-cloud", "deepseek-v3.1:671b-cloud"
}

export interface GeminiConfig {
  apiKey: string;            // Google AI Studio key
  model: string;             // e.g. "gemini-2.5-flash", "gemini-2.5-pro", "gemini-1.5-flash"
}

export interface OpenRouterConfig {
  apiKey: string;            // OpenRouter key
  model: string;             // e.g. "anthropic/claude-3.5-sonnet", "deepseek/deepseek-r1"
}

export interface OpenAIConfig {
  apiKey: string;            // OpenAI key
  model: string;             // e.g. "gpt-4o", "gpt-4o-mini", "o3-mini"
}

export interface ClaudeConfig {
  apiKey: string;            // Anthropic key
  model: string;             // e.g. "claude-3-5-sonnet-20241022", "claude-3-5-haiku-20241022"
}

export interface CustomOpenAIConfig {
  providerName: string;      // e.g. "Groq", "Together AI", "DeepSeek", "vLLM"
  baseUrl: string;           // e.g. "https://api.groq.com/openai/v1"
  apiKey: string;
  model: string;             // e.g. "llama-3.3-70b-versatile"
}

export interface AISettings {
  activeProvider: AIProvider;
  lmstudio: LMStudioConfig;
  ollama: OllamaConfig;
  ollamaCloud: OllamaCloudConfig;
  gemini: GeminiConfig;
  openrouter: OpenRouterConfig;
  openai: OpenAIConfig;
  claude: ClaudeConfig;
  customOpenai: CustomOpenAIConfig;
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

// ===== SECURITY AUDIT TYPES =====
export interface SecurityCheckItem {
  id: string;
  title: string;
  category: "network_isolation" | "credential_security" | "data_privacy" | "prompt_injection" | "storage";
  status: "pass" | "warn" | "fail";
  description: string;
  remediation?: string;
}

export interface SecurityAuditReport {
  timestamp: string;
  complianceStandard: string; // "DPDP Act, 2023 & Zero-Trust Local Isolation"
  overallStatus: "secure" | "needs_attention" | "compromised";
  passedCount: number;
  totalChecks: number;
  items: SecurityCheckItem[];
}

// ===== MCP SERVER CONFIGURATION TYPES =====
export interface MCPServerConfig {
  name: string;
  command: string;
  args: string[];
  env?: Record<string, string>;
}
