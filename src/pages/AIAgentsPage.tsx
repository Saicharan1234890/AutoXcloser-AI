/**
 * AutoXcloser — Agentic AI, Local LM Studio, Cloud Providers & MCP Hub (Phase 4)
 * 
 * Features:
 * - Dynamic Local AI Integration: LM Studio (port auto-detection 1235/1234) & Ollama
 * - Universal Cloud AI: Google Gemini (AI Studio), OpenRouter.ai, OpenAI, Anthropic Claude, and Custom OpenAI API
 * - Embedded MCP Server: Connects external bots (Claude Desktop, Cursor, Claude Code, Gemini CLI, Antigravity, Grok)
 * - 4 Autonomous Agent Workflows: Proposal Drafter, Tally Bookkeeper, Contract Auditor, Agent Chat
 * - Security & Isolation Audit: DPDP Act 2023 compliance, SSRF loopback defense, prompt injection boundaries
 */

import React, { useEffect, useState } from "react";
import {
  getAISettings,
  hydrateAISecrets,
  saveAISettings,
  testLMStudioConnection,
  autoDetectLocalLMStudioPort,
  generateWithAI,
  agentDraftProposal,
  agentCategorizeExpense,
  agentReviewContract,
} from "../lib/ai/aiStore";
import { runSecurityAudit, maskApiKey } from "../lib/ai/security";
import type {
  AISettings,
  AIModelInfo,
  ProposalDraftRequest,
  ExpenseCategorizationResult,
  AgentChatMessage,
  AIProvider,
  SecurityAuditReport,
} from "../lib/ai/types";
import { getMCPClientTemplates, type ClientMCPTemplate } from "../lib/mcp/mcpConfigHelper";
import { listClients, createJournalEntry, type Client } from "../lib/api";

