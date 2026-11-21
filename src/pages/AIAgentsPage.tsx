/**
 * AutoXcloser — Agentic AI & Local Model Hub (Phase 4)
 * 
 * Features:
 * - Direct integration with LM Studio (Bionic) over http://127.0.0.1:1234/v1
 * - Dynamic discovery and selection of downloaded local models (Llama, Mistral, DeepSeek, Qwen)
 * - Autonomous Workflows:
 *   1. Proposal & SOW Auto-Drafter (1-click export to Smart Documents)
 *   2. Smart Tally Bookkeeper (Categorizes expenses & posts directly to General Ledger)
 *   3. Contract & DPDP Act Compliance Scanner
 *   4. Agent Chat Assistant with CRM Context
 * - Fallback support for Ollama, OpenRouter, and Google Gemini
 */

import React, { useEffect, useState } from "react";
import {
  getAISettings,
  saveAISettings,
  testLMStudioConnection,
  generateWithAI,
  agentDraftProposal,
  agentCategorizeExpense,
  agentReviewContract,
} from "../lib/ai/aiStore";
import type {
  AISettings,
  AIModelInfo,
  ProposalDraftRequest,
  ExpenseCategorizationResult,
  AgentChatMessage,
} from "../lib/ai/types";
import { listClients, createJournalEntry, type Client } from "../lib/api";

