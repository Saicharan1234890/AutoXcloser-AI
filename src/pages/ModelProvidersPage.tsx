/**
 * AutoXcloser — Model Providers Configuration Page
 *
 * Configure Local AI (LM Studio Bionic, Ollama) and Cloud AI
 * (Google Gemini 4/3 Latest, OpenRouter.ai, OpenAI, Anthropic Claude,
 * Custom OpenAI-Compatible) with AES-256-GCM vault protection and live testing.
 */

import React, { useEffect, useState } from "react";
import {
  getAISettings,
  hydrateAISecrets,
  saveAISettings,
  testLMStudioConnection,
  autoDetectLocalLMStudioPort,
  autoDetectOllamaLocal,
  fetchOllamaModels,
  fetchOllamaCloudModels,
  fetchOpenRouterModels,
  testCloudProviderConnection,
  LATEST_GEMINI_MODELS,
} from "../lib/ai/aiStore";
import type { AISettings, AIModelInfo, AIProvider, ConnectionStatus } from "../lib/ai/types";

export default function ModelProvidersPage() {
  const [settings, setSettings] = useState<AISettings>(getAISettings());
  const [lmStatus, setLmStatus] = useState<ConnectionStatus>({ isConnected: false });
  const [lmModels, setLmModels] = useState<AIModelInfo[]>([]);
  const [ollamaModels, setOllamaModels] = useState<AIModelInfo[]>([]);
  const [ollamaCloudModels, setOllamaCloudModels] = useState<AIModelInfo[]>([]);
  const [openrouterModels, setOpenrouterModels] = useState<AIModelInfo[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [testingCloud, setTestingCloud] = useState<AIProvider | null>(null);
  const [cloudTestResult, setCloudTestResult] = useState<{
    provider: AIProvider;
    ok: boolean;
    message: string;
  } | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const hydrated = await hydrateAISecrets();
      setSettings(hydrated);
      if (hydrated.lmstudio.autoFetchOnLoad) {
        const res = await testLMStudioConnection(hydrated.lmstudio.endpoint);
        setLmStatus({
          isConnected: res.ok,
          latencyMs: res.latencyMs,
          modelsCount: res.models.length,
          activeModelLoaded: res.activeModelLoaded,
          error: res.error,
        });
        setLmModels(res.models);
      }
      const ol = await autoDetectOllamaLocal();
      if (ol.found) {
        setOllamaModels(ol.models);
        setSettings(getAISettings());
      }
    })();
  }, []);

  const persist = (next: AISettings, message?: string) => {
    setSettings(next);
    saveAISettings(next);
    if (message) {
      setSavedToast(message);
      setTimeout(() => setSavedToast(null), 2600);
    }
  };

  const handleScanLMStudio = async () => {
    setIsScanning(true);
    const detected = await autoDetectLocalLMStudioPort();
    if (detected.found && detected.activeEndpoint) {
      const refreshed = getAISettings();
      setSettings(refreshed);
      setLmModels(detected.models || []);
      setLmStatus({
        isConnected: true,
        latencyMs: detected.latencyMs,
        modelsCount: detected.models?.length || 0,
        activeModelLoaded: refreshed.lmstudio.activeModel,
      });
      setSavedToast(`Connected to LM Studio at ${detected.activeEndpoint} (${detected.models?.length || 0} models).`);
    } else {
      const manual = await testLMStudioConnection(settings.lmstudio.endpoint);
      setLmStatus({
        isConnected: manual.ok,
        latencyMs: manual.latencyMs,
        modelsCount: manual.models.length,
        activeModelLoaded: manual.activeModelLoaded,
        error: manual.error || "Could not find running LM Studio server on ports 1235, 1234, 8080.",
      });
      setLmModels(manual.models);
    }
    setIsScanning(false);
  };

  const handleLoadOllamaTags = async () => {
    const res = await autoDetectOllamaLocal();
    if (res.found) {
      setOllamaModels(res.models);
      setSettings(getAISettings());
      setSavedToast(`Auto-detected ${res.models.length} local Ollama models at ${res.endpoint}.`);
    } else {
      const manual = await fetchOllamaModels(settings.ollama.endpoint);
      if (manual.ok) {
        setOllamaModels(manual.models);
        setSavedToast(`Loaded ${manual.models.length} local Ollama models.`);
      } else {
        setSavedToast(manual.error || "Local Ollama unreachable.");
      }
    }
  };

  const handleLoadOllamaCloudModels = async () => {
    const res = await fetchOllamaCloudModels(settings.ollamaCloud.apiKey);
    if (res.ok) {
      setOllamaCloudModels(res.models);
      setSavedToast(`Loaded ${res.models.length} Ollama Cloud models.`);
    } else {
      setSavedToast(res.error || "Failed to fetch Ollama Cloud models.");
    }
  };

  const handleFetchOpenRouterCatalog = async () => {
    const res = await fetchOpenRouterModels(settings.openrouter.apiKey);
    if (res.ok) {
      setOpenrouterModels(res.models);
      setSavedToast(`Loaded ${res.models.length} OpenRouter models.`);
    } else {
      setSavedToast(res.error || "Failed to fetch OpenRouter models.");
    }
  };

  const handleTestCloud = async (provider: AIProvider, model?: string) => {
    saveAISettings(settings);
    setTestingCloud(provider);
    setCloudTestResult(null);
    const res = await testCloudProviderConnection(provider, model);
    setCloudTestResult({ provider, ok: res.ok, message: res.message });
    setTestingCloud(null);
  };

  const PROVIDERS: Array<{ id: AIProvider; name: string; tag: string; desc: string }> = [
    { id: "lmstudio", name: "LM Studio (Bionic Local)", tag: "Offline 100% Private", desc: "Local GGUF/MLX models on localhost" },
    { id: "ollama", name: "Ollama Local", tag: "Auto-Detected Local", desc: "Auto-fetches local Ollama models on port 11434" },
    { id: "ollama_cloud", name: "Ollama Cloud API", tag: "ollama.com/api", desc: "Gemma 4, Qwen 3 Coder 480B, DeepSeek v3.1 Cloud" },
    { id: "gemini", name: "Google Gemini (AI Studio)", tag: "Gemini 4 & 3", desc: "Latest Gemini 4 Carbon/Neon & 3.6/3.8 Flash" },
    { id: "openrouter", name: "OpenRouter.ai", tag: "Multi-Model", desc: "Claude, DeepSeek, Llama, Qwen via 1 key" },
    { id: "openai", name: "OpenAI API", tag: "Cloud", desc: "GPT-4.1, GPT-4o, o3-mini" },
    { id: "claude", name: "Anthropic Claude", tag: "Cloud", desc: "Claude Sonnet 4 / Haiku" },
    { id: "custom_openai", name: "Custom OpenAI-Compatible", tag: "Groq / DeepSeek / vLLM", desc: "Connect any OpenAI-format base URL" },
  ];

  return (
    <>
      <div className="main-header">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h1>Model Providers & Local AI Setup</h1>
          <span className="badge badge-proposal">Active: {settings.activeProvider.toUpperCase()}</span>
        </div>

        <button className="btn btn-primary" onClick={() => persist(settings, "Saved AI provider settings to encrypted vault!")}>
          Save & Encrypt Credentials
        </button>
      </div>

      <div className="main-body">
        {savedToast && (
          <div style={{ padding: "10px 16px", borderRadius: 10, background: "var(--success-bg)", color: "var(--success)", fontWeight: 600, fontSize: "0.84rem", marginBottom: 16 }}>
            {savedToast}
          </div>
        )}

        {cloudTestResult && (
          <div
            style={{
              padding: "12px 16px",
              borderRadius: 10,
              marginBottom: 16,
              background: cloudTestResult.ok ? "var(--success-bg)" : "var(--error-bg)",
              color: cloudTestResult.ok ? "var(--success)" : "var(--error)",
              fontWeight: 600,
              fontSize: "0.85rem",
            }}
          >
            {cloudTestResult.ok ? "✓ " : "✕ "}
            {cloudTestResult.message}
          </div>
        )}

        {/* Active Provider Selector Cards */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 14, marginBottom: 24 }}>
          {PROVIDERS.map((p) => {
            const active = settings.activeProvider === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => persist({ ...settings, activeProvider: p.id }, `Switched default provider to ${p.name}`)}
                className="card"
                style={{
                  textAlign: "left",
                  cursor: "pointer",
                  padding: 16,
                  borderColor: active ? "var(--accent-electric-violet)" : "var(--border-subtle)",
                  background: active ? "rgba(118, 43, 255, 0.1)" : "var(--bg-card)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <span style={{ fontWeight: 700, fontSize: "0.9rem", color: "var(--text-primary)" }}>{p.name}</span>
                  {active && <span className="badge badge-won">Active</span>}
                </div>
                <div style={{ fontSize: "0.72rem", color: "var(--accent-cyan-glow)", fontWeight: 600, marginBottom: 4 }}>{p.tag}</div>
                <div style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>{p.desc}</div>
              </button>
            );
          })}
        </div>

        {/* Provider Specific Configuration Panels */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 22 }}>
          {/* 1. LM STUDIO LOCAL */}
          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">LM Studio (Bionic) Local Server</h3>
                <p style={{ fontSize: "0.78rem" }}>Zero cloud cost. Runs downloaded GGUF/MLX models on your PC.</p>
              </div>
              <span className={`badge ${lmStatus.isConnected ? "badge-won" : "badge-draft"}`}>
                {lmStatus.isConnected ? `Online (${lmStatus.latencyMs}ms)` : "Offline"}
              </span>
            </div>

            <div className="form-group">
              <label className="form-label">Local Endpoint URL</label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  className="form-input"
                  value={settings.lmstudio.endpoint}
                  onChange={(e) => setSettings({ ...settings, lmstudio: { ...settings.lmstudio, endpoint: e.target.value } })}
                  placeholder="http://localhost:1235/v1"
                />
                <button type="button" className="btn btn-secondary" onClick={handleScanLMStudio} disabled={isScanning}>
                  {isScanning ? "Scanning..." : "Auto-Scan & Connect"}
                </button>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Active Local Model ({lmModels.length} detected)</label>
              {lmModels.length > 0 ? (
                <select
                  className="form-select"
                  value={settings.lmstudio.activeModel}
                  onChange={(e) => persist({ ...settings, lmstudio: { ...settings.lmstudio, activeModel: e.target.value } }, "Updated LM Studio model")}
                >
                  {lmModels.map((m) => (
                    <option key={m.id} value={m.id}>{m.id}</option>
                  ))}
                </select>
              ) : (
                <input
                  className="form-input"
                  placeholder="Start LM Studio Server or type model ID..."
                  value={settings.lmstudio.activeModel}
                  onChange={(e) => setSettings({ ...settings, lmstudio: { ...settings.lmstudio, activeModel: e.target.value } })}
                />
              )}
              {lmStatus.error && <div style={{ color: "var(--error)", fontSize: "0.75rem", marginTop: 6 }}>{lmStatus.error}</div>}
            </div>

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%" }}
              onClick={() => handleTestCloud("lmstudio", settings.lmstudio.activeModel)}
              disabled={testingCloud === "lmstudio"}
            >
              {testingCloud === "lmstudio" ? "Testing LM Studio Response..." : "Test LM Studio Inference & Actions"}
            </button>
          </div>

          {/* 2. GOOGLE GEMINI 4 & 3 LATEST */}
          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">Google Gemini API (AI Studio)</h3>
                <p style={{ fontSize: "0.78rem" }}>Supports latest Gemini 4 & 3 models (deprecated models excluded).</p>
              </div>
              <span className="badge badge-contacted">Gemini 4 & 3</span>
            </div>

            <div className="form-group">
              <label className="form-label">Google AI Studio API Key (AES-256 Encrypted)</label>
              <input
                className="form-input"
                type="password"
                placeholder="Paste your own AIza... key"
                value={settings.gemini.apiKey}
                onChange={(e) => setSettings({ ...settings, gemini: { ...settings.gemini, apiKey: e.target.value } })}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Select Latest Gemini Model</label>
              <select
                className="form-select"
                value={LATEST_GEMINI_MODELS.some((m) => m.id === settings.gemini.model) ? settings.gemini.model : "__custom__"}
                onChange={(e) => {
                  if (e.target.value !== "__custom__") {
                    persist({ ...settings, gemini: { ...settings.gemini, model: e.target.value } });
                  }
                }}
              >
                {LATEST_GEMINI_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.id}) — {m.tier}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: 12 }}>
              Selected: <code>{settings.gemini.model}</code>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%" }}
              onClick={() => handleTestCloud("gemini", settings.gemini.model)}
              disabled={testingCloud === "gemini"}
            >
              {testingCloud === "gemini" ? "Testing Gemini Model..." : "Save Key & Test Selected Gemini Model"}
            </button>
          </div>

          {/* 3. OPENROUTER.AI */}
          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">OpenRouter.ai Universal Gateway</h3>
                <p style={{ fontSize: "0.78rem" }}>Fetch live OpenRouter catalog or set any model slug.</p>
              </div>
              <button type="button" className="btn btn-secondary" style={{ fontSize: "0.75rem", padding: "6px 12px" }} onClick={handleFetchOpenRouterCatalog}>
                Fetch Live Models
              </button>
            </div>

            <div className="form-group">
              <label className="form-label">OpenRouter API Key</label>
              <input
                className="form-input"
                type="password"
                placeholder="sk-or-v1-..."
                value={settings.openrouter.apiKey}
                onChange={(e) => setSettings({ ...settings, openrouter: { ...settings.openrouter, apiKey: e.target.value } })}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Model ID</label>
              {openrouterModels.length > 0 ? (
                <select
                  className="form-select"
                  value={settings.openrouter.model}
                  onChange={(e) => persist({ ...settings, openrouter: { ...settings.openrouter, model: e.target.value } })}
                >
                  {openrouterModels.map((m) => (
                    <option key={m.id} value={m.id}>{m.id}</option>
                  ))}
                </select>
              ) : (
                <input
                  className="form-input"
                  value={settings.openrouter.model}
                  onChange={(e) => setSettings({ ...settings, openrouter: { ...settings.openrouter, model: e.target.value } })}
                  placeholder="anthropic/claude-sonnet-4"
                />
              )}
            </div>

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%" }}
              onClick={() => handleTestCloud("openrouter", settings.openrouter.model)}
              disabled={testingCloud === "openrouter"}
            >
              {testingCloud === "openrouter" ? "Testing OpenRouter..." : "Save & Test OpenRouter"}
            </button>
          </div>

          {/* 4. OLLAMA LOCAL + OLLAMA CLOUD + OPENAI / CLAUDE / CUSTOM OPENAI */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Ollama Local, Ollama Cloud, OpenAI &amp; Claude</h3>
              <div style={{ display: "flex", gap: 6 }}>
                <button type="button" className="btn btn-secondary" style={{ fontSize: "0.74rem", padding: "6px 10px" }} onClick={handleLoadOllamaTags}>
                  Auto-Detect Ollama Local
                </button>
                <button type="button" className="btn btn-secondary" style={{ fontSize: "0.74rem", padding: "6px 10px" }} onClick={handleLoadOllamaCloudModels}>
                  Fetch Ollama Cloud
                </button>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div className="form-group">
                <label className="form-label">Ollama Local URL</label>
                <input
                  className="form-input"
                  value={settings.ollama.endpoint}
                  onChange={(e) => setSettings({ ...settings, ollama: { ...settings.ollama, endpoint: e.target.value } })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Ollama Local Model ({ollamaModels.length} detected)</label>
                {ollamaModels.length > 0 ? (
                  <select
                    className="form-select"
                    value={settings.ollama.activeModel}
                    onChange={(e) => persist({ ...settings, ollama: { ...settings.ollama, activeModel: e.target.value } }, "Updated Ollama local model")}
                  >
                    {ollamaModels.map((m) => (
                      <option key={m.id} value={m.id}>{m.id}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="form-input"
                    value={settings.ollama.activeModel}
                    onChange={(e) => setSettings({ ...settings, ollama: { ...settings.ollama, activeModel: e.target.value } })}
                  />
                )}
              </div>
            </div>

            {/* Ollama Cloud API */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8, alignItems: "end", marginBottom: 14, padding: 10, borderRadius: 10, background: "var(--bg-input)", border: "1px solid var(--border-subtle)" }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Ollama Cloud API Key (ollama.com)</label>
                <input
                  className="form-input"
                  type="password"
                  placeholder="Paste Ollama API key"
                  value={settings.ollamaCloud.apiKey}
                  onChange={(e) => setSettings({ ...settings, ollamaCloud: { ...settings.ollamaCloud, apiKey: e.target.value } })}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Ollama Cloud Model</label>
                {ollamaCloudModels.length > 0 ? (
                  <select
                    className="form-select"
                    value={settings.ollamaCloud.model}
                    onChange={(e) => persist({ ...settings, ollamaCloud: { ...settings.ollamaCloud, model: e.target.value } })}
                  >
                    {ollamaCloudModels.map((m) => (
                      <option key={m.id} value={m.id}>{m.id}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="form-input"
                    placeholder="e.g. gemma4:31b or qwen3-coder:480b-cloud"
                    value={settings.ollamaCloud.model}
                    onChange={(e) => setSettings({ ...settings, ollamaCloud: { ...settings.ollamaCloud, model: e.target.value } })}
                  />
                )}
              </div>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: "9px 12px", fontSize: "0.75rem" }}
                onClick={() => handleTestCloud("ollama_cloud", settings.ollamaCloud.model)}
                disabled={testingCloud === "ollama_cloud"}
              >
                {testingCloud === "ollama_cloud" ? "Testing..." : "Test Ollama Cloud"}
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div className="form-group">
                <label className="form-label">OpenAI Key & Model</label>
                <input
                  className="form-input"
                  type="password"
                  placeholder="sk-..."
                  value={settings.openai.apiKey}
                  onChange={(e) => setSettings({ ...settings, openai: { ...settings.openai, apiKey: e.target.value } })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">OpenAI Model</label>
                <input
                  className="form-input"
                  value={settings.openai.model}
                  onChange={(e) => setSettings({ ...settings, openai: { ...settings.openai, model: e.target.value } })}
                />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div className="form-group">
                <label className="form-label">Claude Key</label>
                <input
                  className="form-input"
                  type="password"
                  placeholder="sk-ant-..."
                  value={settings.claude.apiKey}
                  onChange={(e) => setSettings({ ...settings, claude: { ...settings.claude, apiKey: e.target.value } })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Claude Model</label>
                <input
                  className="form-input"
                  value={settings.claude.model}
                  onChange={(e) => setSettings({ ...settings, claude: { ...settings.claude, model: e.target.value } })}
                />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Custom Base URL</label>
                <input
                  className="form-input"
                  value={settings.customOpenai.baseUrl}
                  onChange={(e) => setSettings({ ...settings, customOpenai: { ...settings.customOpenai, baseUrl: e.target.value } })}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Custom Key</label>
                <input
                  className="form-input"
                  type="password"
                  value={settings.customOpenai.apiKey}
                  onChange={(e) => setSettings({ ...settings, customOpenai: { ...settings.customOpenai, apiKey: e.target.value } })}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Custom Model</label>
                <input
                  className="form-input"
                  value={settings.customOpenai.model}
                  onChange={(e) => setSettings({ ...settings, customOpenai: { ...settings.customOpenai, model: e.target.value } })}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
