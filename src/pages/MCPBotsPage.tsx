/**
 * AutoXcloser — MCP External Bots & Zero-Trust Security Audit Page
 *
 * Separate sidebar section for connecting ChatGPT, Claude Desktop, CODEX,
 * Claude Code CLI, Gemini CLI, Google Antigravity, Cursor AI, and GrokBOT
 * via stdio JSON-RPC directly into the live AutoXcloser SQLite database.
 */

import React, { useMemo, useState } from "react";
import { getMCPClientTemplates } from "../lib/mcp/mcpConfigHelper";
import { getAISettings } from "../lib/ai/aiStore";
import { runSecurityAudit } from "../lib/ai/security";

export default function MCPBotsPage() {
  const settings = getAISettings();
  const [selectedClient, setSelectedClient] = useState("claude-desktop");
  const [customScriptPath, setCustomScriptPath] = useState(
    "C:/Program Files/AutoXcloser/resources/mcp-server/index.js"
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const templates = useMemo(() => getMCPClientTemplates(customScriptPath), [customScriptPath]);
  const activeTemplate = templates.find((t) => t.clientId === selectedClient) || templates[0];
  const securityReport = useMemo(() => runSecurityAudit(settings), [settings]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeTemplate.snippet);
    setCopiedId(activeTemplate.clientId);
    setTimeout(() => setCopiedId(null), 2200);
  };

  return (
    <>
      <div className="main-header">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h1>MCP External Bots Connector</h1>
          <span className="badge badge-won">Live SQLite Sync Enabled</span>
        </div>
        <span className="badge badge-proposal">Stdio JSON-RPC 2.0</span>
      </div>

      <div className="main-body">
        <div className="card" style={{ marginBottom: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 280 }}>
              <label className="form-label">Local `mcp-server/index.js` Script Path</label>
              <input
                className="form-input"
                value={customScriptPath}
                onChange={(e) => setCustomScriptPath(e.target.value)}
                placeholder="Path to AutoXcloser mcp-server/index.js"
              />
            </div>
            <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", maxWidth: 420 }}>
              <strong>Live Database Bridge:</strong> Reads &amp; writes directly to your desktop SQLite database at{" "}
              <code>%LOCALAPPDATA%\AutoXcloser\autoxcloser.db</code> via built-in Node <code>node:sqlite</code>.
            </div>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr", gap: 22, marginBottom: 26 }}>
          <div className="card">
            <h3 className="card-title" style={{ marginBottom: 12 }}>Supported MCP Clients</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {templates.map((t) => {
                const isSelected = selectedClient === t.clientId;
                return (
                  <button
                    key={t.clientId}
                    type="button"
                    onClick={() => setSelectedClient(t.clientId)}
                    className="btn btn-secondary"
                    style={{
                      justifyContent: "flex-start",
                      textAlign: "left",
                      padding: "10px 14px",
                      borderColor: isSelected ? "var(--accent-electric-violet)" : "var(--border-subtle)",
                      background: isSelected ? "rgba(118, 43, 255, 0.14)" : "var(--bg-input)",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: "0.88rem" }}>{t.clientName}</div>
                      <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>{t.configFilePath}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div style={{ marginTop: 16, padding: 12, borderRadius: 10, background: "var(--bg-input)", border: "1px solid var(--border-subtle)", fontSize: "0.76rem" }}>
              <strong>Exposed Live MCP Tools:</strong>
              <ul style={{ marginTop: 6, paddingLeft: 18, color: "var(--text-secondary)", lineHeight: 1.7 }}>
                <li><code>list_clients</code> / <code>create_client</code> / <code>update_client_stage</code></li>
                <li><code>list_projects</code></li>
                <li><code>list_invoices</code> / <code>create_invoice</code></li>
                <li><code>get_financial_reports</code></li>
                <li><code>record_expense_voucher</code></li>
              </ul>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">{activeTemplate.clientName} Configuration</h3>
              <button type="button" className="btn btn-primary" style={{ padding: "6px 14px", fontSize: "0.8rem" }} onClick={handleCopy}>
                {copiedId === activeTemplate.clientId ? "✓ Copied!" : "Copy Config"}
              </button>
            </div>

            <div style={{ padding: "10px 14px", borderRadius: 8, background: "rgba(36, 107, 255, 0.08)", border: "1px solid rgba(36, 107, 255, 0.2)", fontSize: "0.82rem", marginBottom: 14 }}>
              <strong>Instructions:</strong> {activeTemplate.instructions}
            </div>

            <textarea
              className="form-textarea"
              rows={13}
              readOnly
              value={activeTemplate.snippet}
              style={{ fontFamily: "monospace", fontSize: "0.82rem", lineHeight: 1.5 }}
            />
          </div>
        </div>

        {/* Security Audit Summary */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Zero-Trust Local Isolation & Security Audit</h3>
              <p style={{ fontSize: "0.8rem" }}>{securityReport.complianceStandard}</p>
            </div>
            <span className="badge badge-won">
              {securityReport.passedCount} / {securityReport.totalChecks} Verified
            </span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            {securityReport.items.map((check) => (
              <div
                key={check.id}
                style={{
                  padding: 14,
                  borderRadius: 10,
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-subtle)",
                  borderLeft: `4px solid ${check.status === "pass" ? "var(--success)" : "var(--warning)"}`,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                  <strong style={{ fontSize: "0.86rem" }}>{check.title}</strong>
                  <span className={`badge ${check.status === "pass" ? "badge-won" : "badge-negotiation"}`}>
                    {check.status.toUpperCase()}
                  </span>
                </div>
                <p style={{ fontSize: "0.78rem" }}>{check.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
