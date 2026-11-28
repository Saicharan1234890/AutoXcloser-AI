/**
 * AutoXcloser — Autonomous AI Agents Chat Workspace
 *
 * UI modeled directly on modern Financial / CRM AI workspaces:
 * - Left chat sidebar with "+ New chat" and history grouped by Agent Role
 * - Top bar with Agent Role Switcher + active Company & FY badge + Delete/New
 * - Empty state with Agent Role Prompt Starters
 * - Inline Markdown Tables + Interactive Confirm/Cancel Action Cards
 *   ("The assistant proposes entries — nothing is saved until you confirm.")
 * - Bottom Composer with real-time Model Selector Pill (LM Studio, Ollama, Gemini 4/3, OpenRouter, OpenAI, Claude)
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AGENT_ROLES,
  loadAgentThreads,
  saveAgentThreads,
  runAgentTurn,
  executeProposedAgentAction,
  type AgentRoleKey,
  type AgentThread,
  type AgentThreadMessage,
  type ProposedAgentAction,
} from "../lib/ai/agentEngine";
import {
  getAISettings,
  hydrateAISecrets,
  saveAISettings,
  LATEST_GEMINI_MODELS,
  testLMStudioConnection,
  autoDetectOllamaLocal,
} from "../lib/ai/aiStore";
import { getCompanyProfile, type CompanyProfile } from "../lib/companyStore";
import type { AISettings, AIProvider } from "../lib/ai/types";

/** Renders markdown text including rich inline tables */
function RichAgentMessageContent({ text }: { text: string }) {
  const blocks = useMemo(() => {
    const lines = text.split("\n");
    const result: Array<{ kind: "text"; lines: string[] } | { kind: "table"; headers: string[]; rows: string[][] }> = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const next = lines[i + 1] || "";
      if (line.includes("|") && /^\s*\|?[\s:-]+\|/.test(next)) {
        const parseRow = (r: string) =>
          r
            .trim()
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map((c) => c.trim());
        const headers = parseRow(line);
        i += 2;
        const rows: string[][] = [];
        while (i < lines.length && lines[i].includes("|") && lines[i].trim() !== "") {
          rows.push(parseRow(lines[i]));
          i += 1;
        }
        result.push({ kind: "table", headers, rows });
      } else {
        const prev = result[result.length - 1];
        if (prev && prev.kind === "text") {
          prev.lines.push(line);
        } else {
          result.push({ kind: "text", lines: [line] });
        }
        i += 1;
      }
    }
    return result;
  }, [text]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {blocks.map((b, idx) =>
        b.kind === "table" ? (
          <div
            key={idx}
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-subtle)",
              borderRadius: 12,
              overflow: "hidden",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div style={{ overflowX: "auto" }}>
              <table className="data-table" style={{ fontSize: "0.8rem" }}>
                <thead>
                  <tr>
                    {b.headers.map((h, hi) => (
                      <th key={hi}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td key={ci}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div
            key={idx}
            style={{
              whiteSpace: "pre-wrap",
              lineHeight: 1.65,
              fontSize: "0.9rem",
              color: "var(--text-primary)",
            }}
          >
            {b.lines.join("\n")}
          </div>
        )
      )}
    </div>
  );
}

export default function AIAgentsPage({ onOpenProviders }: { onOpenProviders?: () => void }) {
  const [company, setCompany] = useState<CompanyProfile>(getCompanyProfile());
  const [aiSettings, setAiSettings] = useState<AISettings>(getAISettings());
  const [threads, setThreads] = useState<AgentThread[]>(loadAgentThreads());
  const [activeThreadId, setActiveThreadId] = useState<string>(() => loadAgentThreads()[0]?.id || "");
  const [inputText, setInputText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [showAgentMenu, setShowAgentMenu] = useState(false);
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [lmModels, setLmModels] = useState<string[]>([]);
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [executingActionId, setExecutingActionId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const syncCompany = () => setCompany(getCompanyProfile());
    const syncAI = () => setAiSettings(getAISettings());
    window.addEventListener("axc:company-changed", syncCompany);
    window.addEventListener("axc:ai-changed", syncAI);

    void (async () => {
      const hydrated = await hydrateAISecrets();
      setAiSettings(hydrated);
      const [lmProbe, olProbe] = await Promise.all([
        testLMStudioConnection(hydrated.lmstudio.endpoint),
        autoDetectOllamaLocal(),
      ]);
      if (lmProbe.ok) {
        setLmModels(lmProbe.models.map((m) => m.id));
      }
      if (olProbe.found) {
        setOllamaModels(olProbe.models.map((m) => m.id));
        setAiSettings(getAISettings());
      }
    })();

    return () => {
      window.removeEventListener("axc:company-changed", syncCompany);
      window.removeEventListener("axc:ai-changed", syncAI);
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeThreadId, threads]);

  const activeThread = useMemo(() => {
    return threads.find((t) => t.id === activeThreadId) || threads[0];
  }, [threads, activeThreadId]);

  const activeAgent = useMemo(() => {
    return AGENT_ROLES.find((a) => a.key === activeThread?.agentKey) || AGENT_ROLES[2];
  }, [activeThread]);

  const persistThreads = (next: AgentThread[]) => {
    setThreads(next);
    saveAgentThreads(next);
  };

  const handleCreateNewChat = (agentKey?: AgentRoleKey) => {
    const key = agentKey || activeThread?.agentKey || "report_analyst";
    const now = new Date().toISOString();
    const newThread: AgentThread = {
      id: `thread-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      agentKey: key,
      title: "New conversation",
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    const next = [newThread, ...threads];
    persistThreads(next);
    setActiveThreadId(newThread.id);
    setShowAgentMenu(false);
  };

  const handleSwitchAgentRole = (agentKey: AgentRoleKey) => {
    setShowAgentMenu(false);
    if (!activeThread) {
      handleCreateNewChat(agentKey);
      return;
    }
    if (activeThread.messages.length === 0) {
      const next = threads.map((t) =>
        t.id === activeThread.id ? { ...t, agentKey } : t
      );
      persistThreads(next);
    } else {
      handleCreateNewChat(agentKey);
    }
  };

  const handleDeleteThread = (threadId: string) => {
    const filtered = threads.filter((t) => t.id !== threadId);
    if (filtered.length === 0) {
      const now = new Date().toISOString();
      const fresh: AgentThread = {
        id: `thread-${Date.now()}`,
        agentKey: activeAgent.key,
        title: "New conversation",
        createdAt: now,
        updatedAt: now,
        messages: [],
      };
      persistThreads([fresh]);
      setActiveThreadId(fresh.id);
      return;
    }
    persistThreads(filtered);
    if (activeThreadId === threadId) {
      setActiveThreadId(filtered[0].id);
    }
  };

  const handleSelectModelOption = (provider: AIProvider, model?: string) => {
    const next: AISettings = {
      ...aiSettings,
      activeProvider: provider,
      ...(provider === "gemini" && model ? { gemini: { ...aiSettings.gemini, model } } : {}),
      ...(provider === "lmstudio" && model ? { lmstudio: { ...aiSettings.lmstudio, activeModel: model } } : {}),
      ...(provider === "ollama" && model ? { ollama: { ...aiSettings.ollama, activeModel: model } } : {}),
      ...(provider === "ollama_cloud" && model ? { ollamaCloud: { ...aiSettings.ollamaCloud, model } } : {}),
    };
    setAiSettings(next);
    saveAISettings(next);
    setShowModelMenu(false);
  };

  const activeModelSummary = useMemo(() => {
    switch (aiSettings.activeProvider) {
      case "gemini": {
        const found = LATEST_GEMINI_MODELS.find((m) => m.id === aiSettings.gemini.model);
        return {
          title: found?.label || aiSettings.gemini.model,
          sub: "Google Gemini · Recommended",
        };
      }
      case "lmstudio":
        return {
          title: aiSettings.lmstudio.activeModel || "LM Studio Local Model",
          sub: "Local PC · 100% Offline",
        };
      case "ollama":
        return {
          title: aiSettings.ollama.activeModel || "Ollama Local",
          sub: "Ollama · Auto-Detected Local",
        };
      case "ollama_cloud":
        return {
          title: aiSettings.ollamaCloud.model || "gemma4:31b",
          sub: "Ollama Cloud (ollama.com)",
        };
      case "openrouter":
        return {
          title: aiSettings.openrouter.model || "OpenRouter",
          sub: "OpenRouter.ai Gateway",
        };
      case "openai":
        return {
          title: aiSettings.openai.model || "GPT-4.1",
          sub: "OpenAI API",
        };
      case "claude":
        return {
          title: aiSettings.claude.model || "Claude Sonnet",
          sub: "Anthropic Claude",
        };
      case "custom_openai":
        return {
          title: aiSettings.customOpenai.model || "Custom Model",
          sub: aiSettings.customOpenai.providerName || "Custom OpenAI",
        };
    }
  }, [aiSettings]);

  const sendMessage = async (promptOverride?: string) => {
    const text = (promptOverride ?? inputText).trim();
    if (!text || isSending || !activeThread) return;

    setInputText("");
    setIsSending(true);

    const userMsg: AgentThreadMessage = {
      id: `msg-${Date.now()}-u`,
      role: "user",
      content: text,
      timestamp: new Date().toISOString(),
    };

    const nextTitle =
      activeThread.messages.length === 0
        ? text.length > 34
          ? `${text.slice(0, 34)}...`
          : text
        : activeThread.title;

    const withUser = threads.map((t) =>
      t.id === activeThread.id
        ? {
            ...t,
            title: nextTitle,
            updatedAt: new Date().toISOString(),
            messages: [...t.messages, userMsg],
          }
        : t
    );
    persistThreads(withUser);

    try {
      const response = await runAgentTurn({
        agentKey: activeThread.agentKey,
        userMessage: text,
        history: activeThread.messages,
      });

      const assistantMsg: AgentThreadMessage = {
        id: `msg-${Date.now()}-a`,
        role: "assistant",
        content: response.content,
        timestamp: new Date().toISOString(),
        provider: response.provider,
        modelUsed: response.modelUsed,
        actions: response.actions,
      };

      const updated = withUser.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              updatedAt: new Date().toISOString(),
              messages: [...t.messages, assistantMsg],
            }
          : t
      );
      persistThreads(updated);
    } catch (err: any) {
      const errMsg: AgentThreadMessage = {
        id: `msg-${Date.now()}-e`,
        role: "assistant",
        content: `Connection or model error:\n\n${err?.message || "Failed to contact selected AI model."}\n\nTip: Check your API key or local LM Studio server in Model Providers.`,
        timestamp: new Date().toISOString(),
      };
      const updated = withUser.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              updatedAt: new Date().toISOString(),
              messages: [...t.messages, errMsg],
            }
          : t
      );
      persistThreads(updated);
    } finally {
      setIsSending(false);
    }
  };

  const handleActionDecision = async (
    messageId: string,
    action: ProposedAgentAction,
    decision: "confirm" | "cancel"
  ) => {
    if (!activeThread) return;

    if (decision === "cancel") {
      const next = threads.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              messages: t.messages.map((m) =>
                m.id === messageId
                  ? {
                      ...m,
                      actions: m.actions?.map((a) =>
                        a.id === action.id ? { ...a, status: "cancelled" as const, resultMessage: "Cancelled by user." } : a
                      ),
                    }
                  : m
              ),
            }
          : t
      );
      persistThreads(next);
      return;
    }

    setExecutingActionId(action.id);
    const res = await executeProposedAgentAction(action);
    setExecutingActionId(null);

    const next = threads.map((t) =>
      t.id === activeThread.id
        ? {
            ...t,
            messages: t.messages.map((m) =>
              m.id === messageId
                ? {
                    ...m,
                    actions: m.actions?.map((a) =>
                      a.id === action.id
                        ? {
                            ...a,
                            status: res.ok ? ("executed" as const) : ("failed" as const),
                            resultMessage: res.message,
                          }
                        : a
                    ),
                  }
                : m
            ),
          }
        : t
    );
    persistThreads(next);
  };

  // Group threads by agent role matching reference layout
  const groupedThreads = useMemo(() => {
    return AGENT_ROLES.map((role) => ({
      role,
      items: threads.filter((t) => t.agentKey === role.key),
    })).filter((g) => g.items.length > 0);
  }, [threads]);

  return (
    <div className="axc-chat-shell">
      {/* LEFT CONVERSATION SIDEBAR */}
      <aside className="axc-chat-sidebar">
        <button
          type="button"
          className="btn btn-primary"
          style={{ width: "100%", justifyContent: "center", borderRadius: 10 }}
          onClick={() => handleCreateNewChat()}
        >
          + New chat
        </button>

        <div style={{ marginTop: 10 }}>
          {groupedThreads.map((group) => (
            <div key={group.role.key}>
              <div className="axc-chat-thread-group">{group.role.groupLabel}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {group.items.map((thread) => {
                  const isActive = activeThread?.id === thread.id;
                  const timeLabel = new Date(thread.updatedAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  });
                  return (
                    <div
                      key={thread.id}
                      onClick={() => setActiveThreadId(thread.id)}
                      className={`axc-chat-thread-item ${isActive ? "active" : ""}`}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontSize: "0.82rem",
                            fontWeight: isActive ? 600 : 500,
                            color: isActive ? "var(--accent-electric-violet)" : "var(--text-primary)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {thread.title}
                        </div>
                        <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>{timeLabel}</div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: "2px 6px", fontSize: "0.74rem", color: "var(--text-muted)" }}
                        title="Delete chat"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          handleDeleteThread(thread.id);
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* RIGHT MAIN CHAT WORKSPACE */}
      <div className="axc-chat-main">
        {/* TOP BAR */}
        <div className="axc-chat-topbar">
          <div style={{ display: "flex", alignItems: "center", gap: 12, position: "relative" }}>
            <button
              type="button"
              onClick={() => setShowAgentMenu((v) => !v)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "6px 14px",
                borderRadius: 12,
                border: "1px solid var(--border-subtle)",
                background: "var(--bg-input)",
                color: "var(--text-primary)",
                cursor: "pointer",
                textAlign: "left",
              }}
            >
              <span style={{ color: "var(--accent-electric-violet)", fontSize: "1.1rem" }}>✦</span>
              <div>
                <div style={{ fontWeight: 700, fontSize: "0.86rem" }}>{activeAgent.title}</div>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>{activeAgent.subtitle}</div>
              </div>
              <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>▾</span>
            </button>

            {showAgentMenu && (
              <div
                style={{
                  position: "absolute",
                  top: "100%",
                  left: 0,
                  marginTop: 6,
                  width: 340,
                  background: "var(--bg-card)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: 14,
                  boxShadow: "var(--shadow-card)",
                  zIndex: 50,
                  padding: 8,
                }}
              >
                {AGENT_ROLES.map((role) => (
                  <button
                    key={role.key}
                    type="button"
                    onClick={() => handleSwitchAgentRole(role.key)}
                    className="accounting-gateway-btn"
                    style={{
                      display: "block",
                      padding: "9px 12px",
                      background: activeAgent.key === role.key ? "rgba(118, 43, 255, 0.12)" : "transparent",
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: "0.84rem", color: "var(--text-primary)" }}>{role.title}</div>
                    <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>{role.subtitle}</div>
                  </button>
                ))}
              </div>
            )}

            <div style={{ borderLeft: "1px solid var(--border-subtle)", paddingLeft: 12 }}>
              <div style={{ fontWeight: 700, fontSize: "0.85rem", color: "var(--text-primary)" }}>{company.agencyName}</div>
              <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                FY {company.financialYearFrom?.slice(0, 4) || "2026"} · Live SQLite Sync
              </div>
            </div>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            {activeThread && (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: "6px 12px", fontSize: "0.78rem" }}
                onClick={() => handleDeleteThread(activeThread.id)}
              >
                Delete
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: "6px 12px", fontSize: "0.78rem" }}
              onClick={() => handleCreateNewChat()}
            >
              + New
            </button>
          </div>
        </div>

        {/* CHAT MESSAGES OR EMPTY STATE */}
        <div className="axc-chat-messages">
          {!activeThread || activeThread.messages.length === 0 ? (
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                padding: "30px 16px",
              }}
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  background: "rgba(118, 43, 255, 0.12)",
                  color: "var(--accent-electric-violet)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.4rem",
                  marginBottom: 14,
                }}
              >
                ✦
              </div>
              <h2 style={{ fontSize: "1.6rem", marginBottom: 6 }}>What should we work on?</h2>
              <p style={{ fontSize: "0.9rem", maxWidth: 480 }}>{activeAgent.subtitle}</p>

              <div className="axc-chat-starter-grid">
                {activeAgent.starters.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    className="axc-chat-starter-chip"
                    onClick={() => sendMessage(starter)}
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ maxWidth: 820, width: "100%", margin: "0 auto", display: "flex", flexDirection: "column", gap: 18 }}>
              {activeThread.messages.map((msg) => (
                <div
                  key={msg.id}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: msg.role === "user" ? "flex-end" : "flex-start",
                  }}
                >
                  {msg.role === "user" ? (
                    <div
                      style={{
                        background: "var(--accent-electric-violet)",
                        color: "#FFFFFF",
                        padding: "10px 16px",
                        borderRadius: "16px 16px 4px 16px",
                        maxWidth: "75%",
                        fontSize: "0.9rem",
                        fontWeight: 500,
                      }}
                    >
                      {msg.content}
                    </div>
                  ) : (
                    <div style={{ width: "100%" }}>
                      <RichAgentMessageContent text={msg.content} />

                      {/* Interactive Proposed Actions */}
                      {msg.actions && msg.actions.length > 0 && (
                        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }}>
                          {msg.actions.map((act) => (
                            <div
                              key={act.id}
                              style={{
                                padding: "14px 16px",
                                borderRadius: 12,
                                background: "var(--bg-card)",
                                border: "1px solid var(--border-accent)",
                                boxShadow: "var(--shadow-card)",
                              }}
                            >
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                                <div>
                                  <span className="badge badge-proposal" style={{ marginRight: 8 }}>
                                    {act.type}
                                  </span>
                                  <strong style={{ fontSize: "0.86rem", color: "var(--text-primary)" }}>{act.summary}</strong>
                                </div>

                                {act.status === "pending" && (
                                  <div style={{ display: "flex", gap: 8 }}>
                                    <button
                                      type="button"
                                      className="btn btn-secondary"
                                      style={{ padding: "6px 12px", fontSize: "0.78rem" }}
                                      onClick={() => handleActionDecision(msg.id, act, "cancel")}
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-primary"
                                      style={{ padding: "6px 14px", fontSize: "0.78rem" }}
                                      disabled={executingActionId === act.id}
                                      onClick={() => handleActionDecision(msg.id, act, "confirm")}
                                    >
                                      {executingActionId === act.id ? "Executing..." : "Confirm & Execute"}
                                    </button>
                                  </div>
                                )}

                                {act.status === "executed" && (
                                  <span className="badge badge-won">✓ Executed</span>
                                )}
                                {act.status === "cancelled" && (
                                  <span className="badge badge-draft">Cancelled</span>
                                )}
                                {act.status === "failed" && (
                                  <span className="badge badge-overdue">Failed</span>
                                )}
                              </div>

                              <pre
                                style={{
                                  marginTop: 8,
                                  padding: 10,
                                  borderRadius: 8,
                                  background: "var(--bg-input)",
                                  fontSize: "0.74rem",
                                  overflowX: "auto",
                                  color: "var(--text-secondary)",
                                }}
                              >
                                {JSON.stringify(act.payload, null, 2)}
                              </pre>

                              {act.resultMessage && (
                                <div style={{ marginTop: 8, fontSize: "0.78rem", color: act.status === "executed" ? "var(--success)" : "var(--text-muted)", fontWeight: 600 }}>
                                  {act.resultMessage}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {msg.modelUsed && (
                        <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginTop: 6 }}>
                          Generated via {msg.provider} · {msg.modelUsed}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
              {isSending && (
                <div style={{ fontSize: "0.85rem", color: "var(--accent-cyan-glow)", fontWeight: 600 }}>
                  Thinking & reading live books with {activeModelSummary.title}...
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* BOTTOM COMPOSER WITH MODEL SELECTOR PILL */}
        <div className="axc-chat-composer-wrap">
          <div className="axc-chat-composer">
            <textarea
              rows={2}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
              placeholder={activeAgent.inputPlaceholder}
              style={{
                width: "100%",
                border: "none",
                outline: "none",
                resize: "none",
                background: "transparent",
                color: "var(--text-primary)",
                fontFamily: "var(--font-body)",
                fontSize: "0.92rem",
              }}
            />

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, position: "relative" }}>
              {/* Model Pill Selector */}
              <div style={{ position: "relative" }}>
                <button
                  type="button"
                  onClick={() => setShowModelMenu((v) => !v)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "5px 14px",
                    borderRadius: 999,
                    border: "1px solid var(--border-accent)",
                    background: "rgba(118, 43, 255, 0.08)",
                    color: "var(--text-primary)",
                    cursor: "pointer",
                    fontSize: "0.78rem",
                  }}
                >
                  <span style={{ color: "var(--accent-electric-violet)" }}>✦</span>
                  <span style={{ textAlign: "left" }}>
                    <strong style={{ display: "block", fontSize: "0.76rem", lineHeight: 1.2 }}>{activeModelSummary.title}</strong>
                    <span style={{ display: "block", fontSize: "0.66rem", color: "var(--text-muted)" }}>{activeModelSummary.sub}</span>
                  </span>
                  <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>▾</span>
                </button>

                {showModelMenu && (
                  <div
                    style={{
                      position: "absolute",
                      bottom: "110%",
                      left: 0,
                      width: 310,
                      maxHeight: 340,
                      overflowY: "auto",
                      background: "var(--bg-card)",
                      border: "1px solid var(--border-subtle)",
                      borderRadius: 14,
                      boxShadow: "var(--shadow-card)",
                      padding: 8,
                      zIndex: 60,
                    }}
                  >
                    <div className="axc-chat-thread-group" style={{ marginTop: 4 }}>Google Gemini (Latest 4 &amp; 3)</div>
                    {LATEST_GEMINI_MODELS.slice(0, 6).map((gm) => (
                      <button key={gm.id} type="button" className="accounting-gateway-btn" onClick={() => handleSelectModelOption("gemini", gm.id)}>
                        <span>{gm.label}</span>
                        <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>{gm.tier}</span>
                      </button>
                    ))}

                    <div className="axc-chat-thread-group">Local Models (Offline)</div>
                    {lmModels.length > 0 ? (
                      lmModels.map((lm) => (
                        <button key={lm} type="button" className="accounting-gateway-btn" onClick={() => handleSelectModelOption("lmstudio", lm)}>
                          <span>LM Studio: {lm}</span>
                        </button>
                      ))
                    ) : (
                      <button type="button" className="accounting-gateway-btn" onClick={() => handleSelectModelOption("lmstudio")}>
                        <span>LM Studio (Configured Local Model)</span>
                      </button>
                    )}

                    {ollamaModels.length > 0 ? (
                      ollamaModels.map((om) => (
                        <button key={om} type="button" className="accounting-gateway-btn" onClick={() => handleSelectModelOption("ollama", om)}>
                          <span>Ollama Local: {om}</span>
                        </button>
                      ))
                    ) : (
                      <button type="button" className="accounting-gateway-btn" onClick={() => handleSelectModelOption("ollama")}>
                        <span>Ollama Local ({aiSettings.ollama.activeModel})</span>
                      </button>
                    )}

                    <div className="axc-chat-thread-group">Cloud Gateways</div>
                    <button type="button" className="accounting-gateway-btn" onClick={() => handleSelectModelOption("ollama_cloud")}>
                      <span>Ollama Cloud ({aiSettings.ollamaCloud.model})</span>
                    </button>
                    <button type="button" className="accounting-gateway-btn" onClick={() => handleSelectModelOption("openrouter")}>
                      <span>OpenRouter ({aiSettings.openrouter.model})</span>
                    </button>
                    <button type="button" className="accounting-gateway-btn" onClick={() => handleSelectModelOption("openai")}>
                      <span>OpenAI ({aiSettings.openai.model})</span>
                    </button>
                    <button type="button" className="accounting-gateway-btn" onClick={() => handleSelectModelOption("claude")}>
                      <span>Claude ({aiSettings.claude.model})</span>
                    </button>

                    {onOpenProviders && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ width: "100%", marginTop: 8, fontSize: "0.75rem", padding: "6px 10px" }}
                        onClick={() => {
                          setShowModelMenu(false);
                          onOpenProviders();
                        }}
                      >
                        Configure Keys & Endpoints →
                      </button>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                className="btn btn-primary"
                style={{ width: 38, height: 38, padding: 0, justifyContent: "center", borderRadius: 10 }}
                onClick={() => sendMessage()}
                disabled={isSending || !inputText.trim()}
                title="Send message"
              >
                ➤
              </button>
            </div>
          </div>

          <div style={{ textAlign: "center", fontSize: "0.72rem", color: "var(--text-muted)", marginTop: 6 }}>
            The assistant proposes entries — nothing is saved to your CRM or Accounting Prime books until you click Confirm.
          </div>
        </div>
      </div>
    </div>
  );
}
