/**
 * AutoXcloser — MCP External Bots & Data Exposure Manager
 *
 * Dynamically resolves the installed `mcp-server/index.js` script path
 * and SQLite DB path from the desktop runtime, warns users clearly about
 * what data is exposed when an MCP client connects, and provides working
 * configurations for Local Stdio & ChatGPT Cloud HTTP/SSE MCP.
 */

import React, { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getMCPClientTemplates } from "../lib/mcp/mcpConfigHelper";
import { getAISettings } from "../lib/ai/aiStore";
import { runSecurityAudit } from "../lib/ai/security";
import { isTauriDesktop } from "../lib/secureBridge";

export default function MCPBotsPage() {
  const settings = getAISettings();
  const [selectedClient, setSelectedClient] = useState("claude-desktop");
  const [customScriptPath, setCustomScriptPath] = useState(
    "%LOCALAPPDATA%\\AutoXcloser\\mcp-server\\index.js"
  );
  const [liveDbPath, setLiveDbPath] = useState(
    "%LOCALAPPDATA%\\AutoXcloser\\autoxcloser.db"
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (isTauriDesktop()) {
      void invoke<{ script_path: string; db_path: string }>("get_mcp_runtime_info")
        .then((info) => {
          if (info?.script_path) setCustomScriptPath(info.script_path);
          if (info?.db_path) setLiveDbPath(info.db_path);
        })
        .catch(() => {});
    }
  }, []);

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
          <span className="badge badge-won">Live SQLite + HTTP/SSE Bridge</span>
        </div>
        <span className="badge badge-proposal">Stdio &amp; Remote HTTP</span>
      </div>

      <div className="main-body">
        {/* Mandatory User Notice about Data Exposure */}
        <div
          className="card"
          style={{
            marginBottom: 18,
            border: "1px solid rgba(245, 158, 11, 0.45)",
            background: "rgba(245, 158, 11, 0.08)",
          }}
        >
          <div style={{ fontWeight: 700, fontSize: "0.94rem", color: "var(--warning)", marginBottom: 6 }}>
            User Notice — Live Data Exposure to Connected MCP Clients
          </div>
          <p style={{ fontSize: "0.84rem", color: "var(--text-primary)", marginBottom: 10 }}>
            <strong>
              When MCP clients like Claude, ChatGPT, Codex, Cursor, Gemini CLI, Google Antigravity, or other MCP clients
              connect, the following live local data from AutoXcloser will be exposed to those connected MCP clients:
            </strong>
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10, fontSize: "0.78rem" }}>
            <div style={{ padding: 10, borderRadius: 8, background: "var(--bg-card)", border: "1px solid var(--border-subtle)" }}>
              <strong>1. CRM Clients &amp; Contacts</strong>
              <div style={{ color: "var(--text-muted)" }}>Client names, companies, emails, phones, addresses, GST/PAN IDs</div>
            </div>
            <div style={{ padding: 10, borderRadius: 8, background: "var(--bg-card)", border: "1px solid var(--border-subtle)" }}>
              <strong>2. Sales Pipeline</strong>
              <div style={{ color: "var(--text-muted)" }}>All pipeline stages (Lead, Contacted, Proposal Sent, Negotiation, Won, Lost)</div>
            </div>
            <div style={{ padding: 10, borderRadius: 8, background: "var(--bg-card)", border: "1px solid var(--border-subtle)" }}>
              <strong>3. Projects &amp; Budgets</strong>
              <div style={{ color: "var(--text-muted)" }}>Project titles, descriptions, deliverables, budgets, and deadlines</div>
            </div>
            <div style={{ padding: 10, borderRadius: 8, background: "var(--bg-card)", border: "1px solid var(--border-subtle)" }}>
              <strong>4. Invoices &amp; Tax Data</strong>
              <div style={{ color: "var(--text-muted)" }}>Invoice numbers, SAC codes, line items, GST/LUT status, paid/overdue totals</div>
            </div>
            <div style={{ padding: 10, borderRadius: 8, background: "var(--bg-card)", border: "1px solid var(--border-subtle)" }}>
              <strong>5. Accounting Prime Books</strong>
              <div style={{ color: "var(--text-muted)" }}>General ledger debit/credit vouchers, P&amp;L totals, Trial Balance reports</div>
            </div>
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 10 }}>
            Note: Your encrypted AI &amp; Payment Gateway API keys in the Rust Vault are <strong>never</strong> exposed over MCP. Requires <strong>Node.js 22.5+</strong> on this PC.
          </div>
        </div>

        {/* Runtime Script & Database Path Card */}
        <div className="card" style={{ marginBottom: 20 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Installed MCP Server Script Path (Auto-Detected)</label>
              <input
                className="form-input"
                value={customScriptPath}
                onChange={(e) => setCustomScriptPath(e.target.value)}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Live AutoXcloser SQLite Database Path</label>
              <input className="form-input" readOnly value={liveDbPath} />
            </div>
          </div>
        </div>

        {/* Client Templates & Snippet */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr", gap: 22, marginBottom: 24 }}>
          <div className="card">
            <h3 className="card-title" style={{ marginBottom: 12 }}>Select External MCP Client</h3>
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
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">{activeTemplate.clientName}</h3>
              <button type="button" className="btn btn-primary" style={{ padding: "6px 14px", fontSize: "0.8rem" }} onClick={handleCopy}>
                {copiedId === activeTemplate.clientId ? "✓ Copied!" : "Copy Config"}
              </button>
            </div>

            <div style={{ padding: "10px 14px", borderRadius: 8, background: "rgba(36, 107, 255, 0.08)", border: "1px solid rgba(36, 107, 255, 0.2)", fontSize: "0.82rem", marginBottom: 14 }}>
              <strong>Setup Instructions:</strong> {activeTemplate.instructions}
            </div>

            <textarea
              className="form-textarea"
              rows={15}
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
              <h3 className="card-title">Zero-Trust Local Isolation &amp; Security Audit</h3>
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