export default function AIAgentsPage({ onNavigate }: { onNavigate?: (view: string) => void }) {
  const [settings, setSettings] = useState<AISettings>(getAISettings());
  const [activeTab, setActiveTab] = useState<"agents" | "settings">("agents");
  const [agentModule, setAgentModule] = useState<"proposal" | "expense" | "contract" | "chat">("proposal");

  // LM Studio Status
  const [isTesting, setIsTesting] = useState(false);
  const [lmConnected, setLmConnected] = useState<boolean>(false);
  const [lmLatency, setLmLatency] = useState<number | null>(null);
  const [lmModels, setLmModels] = useState<AIModelInfo[]>([]);
  const [lmError, setLmError] = useState<string | null>(null);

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
        "Hello! I am your AutoXcloser Agent. I'm connected to your local LM Studio model. Ask me to draft proposals, analyze client pipeline conversion, or audit business contracts.",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [isChatThinking, setIsChatThinking] = useState(false);

  useEffect(() => {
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
      setLmError(res.error || "Could not reach LM Studio on port 1234");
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
  };

  const handleSaveSettings = () => {
    saveAISettings(settings);
    checkLMStudio();
  };

  // Run Proposal Drafter
  const handleGenerateProposal = async () => {
    setGeneratingProposal(true);
    try {
      const text = await agentDraftProposal(proposalForm);
      setGeneratedProposal(text);
    } catch (err: any) {
      alert(err.message || "Proposal generation failed. Please check LM Studio connection.");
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
      alert(err.message || "Categorization failed. Please check LM Studio connection.");
    } finally {
      setCategorizingExpense(false);
    }
  };

  // Post Categorized Expense to General Ledger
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
      console.error("Error posting to ledger:", err);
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
      alert(err.message || "Contract review failed. Please check LM Studio connection.");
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

  return (
    <>
      {/* Top Header */}
      <div className="main-header no-print">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h1>Agentic AI &amp; Local Model Hub</h1>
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
              Phase 4 Powered
            </span>
          </div>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: "4px 0 0 0" }}>
            Autonomous Proposal Drafter, Tally AI Bookkeeper &amp; Contract Auditing powered by LM Studio (Bionic)
          </p>
        </div>

        {/* Live LM Studio Status Pill */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div
            onClick={() => setActiveTab("settings")}
            style={{
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 14px",
              borderRadius: 20,
              fontSize: "0.82rem",
              fontWeight: 600,
              background: lmConnected ? "rgba(16, 185, 129, 0.12)" : "rgba(239, 68, 68, 0.12)",
              border: `1px solid ${lmConnected ? "rgba(16, 185, 129, 0.4)" : "rgba(239, 68, 68, 0.4)"}`,
              color: lmConnected ? "var(--success)" : "var(--error)",
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: lmConnected ? "var(--success)" : "var(--error)",
                boxShadow: lmConnected ? "0 0 8px var(--success)" : "none",
              }}
            />
            {lmConnected ? (
              <span>
                LM Studio Online ({lmLatency}ms) · {lmModels.length} Model{lmModels.length === 1 ? "" : "s"}
              </span>
            ) : (
              <span>LM Studio Offline · Click to Setup</span>
            )}
          </div>

          <button
            className={`btn ${activeTab === "settings" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setActiveTab(activeTab === "agents" ? "settings" : "agents")}
            style={{ fontSize: "0.85rem", padding: "8px 14px" }}
          >
            {activeTab === "agents" ? "⚙️ Model Settings" : "⚡ AI Workflows"}
          </button>
        </div>
      </div>

      <div className="main-body">
        {/* TAB 1: WORKFLOW AGENTS */}
        {activeTab === "agents" && (
          <div>
            {/* Agent Sub-navigation */}
            <div
              style={{
                display: "flex",
                gap: 8,
                marginBottom: 20,
                borderBottom: "1px solid var(--border-subtle)",
                paddingBottom: 12,
              }}
            >
              {[
                { id: "proposal", label: "📄 Proposal & SOW Drafter", icon: "📄" },
                { id: "expense", label: "📊 Smart Tally Bookkeeper", icon: "📊" },
                { id: "contract", label: "🛡️ Contract & DPDP Auditor", icon: "🛡️" },
                { id: "chat", label: "💬 Agent Chat Terminal", icon: "💬" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setAgentModule(tab.id as any)}
                  className="btn btn-secondary"
                  style={{
                    padding: "8px 16px",
                    fontSize: "0.85rem",
                    background: agentModule === tab.id ? "rgba(118, 43, 255, 0.25)" : "var(--bg-card)",
                    borderColor: agentModule === tab.id ? "var(--accent-electric-violet)" : "var(--border-subtle)",
                    color: agentModule === tab.id ? "var(--text-primary)" : "var(--text-secondary)",
                    fontWeight: agentModule === tab.id ? 600 : 500,
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Offline warning if LM Studio is not reachable */}
            {!lmConnected && (
              <div
                style={{
                  background: "rgba(245, 158, 11, 0.12)",
                  border: "1px solid rgba(245, 158, 11, 0.35)",
                  borderRadius: 10,
                  padding: "14px 18px",
                  marginBottom: 20,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: "0.85rem",
                  color: "var(--warning)",
                }}
              >
                <div>
                  <strong>⚡ LM Studio Local Server is not running right now.</strong>
                  <div style={{ marginTop: 4, color: "var(--text-secondary)", fontSize: "0.8rem" }}>
                    To run agent actions offline for free: Open LM Studio (Bionic) $\rightarrow$ go to Local Server tab $\rightarrow$ click <strong>Start Server</strong> on port 1234.
                  </div>
                </div>
                <button
                  className="btn btn-secondary"
                  onClick={checkLMStudio}
                  disabled={isTesting}
                  style={{ fontSize: "0.8rem", whiteSpace: "nowrap" }}
                >
                  {isTesting ? "Checking..." : "🔄 Test Connection"}
                </button>
              </div>
            )}

            {/* SUB-MODULE 1: PROPOSAL DRAFTER */}
            {agentModule === "proposal" && (
              <div className="animate-fade-in" style={{ display: "grid", gridTemplateColumns: "1.1fr 1.4fr", gap: 20 }}>
                {/* Proposal Inputs */}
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
                      <label className="form-label">Investment Budget *</label>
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

                  <div className="form-group">
                    <label className="form-label">Special Conditions / Compliance</label>
                    <input
                      className="form-input"
                      value={proposalForm.specialConditions}
                      onChange={(e) => setProposalForm({ ...proposalForm, specialConditions: e.target.value })}
                    />
                  </div>

                  <button
                    className="btn btn-primary"
                    style={{ width: "100%", marginTop: 8 }}
                    disabled={generatingProposal}
                    onClick={handleGenerateProposal}
                  >
                    {generatingProposal ? "🤖 LM Studio Agent Drafting..." : "⚡ Generate SOW Proposal with LM Studio"}
                  </button>
                </div>

                {/* Proposal Output */}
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
                        <div>LM Studio is generating your high-ticket proposal...</div>
                        <div style={{ fontSize: "0.75rem", color: "var(--accent-cyan-glow)", marginTop: 6 }}>
                          Active Model: {settings.lmstudio.activeModel || "Local Model"}
                        </div>
                      </div>
                    ) : generatedProposal ? (
                      generatedProposal
                    ) : (
                      "Fill in the deal parameters on the left and click 'Generate SOW Proposal' to watch LM Studio create a structured, contract-grade proposal."
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* SUB-MODULE 2: TALLY BOOKKEEPER */}
            {agentModule === "expense" && (
              <div className="animate-fade-in" style={{ display: "grid", gridTemplateColumns: "1.2fr 1.2fr", gap: 20 }}>
                {/* Expense Inputs */}
                <div className="card">
                  <h3 style={{ margin: "0 0 6px 0", fontSize: "1.1rem" }}>AI Expense Categorizer</h3>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.82rem", marginBottom: 16 }}>
                    Describe any business agency expense in plain English. LM Studio analyzes Indian GST rules (SAC codes) and Tally double-entry charts of accounts.
                  </p>

                  <div className="form-group">
                    <label className="form-label">Expense Description *</label>
                    <textarea
                      className="form-textarea"
                      rows={3}
                      value={expenseDesc}
                      onChange={(e) => setExpenseDesc(e.target.value)}
                      placeholder="e.g. Paid $250 to AWS for hosting & OpenAI API credits"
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
                    {categorizingExpense ? "🤖 LM Studio Analyzing..." : "⚡ Categorize Expense with AI"}
                  </button>
                </div>

                {/* Categorization Result */}
                <div className="card">
                  <h3 style={{ margin: "0 0 14px 0", fontSize: "1.1rem" }}>Double-Entry Voucher Proposal</h3>

                  {categorizingExpense ? (
                    <div style={{ textAlign: "center", padding: "60px 20px" }}>
                      <div style={{ fontSize: "2rem", marginBottom: 12 }}>📊</div>
                      <div>Categorizing transaction according to Indian accounting standards...</div>
                    </div>
                  ) : expenseResult ? (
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
                            <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>DEBIT ACCOUNT (Expense)</div>
                            <div style={{ fontWeight: 700, color: "var(--accent-cyan-glow)", fontSize: "0.95rem" }}>
                              {expenseResult.debitAccount}
                            </div>
                          </div>
                          <div>
                            <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>CREDIT ACCOUNT (Payment)</div>
                            <div style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "0.95rem" }}>
                              {expenseResult.creditAccount}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, borderTop: "1px solid var(--border-subtle)", paddingTop: 12 }}>
                          <div>
                            <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>SAC / HSN CODE</div>
                            <div style={{ fontWeight: 600 }}>{expenseResult.sacCode}</div>
                          </div>
                          <div>
                            <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>APPLICABLE GST</div>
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
                          ✓ Journal Voucher successfully posted to General Ledger!
                        </div>
                      ) : (
                        <button
                          className="btn btn-primary"
                          style={{ width: "100%" }}
                          onClick={handlePostToLedger}
                        >
                          ⚡ Post Directly to Tally Ledger
                        </button>
                      )}
                    </div>
                  ) : (
                    <div style={{ color: "var(--text-secondary)", fontSize: "0.85rem", padding: "40px 0", textAlign: "center" }}>
                      Enter an expense description on the left and click 'Categorize Expense' to generate the double-entry voucher.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SUB-MODULE 3: CONTRACT SCANNER */}
            {agentModule === "contract" && (
              <div className="animate-fade-in" style={{ display: "grid", gridTemplateColumns: "1.1fr 1.4fr", gap: 20 }}>
                <div className="card">
                  <h3 style={{ margin: "0 0 6px 0", fontSize: "1.1rem" }}>Contract &amp; DPDP Compliance Auditor</h3>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.82rem", marginBottom: 14 }}>
                    Paste contract clauses or custom terms. LM Studio will audit them against India's DPDP Act 2023, AI liability, and IP protection.
                  </p>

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
                    {reviewingContract ? "🤖 Auditing Clauses..." : "🛡️ Audit Clauses with LM Studio"}
                  </button>
                </div>

                <div className="card">
                  <h3 style={{ margin: "0 0 14px 0", fontSize: "1.1rem" }}>Audit &amp; Risk Report</h3>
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
                    {reviewingContract
                      ? "Auditing contract terms with LM Studio local model..."
                      : contractReview || "Click 'Audit Clauses with LM Studio' to review legal risks."}
                  </div>
                </div>
              </div>
            )}

            {/* SUB-MODULE 4: CHAT TERMINAL */}
            {agentModule === "chat" && (
              <div
                className="card animate-fade-in"
                style={{ height: "calc(100vh - 240px)", display: "flex", flexDirection: "column", padding: 0 }}
              >
                {/* Chat Message List */}
                <div
                  style={{
                    flex: 1,
                    overflowY: "auto",
                    padding: 20,
                    display: "flex",
                    flexDirection: "column",
                    gap: 14,
                  }}
                >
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
                          Model: {msg.modelUsed}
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
                      ⚡ LM Studio is thinking...
                    </div>
                  )}
                </div>

                {/* Chat Input Bar */}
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

        {/* TAB 2: LM STUDIO & MODEL SETTINGS */}
        {activeTab === "settings" && (
          <div className="animate-fade-in" style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 24 }}>
            {/* LM Studio Connection Config */}
            <div>
              <div className="card" style={{ marginBottom: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: "1.2rem" }}>LM Studio (Bionic) Local Server</h3>
                    <p style={{ margin: "4px 0 0", color: "var(--text-secondary)", fontSize: "0.82rem" }}>
                      Connect directly to any local model downloaded into LM Studio
                    </p>
                  </div>
                  <span
                    style={{
                      padding: "4px 10px",
                      borderRadius: 12,
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      background: lmConnected ? "rgba(16, 185, 129, 0.15)" : "rgba(239, 68, 68, 0.15)",
                      color: lmConnected ? "var(--success)" : "var(--error)",
                    }}
                  >
                    {lmConnected ? "ONLINE" : "OFFLINE"}
                  </span>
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
                      placeholder="http://127.0.0.1:1234/v1"
                    />
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={isTesting}
                      onClick={checkLMStudio}
                      style={{ whiteSpace: "nowrap" }}
                    >
                      {isTesting ? "Pinging..." : "🔄 Refresh Models"}
                    </button>
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", marginTop: 4 }}>
                    Default port in LM Studio is <strong>1234</strong>. AutoXcloser queries <code>/v1/models</code>.
                  </div>
                </div>

                {/* Active Model Selector */}
                <div className="form-group">
                  <label className="form-label">
                    Active Downloaded Model ({lmModels.length} available) *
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
                      placeholder="e.g. mistral-7b-instruct or deepseek-r1"
                      value={settings.lmstudio.activeModel}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          lmstudio: { ...settings.lmstudio, activeModel: e.target.value },
                        })
                      }
                    />
                  )}
                  <div style={{ fontSize: "0.75rem", color: "var(--accent-cyan-glow)", marginTop: 4 }}>
                    💡 Any model downloaded in LM Studio will appear automatically in this list when the server is on.
                  </div>
                </div>

                {/* Temperature & Tokens */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div className="form-group">
                    <label className="form-label">Temperature: {settings.lmstudio.temperature}</label>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={settings.lmstudio.temperature}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          lmstudio: { ...settings.lmstudio, temperature: parseFloat(e.target.value) },
                        })
                      }
                      style={{ width: "100%", accentColor: "var(--accent-electric-violet)" }}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Max Tokens</label>
                    <input
                      className="form-input"
                      type="number"
                      value={settings.lmstudio.maxTokens}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          lmstudio: { ...settings.lmstudio, maxTokens: parseInt(e.target.value) || 2048 },
                        })
                      }
                    />
                  </div>
                </div>

                <button className="btn btn-primary" onClick={handleSaveSettings} style={{ width: "100%" }}>
                  Save LM Studio Configuration
                </button>
              </div>

              {/* Optional Cloud Keys */}
              <div className="card">
                <h3 style={{ margin: "0 0 6px 0", fontSize: "1.1rem" }}>Cloud AI Fallbacks (Optional)</h3>
                <p style={{ margin: "0 0 16px 0", color: "var(--text-secondary)", fontSize: "0.82rem" }}>
                  Add your API keys if you want to switch between Local LM Studio and Cloud AI.
                </p>

                <div className="form-group">
                  <label className="form-label">Google Gemini API Key</label>
                  <input
                    className="form-input"
                    type="password"
                    placeholder="AIzaSy..."
                    value={settings.cloud.geminiApiKey}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        cloud: { ...settings.cloud, geminiApiKey: e.target.value },
                      })
                    }
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">OpenRouter API Key (Claude / DeepSeek / GPT-4o)</label>
                  <input
                    className="form-input"
                    type="password"
                    placeholder="sk-or-v1-..."
                    value={settings.cloud.openrouterApiKey}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        cloud: { ...settings.cloud, openrouterApiKey: e.target.value },
                      })
                    }
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Active Provider</label>
                  <select
                    className="form-select"
                    value={settings.activeProvider}
                    onChange={(e) => {
                      const updated = {
                        ...settings,
                        activeProvider: e.target.value as any,
                      };
                      setSettings(updated);
                      saveAISettings(updated);
                    }}
                  >
                    <option value="lmstudio">LM Studio (Local Desktop - 100% Offline &amp; Free)</option>
                    <option value="gemini">Google Gemini API</option>
                    <option value="openrouter">OpenRouter API</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Step-by-Step Guide for LM Studio */}
            <div>
              <div
                className="card"
                style={{
                  background: "linear-gradient(180deg, rgba(23, 16, 42, 0.9) 0%, rgba(16, 11, 32, 0.9) 100%)",
                  border: "1px solid rgba(118, 43, 255, 0.3)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                  <span style={{ fontSize: "1.5rem" }}>💡</span>
                  <h3 style={{ margin: 0, fontSize: "1.1rem" }}>How to Start LM Studio (Bionic)</h3>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 16, fontSize: "0.85rem", lineHeight: 1.55 }}>
                  <div style={{ display: "flex", gap: 12 }}>
                    <div
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: "50%",
                        background: "var(--accent-orbit-blue)",
                        color: "#fff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: 700,
                        fontSize: "0.8rem",
                        flexShrink: 0,
                      }}
                    >
                      1
                    </div>
                    <div>
                      <strong>Open LM Studio (Bionic)</strong> on your computer or laptop.
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 12 }}>
                    <div
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: "50%",
                        background: "var(--accent-electric-violet)",
                        color: "#fff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: 700,
                        fontSize: "0.8rem",
                        flexShrink: 0,
                      }}
                    >
                      2
                    </div>
                    <div>
                      Click the <strong>Local Server</strong> icon on the left sidebar (looks like <code>&lt;-&gt;</code> or a server tower).
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 12 }}>
                    <div
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: "50%",
                        background: "var(--accent-neon-magenta)",
                        color: "#fff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: 700,
                        fontSize: "0.8rem",
                        flexShrink: 0,
                      }}
                    >
                      3
                    </div>
                    <div>
                      Select any downloaded model at the top dropdown (e.g. <em>Mistral</em>, <em>Llama 3</em>, <em>DeepSeek</em>, <em>Qwen</em>).
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 12 }}>
                    <div
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: "50%",
                        background: "var(--success)",
                        color: "#fff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: 700,
                        fontSize: "0.8rem",
                        flexShrink: 0,
                      }}
                    >
                      4
                    </div>
                    <div>
                      Click the green <strong>"Start Server"</strong> button (port 1234).
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    marginTop: 20,
                    padding: 12,
                    borderRadius: 8,
                    background: "rgba(57, 217, 255, 0.08)",
                    border: "1px solid rgba(57, 217, 255, 0.2)",
                    fontSize: "0.8rem",
                    color: "var(--accent-cyan-glow)",
                  }}
                >
                  🚀 <strong>Future Downloaded Models:</strong> Whenever you download a new model in LM Studio, just click <strong>"🔄 Refresh Models"</strong> in AutoXcloser—it will instantly appear in your active model dropdown without restarting the app!
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