export default function AIAgentsPage({ onNavigate }: { onNavigate?: (view: string) => void }) {
  const [settings, setSettings] = useState<AISettings>(getAISettings());
  const [activeTab, setActiveTab] = useState<"agents" | "providers" | "mcp" | "security">("agents");
  const [agentModule, setAgentModule] = useState<"proposal" | "expense" | "contract" | "chat">("proposal");
  const [cloudProviderTab, setCloudProviderTab] = useState<AIProvider>("lmstudio");

  // LM Studio Status
  const [isTesting, setIsTesting] = useState(false);
  const [isAutoDetecting, setIsAutoDetecting] = useState(false);
  const [lmConnected, setLmConnected] = useState<boolean>(false);
  const [lmLatency, setLmLatency] = useState<number | null>(null);
  const [lmModels, setLmModels] = useState<AIModelInfo[]>([]);
  const [lmError, setLmError] = useState<string | null>(null);

  // Security Audit Report
  const [securityReport, setSecurityReport] = useState<SecurityAuditReport>(runSecurityAudit(getAISettings()));

  // MCP Templates
  const [mcpTemplates, setMcpTemplates] = useState<ClientMCPTemplate[]>(getMCPClientTemplates());
  const [selectedMcpClient, setSelectedMcpClient] = useState<string>("claude-desktop");

  // CRM Data
  const [clients, setClients] = useState<Client[]>([]);

  // Workflow 1: Proposal Drafter State
  const [proposalForm, setProposalForm] = useState<ProposalDraftRequest>({
    clientName: "Apex Global Growth LLC",
    companyName: "Apex Global Growth LLC",
    projectGoal: "Build an automated lead qualification engine and outbound AI sales agent pipeline",
    deliverables: "Autonomous lead scraper, qualification rubric, CRM sync pipeline, weekly reporting dashboard",
    budget: "6,500",
    currency: "USD",
    timeline: "4 weeks (2 sprints)",
    specialConditions: "0% IGST under LUT export declaration. IP transfers strictly upon final settlement.",
  });
  const [generatingProposal, setGeneratingProposal] = useState(false);
  const [generatedProposal, setGeneratedProposal] = useState<string>("");

  // Workflow 2: Expense Bookkeeper State
  const [expenseDesc, setExpenseDesc] = useState("OpenAI & Anthropic API compute usage for client automation agent");
  const [expenseAmount, setExpenseAmount] = useState(14500);
  const [categorizingExpense, setCategorizingExpense] = useState(false);
  const [expenseResult, setExpenseResult] = useState<ExpenseCategorizationResult | null>(null);
  const [postedToLedger, setPostedToLedger] = useState(false);

  // Workflow 3: Contract Scanner State
  const [contractText, setContractText] = useState(
    `The Agency agrees to deliver software and AI services. All intellectual property will belong to the Client from the start of the project. The Agency accepts full legal liability for any damages or hallucinations produced by generative AI models.`
  );
  const [reviewingContract, setReviewingContract] = useState(false);
  const [contractReview, setContractReview] = useState<string>("");

  // Workflow 4: Agent Chat State
  const [chatMessages, setChatMessages] = useState<AgentChatMessage[]>([
    {
      id: "m0",
      role: "assistant",
      content:
        "Hello! I am AutoXcloser AI. I am connected to your models. You can ask me to draft client proposals, categorize expenses into Tally charts of accounts, or audit contracts.",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [isChatThinking, setIsChatThinking] = useState(false);

  useEffect(() => {
    hydrateAISecrets().then((hydrated) => {
      setSettings(hydrated);
      setSecurityReport(runSecurityAudit(hydrated));
    });
    loadClients();
    checkLMStudio();
  }, []);

  const loadClients = async () => {
    try {
      const cls = await listClients();
      setClients(cls);
    } catch {}
  };

  const checkLMStudio = async () => {
    setIsTesting(true);
    setLmError(null);
    const res = await testLMStudioConnection(settings.lmstudio.endpoint);
    setIsTesting(false);
    setLmConnected(res.ok);
    setLmLatency(res.latencyMs);
    setLmModels(res.models);

    if (!res.ok) {
      setLmError(res.error || "Could not reach LM Studio.");
    } else {
      if (res.models.length > 0 && !settings.lmstudio.activeModel) {
        const updated = {
          ...settings,
          lmstudio: { ...settings.lmstudio, activeModel: res.models[0].id },
        };
        setSettings(updated);
        saveAISettings(updated);
      }
    }
    setSecurityReport(runSecurityAudit(settings));
  };

  const handleAutoDetectPort = async () => {
    setIsAutoDetecting(true);
    try {
      const result = await autoDetectLocalLMStudioPort();
      if (result.found && result.activeEndpoint) {
        const updated = getAISettings();
        setSettings(updated);
        setLmConnected(true);
        setLmLatency(result.latencyMs || null);
        setLmModels(result.models || []);
        alert(`✓ LM Studio detected and linked on ${result.activeEndpoint}! Found ${result.models?.length || 0} models.`);
      } else {
        alert("Could not automatically find LM Studio on ports 1235, 1234, or 11434. Please ensure 'Start Server' is ON in LM Studio.");
      }
    } finally {
      setIsAutoDetecting(false);
    }
  };

  const handleSaveSettings = () => {
    saveAISettings(settings);
    setSecurityReport(runSecurityAudit(settings));
    checkLMStudio();
    alert("AI Settings successfully saved!");
  };

  // Run Proposal Drafter
  const handleGenerateProposal = async () => {
    setGeneratingProposal(true);
    try {
      const text = await agentDraftProposal(proposalForm);
      setGeneratedProposal(text);
    } catch (err: any) {
      alert(err.message || "Proposal generation failed.");
    } finally {
      setGeneratingProposal(false);
    }
  };

  // Run Expense Bookkeeper
  const handleCategorizeExpense = async () => {
    setCategorizingExpense(true);
    setPostedToLedger(false);
    try {
      const result = await agentCategorizeExpense(expenseDesc, expenseAmount);
      setExpenseResult(result);
    } catch (err: any) {
      alert(err.message || "Categorization failed.");
    } finally {
      setCategorizingExpense(false);
    }
  };

  const handlePostToLedger = async () => {
    if (!expenseResult) return;
    try {
      await createJournalEntry({
        entry_date: new Date().toISOString().slice(0, 10),
        debit_account: expenseResult.debitAccount,
        credit_account: expenseResult.creditAccount,
        amount: expenseAmount,
        narration: `[AI Bookkeeper] ${expenseDesc} (SAC ${expenseResult.sacCode}, ${expenseResult.gstRate}% GST)`,
      });
      setPostedToLedger(true);
    } catch (err) {
      alert("Failed to post journal entry to ledger.");
    }
  };

  // Run Contract Scanner
  const handleReviewContract = async () => {
    setReviewingContract(true);
    try {
      const text = await agentReviewContract(contractText);
      setContractReview(text);
    } catch (err: any) {
      alert(err.message || "Contract review failed.");
    } finally {
      setReviewingContract(false);
    }
  };

  // Run Agent Chat
  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || isChatThinking) return;

    const userMsg: AgentChatMessage = {
      id: "u_" + Date.now(),
      role: "user",
      content: chatInput.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setChatMessages((prev) => [...prev, userMsg]);
    setChatInput("");
    setIsChatThinking(true);

    try {
      const promptContext = `User prompt: ${userMsg.content}

Context:
Total CRM Clients: ${clients.length}
Client names: ${clients.map((c) => c.name).join(", ")}`;

      const res = await generateWithAI(promptContext);
      const assistantMsg: AgentChatMessage = {
        id: "a_" + Date.now(),
        role: "assistant",
        content: res.text,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        provider: res.provider,
        modelUsed: res.modelUsed,
      };
      setChatMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      const errorMsg: AgentChatMessage = {
        id: "e_" + Date.now(),
        role: "assistant",
        content: `⚠️ Error: ${err.message}`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setChatMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsChatThinking(false);
    }
  };

  const activeTemplate = mcpTemplates.find((t) => t.clientId === selectedMcpClient) || mcpTemplates[0];

  return (
    <>
      {/* Top Header */}
      <div className="main-header no-print">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h1>Agentic AI, Local LM Studio &amp; MCP Hub</h1>
            <span
              style={{
                fontSize: "0.72rem",
                padding: "2px 8px",
                borderRadius: 12,
                background: "rgba(118, 43, 255, 0.2)",
                color: "var(--accent-electric-violet)",
                border: "1px solid rgba(118, 43, 255, 0.4)",
                fontWeight: 600,
              }}
            >
              Phase 4 Active
            </span>
          </div>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: "4px 0 0 0" }}>
            Local AI (LM Studio Bionic) · Cloud Models (Gemini, OpenRouter, OpenAI, Claude) · Stdio MCP Server
          </p>
        </div>

        {/* Live Status Indicators */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {/* Security Health Badge */}
          <div
            onClick={() => setActiveTab("security")}
            style={{
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 12px",
              borderRadius: 20,
              fontSize: "0.78rem",
              fontWeight: 600,
              background: "rgba(57, 217, 255, 0.12)",
              border: "1px solid rgba(57, 217, 255, 0.4)",
              color: "var(--accent-cyan-glow)",
            }}
          >
            <span>🛡️ DPDP 2023: {securityReport.passedCount}/{securityReport.totalChecks} Passed</span>
          </div>

          {/* Active Model Pill */}
          <div
            onClick={() => setActiveTab("providers")}
            style={{
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 14px",
              borderRadius: 20,
              fontSize: "0.82rem",
              fontWeight: 600,
              background: lmConnected ? "rgba(16, 185, 129, 0.12)" : "rgba(245, 158, 11, 0.12)",
              border: `1px solid ${lmConnected ? "rgba(16, 185, 129, 0.4)" : "rgba(245, 158, 11, 0.4)"}`,
              color: lmConnected ? "var(--success)" : "var(--warning)",
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: lmConnected ? "var(--success)" : "var(--warning)",
                boxShadow: lmConnected ? "0 0 8px var(--success)" : "none",
              }}
            />
            {lmConnected ? (
              <span>LM Studio Online ({lmLatency}ms) · {lmModels.length} Models</span>
            ) : (
              <span>Active: {settings.activeProvider.toUpperCase()}</span>
            )}
          </div>
        </div>
      </div>

      <div className="main-body">
        {/* Navigation Tabs */}
        <div
          style={{
            display: "flex",
            gap: 10,
            marginBottom: 20,
            borderBottom: "1px solid var(--border-subtle)",
            paddingBottom: 12,
          }}
        >
          {[
            { id: "agents", label: "⚡ Autonomous AI Agents", icon: "⚡" },
            { id: "providers", label: "⚙️ Model Providers (LM Studio & Cloud)", icon: "⚙️" },
            { id: "mcp", label: "🤖 MCP External Bots (Claude, Cursor, Grok)", icon: "🤖" },
            { id: "security", label: "🛡️ Security & DPDP Audit", icon: "🛡️" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className="btn btn-secondary"
              style={{
                padding: "8px 18px",
                fontSize: "0.86rem",
                background: activeTab === tab.id ? "rgba(118, 43, 255, 0.25)" : "var(--bg-card)",
                borderColor: activeTab === tab.id ? "var(--accent-electric-violet)" : "var(--border-subtle)",
                color: activeTab === tab.id ? "var(--text-primary)" : "var(--text-secondary)",
                fontWeight: activeTab === tab.id ? 700 : 500,
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* ==================== TAB 1: WORKFLOW AGENTS ==================== */}
        {activeTab === "agents" && (
          <div>
            {/* Agent Sub-navigation */}
            <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
              {[
                { id: "proposal", label: "📄 Proposal & SOW Drafter" },
                { id: "expense", label: "📊 Smart Tally Bookkeeper" },
                { id: "contract", label: "🛡️ Contract & DPDP Auditor" },
                { id: "chat", label: "💬 Agent Chat Terminal" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setAgentModule(tab.id as any)}
                  className="btn btn-secondary"
                  style={{
                    padding: "6px 14px",
                    fontSize: "0.82rem",
                    background: agentModule === tab.id ? "rgba(36, 107, 255, 0.2)" : "var(--bg-card)",
                    borderColor: agentModule === tab.id ? "var(--accent-orbit-blue)" : "var(--border-subtle)",
                    color: agentModule === tab.id ? "var(--accent-cyan-glow)" : "var(--text-secondary)",
                    fontWeight: agentModule === tab.id ? 600 : 500,
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Workflow 1: Proposal Drafter */}
            {agentModule === "proposal" && (
              <div className="animate-fade-in" style={{ display: "grid", gridTemplateColumns: "1.1fr 1.4fr", gap: 20 }}>
                <div className="card">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                    <h3 style={{ margin: 0, fontSize: "1.1rem" }}>Deal Parameters</h3>
                    {clients.length > 0 && (
                      <select
                        className="form-select"
                        style={{ width: "auto", fontSize: "0.8rem", padding: "4px 8px" }}
                        onChange={(e) => {
                          const c = clients.find((item) => item.id === e.target.value);
                          if (c) {
                            setProposalForm({
                              ...proposalForm,
                              clientName: c.name,
                              companyName: c.company || c.name,
                              currency: c.client_type === "international" ? "USD" : "INR",
                            });
                          }
                        }}
                      >
                        <option value="">⚡ Autofill from CRM...</option>
                        {clients.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} {c.company ? `(${c.company})` : ""}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="form-group">
                    <label className="form-label">Client / Company Name *</label>
                    <input
                      className="form-input"
                      value={proposalForm.clientName}
                      onChange={(e) => setProposalForm({ ...proposalForm, clientName: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Primary Business Goal *</label>
                    <textarea
                      className="form-textarea"
                      rows={2}
                      value={proposalForm.projectGoal}
                      onChange={(e) => setProposalForm({ ...proposalForm, projectGoal: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Key Deliverables *</label>
                    <textarea
                      className="form-textarea"
                      rows={3}
                      value={proposalForm.deliverables}
                      onChange={(e) => setProposalForm({ ...proposalForm, deliverables: e.target.value })}
                    />
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                    <div className="form-group">
                      <label className="form-label">Budget *</label>
                      <input
                        className="form-input"
                        value={proposalForm.budget}
                        onChange={(e) => setProposalForm({ ...proposalForm, budget: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Timeline *</label>
                      <input
                        className="form-input"
                        value={proposalForm.timeline}
                        onChange={(e) => setProposalForm({ ...proposalForm, timeline: e.target.value })}
                      />
                    </div>
                  </div>

                  <button
                    className="btn btn-primary"
                    style={{ width: "100%", marginTop: 8 }}
                    disabled={generatingProposal}
                    onClick={handleGenerateProposal}
                  >
                    {generatingProposal ? "🤖 Drafting Proposal..." : `⚡ Generate SOW with ${settings.activeProvider.toUpperCase()}`}
                  </button>
                </div>

                <div className="card" style={{ display: "flex", flexDirection: "column" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                    <h3 style={{ margin: 0, fontSize: "1.1rem" }}>Generated Proposal</h3>
                    {generatedProposal && (
                      <div style={{ display: "flex", gap: 8 }}>
                        <button
                          className="btn btn-secondary"
                          style={{ fontSize: "0.78rem", padding: "4px 10px" }}
                          onClick={() => {
                            navigator.clipboard.writeText(generatedProposal);
                            alert("Copied proposal to clipboard!");
                          }}
                        >
                          📋 Copy
                        </button>
                        {onNavigate && (
                          <button
                            className="btn btn-primary"
                            style={{ fontSize: "0.78rem", padding: "4px 10px" }}
                            onClick={() => onNavigate("documents")}
                          >
                            📄 Open in Documents
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div
                    style={{
                      flex: 1,
                      minHeight: 400,
                      background: "rgba(7, 5, 17, 0.6)",
                      border: "1px solid var(--border-subtle)",
                      borderRadius: 8,
                      padding: 16,
                      overflowY: "auto",
                      fontFamily: "monospace",
                      fontSize: "0.85rem",
                      lineHeight: 1.6,
                      whiteSpace: "pre-wrap",
                      color: generatedProposal ? "var(--text-primary)" : "var(--text-secondary)",
                    }}
                  >
                    {generatingProposal ? (
                      <div style={{ textAlign: "center", padding: "80px 20px" }}>
                        <div style={{ fontSize: "2rem", marginBottom: 12 }}>⚡</div>
                        <div>Generating high-converting proposal...</div>
                        <div style={{ fontSize: "0.75rem", color: "var(--accent-cyan-glow)", marginTop: 6 }}>
                          Active Provider: {settings.activeProvider}
                        </div>
                      </div>
                    ) : generatedProposal ? (
                      generatedProposal
                    ) : (
                      "Fill in the deal parameters and click 'Generate SOW' to run the agent."
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Workflow 2: Expense Bookkeeper */}
            {agentModule === "expense" && (
              <div className="animate-fade-in" style={{ display: "grid", gridTemplateColumns: "1.2fr 1.2fr", gap: 20 }}>
                <div className="card">
                  <h3 style={{ margin: "0 0 6px 0", fontSize: "1.1rem" }}>AI Expense Categorizer</h3>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.82rem", marginBottom: 16 }}>
                    Describe any expense in plain English. The model analyzes Indian GST rules (SAC codes) and Tally double-entry charts of accounts.
                  </p>

                  <div className="form-group">
                    <label className="form-label">Expense Description *</label>
                    <textarea
                      className="form-textarea"
                      rows={3}
                      value={expenseDesc}
                      onChange={(e) => setExpenseDesc(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Amount (₹) *</label>
                    <input
                      className="form-input"
                      type="number"
                      value={expenseAmount}
                      onChange={(e) => setExpenseAmount(parseFloat(e.target.value) || 0)}
                    />
                  </div>

                  <button
                    className="btn btn-primary"
                    style={{ width: "100%", marginTop: 8 }}
                    disabled={categorizingExpense}
                    onClick={handleCategorizeExpense}
                  >
                    {categorizingExpense ? "🤖 Analyzing..." : "⚡ Categorize Expense with AI"}
                  </button>
                </div>

                <div className="card">
                  <h3 style={{ margin: "0 0 14px 0", fontSize: "1.1rem" }}>Double-Entry Voucher</h3>
                  {expenseResult ? (
                    <div>
                      <div
                        style={{
                          background: "var(--bg-main)",
                          border: "1px solid var(--border-subtle)",
                          borderRadius: 8,
                          padding: 16,
                          marginBottom: 16,
                        }}
                      >
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
                          <div>
                            <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>DEBIT ACCOUNT</div>
                            <div style={{ fontWeight: 700, color: "var(--accent-cyan-glow)", fontSize: "0.95rem" }}>
                              {expenseResult.debitAccount}
                            </div>
                          </div>
                          <div>
                            <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>CREDIT ACCOUNT</div>
                            <div style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "0.95rem" }}>
                              {expenseResult.creditAccount}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, borderTop: "1px solid var(--border-subtle)", paddingTop: 12 }}>
                          <div>
                            <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>SAC CODE</div>
                            <div style={{ fontWeight: 600 }}>{expenseResult.sacCode}</div>
                          </div>
                          <div>
                            <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>GST RATE</div>
                            <div style={{ fontWeight: 600 }}>{expenseResult.gstRate}% GST</div>
                          </div>
                        </div>

                        <div style={{ marginTop: 12, fontSize: "0.82rem", color: "var(--text-secondary)", lineHeight: 1.5 }}>
                          <strong>Reasoning:</strong> {expenseResult.explanation}
                        </div>
                      </div>

                      {postedToLedger ? (
                        <div
                          style={{
                            padding: 12,
                            borderRadius: 8,
                            background: "rgba(16, 185, 129, 0.15)",
                            border: "1px solid var(--success)",
                            color: "var(--success)",
                            textAlign: "center",
                            fontSize: "0.88rem",
                            fontWeight: 600,
                          }}
                        >
                          ✓ Journal Voucher posted to Tally Ledger!
                        </div>
                      ) : (
                        <button className="btn btn-primary" style={{ width: "100%" }} onClick={handlePostToLedger}>
                          ⚡ Post Directly to Tally Ledger
                        </button>
                      )}
                    </div>
                  ) : (
                    <div style={{ color: "var(--text-secondary)", fontSize: "0.85rem", padding: "40px 0", textAlign: "center" }}>
                      Enter an expense description on the left and click 'Categorize Expense'.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Workflow 3: Contract Scanner */}
            {agentModule === "contract" && (
              <div className="animate-fade-in" style={{ display: "grid", gridTemplateColumns: "1.1fr 1.4fr", gap: 20 }}>
                <div className="card">
                  <h3 style={{ margin: "0 0 6px 0", fontSize: "1.1rem" }}>Contract &amp; DPDP Auditor</h3>
                  <div className="form-group">
                    <label className="form-label">Contract Clauses to Audit *</label>
                    <textarea
                      className="form-textarea"
                      rows={12}
                      value={contractText}
                      onChange={(e) => setContractText(e.target.value)}
                    />
                  </div>
                  <button
                    className="btn btn-primary"
                    style={{ width: "100%" }}
                    disabled={reviewingContract}
                    onClick={handleReviewContract}
                  >
                    {reviewingContract ? "🤖 Auditing Clauses..." : "🛡️ Audit Clauses with AI"}
                  </button>
                </div>

                <div className="card">
                  <h3 style={{ margin: "0 0 14px 0", fontSize: "1.1rem" }}>Risk &amp; Compliance Report</h3>
                  <div
                    style={{
                      minHeight: 400,
                      background: "rgba(7, 5, 17, 0.6)",
                      border: "1px solid var(--border-subtle)",
                      borderRadius: 8,
                      padding: 16,
                      overflowY: "auto",
                      fontFamily: "monospace",
                      fontSize: "0.85rem",
                      lineHeight: 1.6,
                      whiteSpace: "pre-wrap",
                      color: contractReview ? "var(--text-primary)" : "var(--text-secondary)",
                    }}
                  >
                    {reviewingContract ? "Auditing contract terms..." : contractReview || "Click 'Audit Clauses' to review."}
                  </div>
                </div>
              </div>
            )}

            {/* Workflow 4: Chat Terminal */}
            {agentModule === "chat" && (
              <div
                className="card animate-fade-in"
                style={{ height: "calc(100vh - 240px)", display: "flex", flexDirection: "column", padding: 0 }}
              >
                <div style={{ flex: 1, overflowY: "auto", padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
                  {chatMessages.map((msg) => (
                    <div
                      key={msg.id}
                      style={{
                        alignSelf: msg.role === "user" ? "flex-end" : "flex-start",
                        maxWidth: "75%",
                        background:
                          msg.role === "user"
                            ? "linear-gradient(135deg, #246BFF 0%, #762BFF 100%)"
                            : "var(--bg-main)",
                        border: msg.role === "assistant" ? "1px solid var(--border-subtle)" : "none",
                        borderRadius: 12,
                        padding: "12px 16px",
                        fontSize: "0.88rem",
                        lineHeight: 1.5,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 4 }}>
                        <span style={{ fontSize: "0.72rem", fontWeight: 700, opacity: 0.8 }}>
                          {msg.role === "user" ? "You" : "AutoXcloser Agent"}
                        </span>
                        <span style={{ fontSize: "0.68rem", opacity: 0.6 }}>{msg.timestamp}</span>
                      </div>
                      <div style={{ whiteSpace: "pre-wrap" }}>{msg.content}</div>
                      {msg.modelUsed && (
                        <div style={{ fontSize: "0.68rem", opacity: 0.6, marginTop: 6 }}>
                          Model: {msg.modelUsed} ({msg.provider})
                        </div>
                      )}
                    </div>
                  ))}
                  {isChatThinking && (
                    <div
                      style={{
                        alignSelf: "flex-start",
                        background: "var(--bg-main)",
                        border: "1px solid var(--border-subtle)",
                        borderRadius: 12,
                        padding: "10px 16px",
                        fontSize: "0.85rem",
                        color: "var(--accent-cyan-glow)",
                      }}
                    >
                      ⚡ Model is thinking...
                    </div>
                  )}
                </div>

                <form
                  onSubmit={handleSendChat}
                  style={{
                    borderTop: "1px solid var(--border-subtle)",
                    padding: 14,
                    display: "flex",
                    gap: 10,
                    background: "var(--bg-card)",
                  }}
                >
                  <input
                    className="form-input"
                    placeholder="Ask about pipeline conversion, client proposals, or accounting compliance..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    style={{ flex: 1 }}
                  />
                  <button type="submit" className="btn btn-primary" disabled={isChatThinking || !chatInput.trim()}>
                    Send
                  </button>
                </form>
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 2: MODEL PROVIDERS ==================== */}
        {activeTab === "providers" && (
          <div className="animate-fade-in" style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 24 }}>
            <div>
              {/* Provider Selection Tabs */}
              <div style={{ display: "flex", gap: 6, marginBottom: 16, flexWrap: "wrap" }}>
                {[
                  { id: "lmstudio", label: "💻 LM Studio (Local)" },
                  { id: "gemini", label: "✨ Google Gemini API" },
                  { id: "openrouter", label: "🌐 OpenRouter.ai" },
                  { id: "openai", label: "🟢 OpenAI Official" },
                  { id: "claude", label: "🟣 Anthropic Claude" },
                  { id: "custom_openai", label: "⚡ Custom OpenAI API" },
                ].map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setCloudProviderTab(p.id as any)}
                    className="btn btn-secondary"
                    style={{
                      padding: "6px 12px",
                      fontSize: "0.8rem",
                      background: cloudProviderTab === p.id ? "rgba(118, 43, 255, 0.25)" : "var(--bg-card)",
                      borderColor: cloudProviderTab === p.id ? "var(--accent-electric-violet)" : "var(--border-subtle)",
                      color: cloudProviderTab === p.id ? "var(--text-primary)" : "var(--text-secondary)",
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* ACTIVE PROVIDER PICKER */}
              <div
                style={{
                  background: "var(--bg-card)",
                  padding: "12px 16px",
                  borderRadius: 8,
                  border: "1px solid var(--border-subtle)",
                  marginBottom: 16,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>ACTIVE SYSTEM-WIDE AI PROVIDER</div>
                  <div style={{ fontWeight: 700, color: "var(--accent-cyan-glow)", fontSize: "1rem" }}>
                    {settings.activeProvider.toUpperCase()}
                  </div>
                </div>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    const updated = { ...settings, activeProvider: cloudProviderTab };
                    setSettings(updated);
                    saveAISettings(updated);
                  }}
                  style={{ fontSize: "0.8rem", padding: "6px 14px" }}
                >
                  Set {cloudProviderTab.toUpperCase()} as Active
                </button>
              </div>

              {/* 1. LM STUDIO LOCAL TAB */}
              {cloudProviderTab === "lmstudio" && (
                <div className="card">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                    <h3 style={{ margin: 0 }}>LM Studio (Bionic) Configuration</h3>
                    <button
                      className="btn btn-secondary"
                      onClick={handleAutoDetectPort}
                      disabled={isAutoDetecting}
                      style={{ fontSize: "0.75rem", padding: "4px 10px" }}
                    >
                      {isAutoDetecting ? "Detecting..." : "⚡ Auto-Detect Port"}
                    </button>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Local Server Endpoint *</label>
                    <div style={{ display: "flex", gap: 8 }}>
                      <input
                        className="form-input"
                        value={settings.lmstudio.endpoint}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            lmstudio: { ...settings.lmstudio, endpoint: e.target.value },
                          })
                        }
                        placeholder="http://localhost:1235/v1"
                      />
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={isTesting}
                        onClick={checkLMStudio}
                        style={{ whiteSpace: "nowrap" }}
                      >
                        {isTesting ? "Checking..." : "🔄 Refresh Models"}
                      </button>
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">
                      Active Model ({lmModels.length} downloaded models found) *
                    </label>
                    {lmModels.length > 0 ? (
                      <select
                        className="form-select"
                        value={settings.lmstudio.activeModel}
                        onChange={(e) => {
                          const updated = {
                            ...settings,
                            lmstudio: { ...settings.lmstudio, activeModel: e.target.value },
                          };
                          setSettings(updated);
                          saveAISettings(updated);
                        }}
                      >
                        {lmModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.id})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        className="form-input"
                        placeholder="e.g. phonon-40m-multilingual or mistral-7b"
                        value={settings.lmstudio.activeModel}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            lmstudio: { ...settings.lmstudio, activeModel: e.target.value },
                          })
                        }
                      />
                    )}
                  </div>
                </div>
              )}

              {/* 2. GOOGLE GEMINI TAB */}
              {cloudProviderTab === "gemini" && (
                <div className="card">
                  <h3 style={{ margin: "0 0 10px 0" }}>Google Gemini API</h3>
                  <div className="form-group">
                    <label className="form-label">Google AI Studio API Key *</label>
                    <input
                      className="form-input"
                      type="password"
                      placeholder="AIzaSy..."
                      value={settings.gemini.apiKey}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          gemini: { ...settings.gemini, apiKey: e.target.value },
                        })
                      }
                    />
                    <div style={{ fontSize: "0.75rem", color: "var(--accent-cyan-glow)", marginTop: 4 }}>
                      Get your free Gemini API key at:{" "}
                      <a href="https://aistudio.google.com" target="_blank" rel="noreferrer" style={{ color: "var(--accent-cyan-glow)" }}>
                        aistudio.google.com
                      </a>
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Gemini Model</label>
                    <select
                      className="form-select"
                      value={settings.gemini.model}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          gemini: { ...settings.gemini, model: e.target.value },
                        })
                      }
                    >
                      <option value="gemini-2.5-flash">Gemini 2.5 Flash (Ultra-Fast &amp; Accurate)</option>
                      <option value="gemini-2.5-pro">Gemini 2.5 Pro (Deep Reasoning)</option>
                      <option value="gemini-1.5-flash">Gemini 1.5 Flash</option>
                      <option value="gemini-1.5-pro">Gemini 1.5 Pro</option>
                    </select>
                  </div>
                </div>
              )}

              {/* 3. OPENROUTER TAB */}
              {cloudProviderTab === "openrouter" && (
                <div className="card">
                  <h3 style={{ margin: "0 0 10px 0" }}>OpenRouter.ai Universal Gateway</h3>
                  <div className="form-group">
                    <label className="form-label">OpenRouter API Key *</label>
                    <input
                      className="form-input"
                      type="password"
                      placeholder="sk-or-v1-..."
                      value={settings.openrouter.apiKey}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          openrouter: { ...settings.openrouter, apiKey: e.target.value },
                        })
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Model Identifier</label>
                    <input
                      className="form-input"
                      value={settings.openrouter.model}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          openrouter: { ...settings.openrouter, model: e.target.value },
                        })
                      }
                      placeholder="anthropic/claude-3.5-sonnet"
                    />
                  </div>
                </div>
              )}

              {/* 4. OPENAI OFFICIAL TAB */}
              {cloudProviderTab === "openai" && (
                <div className="card">
                  <h3 style={{ margin: "0 0 10px 0" }}>OpenAI Official API</h3>
                  <div className="form-group">
                    <label className="form-label">OpenAI API Key *</label>
                    <input
                      className="form-input"
                      type="password"
                      placeholder="sk-..."
                      value={settings.openai.apiKey}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          openai: { ...settings.openai, apiKey: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Model</label>
                    <select
                      className="form-select"
                      value={settings.openai.model}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          openai: { ...settings.openai, model: e.target.value },
                        })
                      }
                    >
                      <option value="gpt-4o">GPT-4o (Omni Flagship)</option>
                      <option value="gpt-4o-mini">GPT-4o Mini (Fast &amp; Cheap)</option>
                      <option value="o3-mini">o3-mini (High Reasoning)</option>
                    </select>
                  </div>
                </div>
              )}

              {/* 5. ANTHROPIC CLAUDE TAB */}
              {cloudProviderTab === "claude" && (
                <div className="card">
                  <h3 style={{ margin: "0 0 10px 0" }}>Anthropic Claude API</h3>
                  <div className="form-group">
                    <label className="form-label">Claude API Key *</label>
                    <input
                      className="form-input"
                      type="password"
                      placeholder="sk-ant-..."
                      value={settings.claude.apiKey}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          claude: { ...settings.claude, apiKey: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Model</label>
                    <select
                      className="form-select"
                      value={settings.claude.model}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          claude: { ...settings.claude, model: e.target.value },
                        })
                      }
                    >
                      <option value="claude-3-5-sonnet-20241022">Claude 3.5 Sonnet</option>
                      <option value="claude-3-5-haiku-20241022">Claude 3.5 Haiku</option>
                    </select>
                  </div>
                </div>
              )}

              {/* 6. CUSTOM OPENAI-COMPATIBLE TAB */}
              {cloudProviderTab === "custom_openai" && (
                <div className="card">
                  <h3 style={{ margin: "0 0 10px 0" }}>Custom OpenAI-Compatible API</h3>
                  <div className="form-group">
                    <label className="form-label">Base URL *</label>
                    <input
                      className="form-input"
                      placeholder="https://api.groq.com/openai/v1"
                      value={settings.customOpenai.baseUrl}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          customOpenai: { ...settings.customOpenai, baseUrl: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">API Key (if required)</label>
                    <input
                      className="form-input"
                      type="password"
                      placeholder="gsk_... or custom key"
                      value={settings.customOpenai.apiKey}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          customOpenai: { ...settings.customOpenai, apiKey: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Model Name *</label>
                    <input
                      className="form-input"
                      placeholder="llama-3.3-70b-versatile or custom-model"
                      value={settings.customOpenai.model}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          customOpenai: { ...settings.customOpenai, model: e.target.value },
                        })
                      }
                    />
                  </div>
                </div>
              )}

              <button className="btn btn-primary" onClick={handleSaveSettings} style={{ width: "100%", marginTop: 16 }}>
                Save AI Settings
              </button>
            </div>

            {/* Quick Status / Help Panel */}
            <div>
              <div className="card" style={{ background: "rgba(23, 16, 42, 0.8)", border: "1px solid var(--border-subtle)" }}>
                <h4 style={{ margin: "0 0 12px 0", color: "var(--accent-cyan-glow)" }}>Configured Credentials Summary</h4>
                <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: "0.82rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>LM Studio Endpoint:</span>
                    <strong style={{ color: "var(--text-primary)" }}>{settings.lmstudio.endpoint}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Google Gemini Key:</span>
                    <span>{maskApiKey(settings.gemini.apiKey)}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>OpenRouter Key:</span>
                    <span>{maskApiKey(settings.openrouter.apiKey)}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>OpenAI Key:</span>
                    <span>{maskApiKey(settings.openai.apiKey)}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Claude Key:</span>
                    <span>{maskApiKey(settings.claude.apiKey)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 3: MCP CLIENTS CONNECTOR ==================== */}
        {activeTab === "mcp" && (
          <div className="animate-fade-in" style={{ display: "grid", gridTemplateColumns: "1.2fr 1.6fr", gap: 24 }}>
            <div className="card">
              <h3 style={{ margin: "0 0 6px 0" }}>External MCP Clients</h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.82rem", marginBottom: 16 }}>
                AutoXcloser includes an embedded <strong>Model Context Protocol (MCP)</strong> server over stdio. Connect your external AI coding assistants directly into your local CRM &amp; Tally ledger!
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {mcpTemplates.map((t) => (
                  <button
                    key={t.clientId}
                    onClick={() => setSelectedMcpClient(t.clientId)}
                    className="btn btn-secondary"
                    style={{
                      justifyContent: "flex-start",
                      padding: "10px 14px",
                      textAlign: "left",
                      background: selectedMcpClient === t.clientId ? "rgba(118, 43, 255, 0.25)" : "var(--bg-main)",
                      borderColor: selectedMcpClient === t.clientId ? "var(--accent-electric-violet)" : "var(--border-subtle)",
                      color: selectedMcpClient === t.clientId ? "var(--text-primary)" : "var(--text-secondary)",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: "0.9rem" }}>{t.clientName}</div>
                      <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>{t.configFilePath}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <h3 style={{ margin: 0, fontSize: "1.1rem" }}>{activeTemplate.clientName} Connection</h3>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    navigator.clipboard.writeText(activeTemplate.snippet);
                    alert(`Copied ${activeTemplate.clientName} configuration snippet to clipboard!`);
                  }}
                  style={{ fontSize: "0.78rem", padding: "4px 10px" }}
                >
                  📋 Copy Configuration
                </button>
              </div>

              <div
                style={{
                  background: "rgba(57, 217, 255, 0.08)",
                  border: "1px solid rgba(57, 217, 255, 0.25)",
                  padding: "10px 14px",
                  borderRadius: 8,
                  fontSize: "0.82rem",
                  color: "var(--accent-cyan-glow)",
                  marginBottom: 14,
                }}
              >
                <strong>Setup Instructions:</strong> {activeTemplate.instructions}
              </div>

              <div className="form-group">
                <label className="form-label">Configuration Snippet ({activeTemplate.format.toUpperCase()})</label>
                <textarea
                  className="form-textarea"
                  rows={14}
                  readOnly
                  value={activeTemplate.snippet}
                  style={{ fontFamily: "monospace", fontSize: "0.82rem", lineHeight: 1.5 }}
                />
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 4: SECURITY & DPDP AUDIT ==================== */}
        {activeTab === "security" && (
          <div className="animate-fade-in">
            <div
              className="card"
              style={{
                marginBottom: 20,
                background: "linear-gradient(135deg, rgba(23, 16, 42, 0.9) 0%, rgba(16, 11, 32, 0.9) 100%)",
                border: "1px solid rgba(16, 185, 129, 0.4)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <h2 style={{ margin: "0 0 4px 0", fontSize: "1.3rem" }}>
                    Security &amp; Isolation Audit: {securityReport.overallStatus === "secure" ? "🟢 PASSING (100%)" : "🟡 ATTENTION"}
                  </h2>
                  <div style={{ color: "var(--text-secondary)", fontSize: "0.85rem" }}>
                    Complies with: <strong>{securityReport.complianceStandard}</strong>
                  </div>
                </div>
                <div
                  style={{
                    background: "rgba(16, 185, 129, 0.2)",
                    border: "1px solid var(--success)",
                    color: "var(--success)",
                    padding: "8px 16px",
                    borderRadius: 20,
                    fontWeight: 700,
                  }}
                >
                  {securityReport.passedCount} of {securityReport.totalChecks} Controls Verified
                </div>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              {securityReport.items.map((check) => (
                <div
                  key={check.id}
                  className="card"
                  style={{
                    borderLeft: `4px solid ${
                      check.status === "pass" ? "var(--success)" : check.status === "warn" ? "var(--warning)" : "var(--error)"
                    }`,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <h4 style={{ margin: 0, fontSize: "0.95rem" }}>{check.title}</h4>
                    <span
                      style={{
                        fontSize: "0.7rem",
                        padding: "2px 8px",
                        borderRadius: 8,
                        fontWeight: 700,
                        background:
                          check.status === "pass"
                            ? "rgba(16, 185, 129, 0.15)"
                            : "rgba(239, 68, 68, 0.15)",
                        color: check.status === "pass" ? "var(--success)" : "var(--error)",
                      }}
                    >
                      {check.status.toUpperCase()}
                    </span>
                  </div>
                  <p style={{ margin: "0 0 8px 0", color: "var(--text-secondary)", fontSize: "0.82rem", lineHeight: 1.5 }}>
                    {check.description}
                  </p>
                  {check.remediation && (
                    <div style={{ fontSize: "0.78rem", color: "var(--warning)" }}>
                      <strong>Remediation:</strong> {check.remediation}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
