/**
 * AutoXcloser — Payment Gateways Settings & Management Page (Phase 5)
 * 
 * Full-featured payment configuration UI:
 * - 4 gateway tabs: Razorpay, PayPal, Cashfree, YouPI-PG (experimental)
 * - Encrypted credential storage with masked display
 * - Test Connection for each provider
 * - Payment Link generation (send link to client for any unpaid invoice)
 * - Payment history & audit trail
 * - Security badges and compliance status
 * 
 * API keys are NEVER hardcoded, logged, or exposed.
 */

import React, { useEffect, useState } from "react";
import type {
  PaymentGateway,
  PaymentGatewaySettings,
  PaymentLinkResponse,
  PaymentRecord,
  PaymentAuditEntry,
} from "../lib/payments/types";
import { DEFAULT_PAYMENT_SETTINGS } from "../lib/payments/types";
import {
  maskPaymentKey,
  getPaymentAuditLog,
  sanitizePaymentError,
} from "../lib/payments/paymentSecurity";
import {
  getPaymentSettings,
  savePaymentSettings,
  testGatewayConnection,
  createPaymentLink,
  listPaymentRecords,
  listPaymentLinks,
} from "../lib/payments/paymentStore";
import { listInvoices, listClients, updateInvoiceStatus, type Invoice, type Client } from "../lib/api";
import razorpayLogo from "../assets/gateways/razorpay.png";
import paypalLogo from "../assets/gateways/paypal.png";
import cashfreeLogo from "../assets/gateways/cashfree.png";
import youpiLogo from "../assets/gateways/youpi-pg.png";

type TabView = "gateways" | "payment-links" | "history" | "audit" | "production-guides";

const GATEWAY_INFO: Record<PaymentGateway, { name: string; badge: string; description: string; color: string; logo: string; logoBg: string }> = {
  razorpay: {
    name: "Razorpay",
    badge: "India #1",
    description: "India's leading payment gateway. Supports UPI, Cards, Netbanking, Wallets. Payment Links API for invoice collection.",
    color: "#528FF0",
    logo: razorpayLogo,
    logoBg: "#FFFFFF",
  },
  paypal: {
    name: "PayPal",
    badge: "Global",
    description: "Global payment platform. Ideal for international clients. Checkout Orders + Invoicing API.",
    color: "#003087",
    logo: paypalLogo,
    logoBg: "#FFFFFF",
  },
  cashfree: {
    name: "Cashfree",
    badge: "India",
    description: "Indian payment gateway with MCP agent toolkit support. Payment Links, Orders, and Payouts.",
    color: "#6C3CE1",
    logo: cashfreeLogo,
    logoBg: "#1A054D",
  },
  youpi: {
    name: "YouPI-PG",
    badge: "0% Fee (Experimental)",
    description: "Self-hosted, open-source UPI payment gateway. 0% per-transaction fee. Requires self-hosted YouPI server.",
    color: "#10B981",
    logo: youpiLogo,
    logoBg: "#070B12",
  },
};

function GatewayLogo({ gateway, size = 36 }: { gateway: PaymentGateway; size?: number }) {
  const info = GATEWAY_INFO[gateway];
  if (!info) return null;
  const pad = gateway === "razorpay" || gateway === "paypal" ? Math.max(2, Math.round(size * 0.1)) : 0;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        minWidth: size,
        borderRadius: Math.max(6, Math.round(size * 0.24)),
        background: info.logoBg,
        border: "1px solid var(--border-subtle)",
        padding: pad,
        overflow: "hidden",
        boxShadow: "0 2px 8px rgba(0, 0, 0, 0.18)",
      }}
    >
      <img
        src={info.logo}
        alt={`${info.name} logo`}
        style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
      />
    </span>
  );
}

export default function PaymentsPage() {
  const [settings, setSettings] = useState<PaymentGatewaySettings>(DEFAULT_PAYMENT_SETTINGS);
  const [activeTab, setActiveTab] = useState<TabView>("gateways");
  const [activeGateway, setActiveGateway] = useState<PaymentGateway>("razorpay");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; latencyMs: number } | null>(null);
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});

  // Payment Link Generation
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState("");
  const [linkGateway, setLinkGateway] = useState<PaymentGateway>("razorpay");
  const [generatedLink, setGeneratedLink] = useState<PaymentLinkResponse | null>(null);
  const [linkError, setLinkError] = useState("");
  const [generatingLink, setGeneratingLink] = useState(false);

  // Payment Records & Audit
  const [paymentRecords, setPaymentRecords] = useState<PaymentRecord[]>([]);
  const [paymentLinks, setPaymentLinks] = useState<PaymentLinkResponse[]>([]);
  const [auditLog, setAuditLog] = useState<PaymentAuditEntry[]>([]);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const s = await getPaymentSettings();
      setSettings(s);
      const [inv, cls] = await Promise.all([listInvoices(), listClients()]);
      setInvoices(inv);
      setClients(cls);
      setPaymentRecords(listPaymentRecords());
      setPaymentLinks(listPaymentLinks());
      setAuditLog(getPaymentAuditLog());
    } catch (err) {
      console.error("Failed to load payment settings:", sanitizePaymentError(String(err)));
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await savePaymentSettings(settings);
      setTestResult(null);
    } catch (err) {
      console.error("Failed to save:", sanitizePaymentError(String(err)));
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async (gw: PaymentGateway) => {
    setTesting(true);
    setTestResult(null);
    try {
      // Save first so the test uses latest credentials
      await savePaymentSettings(settings);
      const result = await testGatewayConnection(gw);
      setTestResult(result);

      // Update gateway test status
      const updated = { ...settings };
      updated.gateways[gw] = {
        ...updated.gateways[gw],
        lastTestedAt: new Date().toISOString(),
        testResult: result.success ? "success" : "failed",
      };
      setSettings(updated);
      await savePaymentSettings(updated);
    } catch (err) {
      setTestResult({ success: false, message: sanitizePaymentError(String(err)), latencyMs: 0 });
    } finally {
      setTesting(false);
    }
  };

  const handleSetActive = async (gw: PaymentGateway) => {
    const updated = {
      ...settings,
      activeGateway: settings.activeGateway === gw ? null : gw,
    };
    updated.gateways[gw].isEnabled = !settings.gateways[gw].isEnabled;
    setSettings(updated);
    await savePaymentSettings(updated);
  };

  const handleGenerateLink = async () => {
    if (!selectedInvoiceId) return;
    setGeneratingLink(true);
    setLinkError("");
    setGeneratedLink(null);

    try {
      const invoice = invoices.find((i) => i.id === selectedInvoiceId);
      if (!invoice) throw new Error("Invoice not found");
      const client = clients.find((c) => c.id === invoice.client_id);

      const result = await createPaymentLink({
        invoiceId: invoice.id,
        clientName: client?.name || "Client",
        clientEmail: client?.email || "",
        amount: invoice.total,
        currency: invoice.currency,
        description: `Invoice ${invoice.invoice_number} — AutoXcloser CRM`,
        dueDate: invoice.due_date || undefined,
      }, linkGateway);

      setGeneratedLink(result);
      setPaymentLinks(listPaymentLinks());
    } catch (err) {
      setLinkError(sanitizePaymentError(String(err)));
    } finally {
      setGeneratingLink(false);
    }
  };

  const toggleKeyVisibility = (fieldId: string) => {
    setShowKeys((prev) => ({ ...prev, [fieldId]: !prev[fieldId] }));
  };

  const updateCredential = (gateway: PaymentGateway, field: string, value: string) => {
    setSettings((prev) => ({
      ...prev,
      [gateway]: { ...prev[gateway], [field]: value },
    }));
  };

  const renderCredentialField = (
    label: string,
    fieldId: string,
    value: string,
    gateway: PaymentGateway,
    field: string,
    placeholder: string
  ) => {
    const isVisible = showKeys[fieldId];
    return (
      <div className="form-group" key={fieldId}>
        <label className="form-label">{label}</label>
        <div style={{ display: "flex", gap: 8 }}>
          <input
            className="form-input"
            type={isVisible ? "text" : "password"}
            value={value}
            onChange={(e) => updateCredential(gateway, field, e.target.value)}
            placeholder={placeholder}
            autoComplete="off"
            style={{ flex: 1, fontFamily: isVisible ? "monospace" : "inherit" }}
          />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => toggleKeyVisibility(fieldId)}
            style={{ padding: "6px 12px", fontSize: "0.78rem", whiteSpace: "nowrap" }}
          >
            {isVisible ? "🙈 Hide" : "👁 Show"}
          </button>
        </div>
        {value && (
          <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)", marginTop: 4 }}>
            🔒 Stored (encrypted): {maskPaymentKey(value)}
          </div>
        )}
      </div>
    );
  };

  const renderGatewayConfig = (gw: PaymentGateway) => {
    const info = GATEWAY_INFO[gw];
    const gwConfig = settings.gateways[gw];

    return (
      <div className="card animate-fade-in" style={{ marginBottom: 16 }}>
        {/* Gateway Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <GatewayLogo gateway={gw} size={48} />
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <h3 style={{ margin: 0, color: info.color }}>{info.name}</h3>
                <span
                  style={{
                    fontSize: "0.68rem",
                    padding: "2px 8px",
                    borderRadius: 10,
                    background: `${info.color}22`,
                    color: info.color,
                    border: `1px solid ${info.color}44`,
                  }}
                >
                  {info.badge}
                </span>
                {gwConfig.isEnabled && (
                  <span
                    style={{
                      fontSize: "0.68rem",
                      padding: "2px 8px",
                      borderRadius: 10,
                      background: "rgba(16, 185, 129, 0.15)",
                      color: "var(--success)",
                      border: "1px solid rgba(16, 185, 129, 0.3)",
                    }}
                  >
                    ✓ Active
                  </span>
                )}
              </div>
              <p style={{ margin: "4px 0 0", fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                {info.description}
              </p>
            </div>
          </div>
          <button
            className={`btn ${gwConfig.isEnabled ? "btn-primary" : "btn-secondary"}`}
            onClick={() => handleSetActive(gw)}
            style={{ fontSize: "0.82rem", padding: "8px 16px" }}
          >
            {gwConfig.isEnabled ? "✓ Enabled" : "Enable"}
          </button>
        </div>

        {/* Credential Fields */}
        {gw === "razorpay" && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {renderCredentialField("Razorpay Key ID", "rzp_key", settings.razorpay.keyId, "razorpay", "keyId", "rzp_live_xxxxxxxxxxxx or rzp_test_xxxxxxxxxxxx")}
              {renderCredentialField("Razorpay Key Secret", "rzp_secret", settings.razorpay.keySecret, "razorpay", "keySecret", "Your Razorpay Secret Key")}
            </div>
            <div className="form-group">
              <label className="form-label">Environment</label>
              <select
                className="form-select"
                value={settings.razorpay.environment}
                onChange={(e) => updateCredential("razorpay", "environment", e.target.value)}
              >
                <option value="sandbox">🧪 Test Mode (Sandbox)</option>
                <option value="production">🚀 Live (Production)</option>
              </select>
            </div>
          </>
        )}

        {gw === "paypal" && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {renderCredentialField("PayPal Client ID", "pp_client", settings.paypal.clientId, "paypal", "clientId", "Your PayPal REST API Client ID")}
              {renderCredentialField("PayPal Client Secret", "pp_secret", settings.paypal.clientSecret, "paypal", "clientSecret", "Your PayPal REST API Secret")}
            </div>
            <div className="form-group">
              <label className="form-label">Environment</label>
              <select
                className="form-select"
                value={settings.paypal.environment}
                onChange={(e) => updateCredential("paypal", "environment", e.target.value)}
              >
                <option value="sandbox">🧪 Sandbox (developer.paypal.com)</option>
                <option value="production">🚀 Live (Production)</option>
              </select>
            </div>
          </>
        )}

        {gw === "cashfree" && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {renderCredentialField("Cashfree App ID", "cf_app", settings.cashfree.appId, "cashfree", "appId", "Your Cashfree App ID")}
              {renderCredentialField("Cashfree Secret Key", "cf_secret", settings.cashfree.secretKey, "cashfree", "secretKey", "Your Cashfree Secret Key")}
            </div>
            <div className="form-group">
              <label className="form-label">Environment</label>
              <select
                className="form-select"
                value={settings.cashfree.environment}
                onChange={(e) => updateCredential("cashfree", "environment", e.target.value)}
              >
                <option value="sandbox">🧪 Sandbox (sandbox.cashfree.com)</option>
                <option value="production">🚀 Production (api.cashfree.com)</option>
              </select>
            </div>
          </>
        )}

        {gw === "youpi" && (
          <>
            <div
              style={{
                padding: "10px 14px",
                borderRadius: 8,
                marginBottom: 16,
                fontSize: "0.8rem",
                background: "rgba(16, 185, 129, 0.1)",
                border: "1px solid rgba(16, 185, 129, 0.3)",
                color: "var(--success)",
              }}
            >
              <strong>🧪 Experimental — 0% Transaction Fee!</strong>
              <div>
                YouPI-PG is an open-source, self-hosted UPI payment gateway. You run the server on your own machine.
                Clone from: <span style={{ fontFamily: "monospace" }}>github.com/youpi-pg/YouPI-PG</span>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {renderCredentialField("Merchant ID", "yp_merchant", settings.youpi.merchantId, "youpi", "merchantId", "Your YouPI Merchant ID")}
              {renderCredentialField("Webhook Secret", "yp_webhook", settings.youpi.webhookSecret, "youpi", "webhookSecret", "HMAC Webhook Verification Secret")}
            </div>
            {renderCredentialField("Server Endpoint", "yp_endpoint", settings.youpi.serverEndpoint, "youpi", "serverEndpoint", "http://localhost:4242 or https://youpi.yourdomain.com")}
          </>
        )}

        {/* Action Buttons */}
        <div style={{ display: "flex", gap: 10, marginTop: 16, alignItems: "center" }}>
          <button
            className="btn btn-primary"
            onClick={handleSave}
            disabled={saving}
            style={{ fontSize: "0.82rem" }}
          >
            {saving ? "Saving..." : "💾 Save & Encrypt"}
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => handleTestConnection(gw)}
            disabled={testing}
            style={{ fontSize: "0.82rem" }}
          >
            {testing ? "Testing..." : "🔌 Test Connection"}
          </button>
          {gwConfig.lastTestedAt && (
            <span style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
              Last tested: {new Date(gwConfig.lastTestedAt).toLocaleString()} —{" "}
              <span style={{ color: gwConfig.testResult === "success" ? "var(--success)" : "var(--error)" }}>
                {gwConfig.testResult === "success" ? "✅ Pass" : "❌ Failed"}
              </span>
            </span>
          )}
        </div>

        {/* Test Result */}
        {testResult && activeGateway === gw && (
          <div
            style={{
              marginTop: 12,
              padding: "10px 14px",
              borderRadius: 8,
              fontSize: "0.82rem",
              background: testResult.success ? "rgba(16, 185, 129, 0.1)" : "rgba(239, 68, 68, 0.1)",
              border: `1px solid ${testResult.success ? "rgba(16, 185, 129, 0.3)" : "rgba(239, 68, 68, 0.3)"}`,
              color: testResult.success ? "var(--success)" : "var(--error)",
            }}
          >
            <strong>{testResult.success ? "✅ Connection Successful" : "❌ Connection Failed"}</strong>
            <div>{testResult.message}</div>
            {testResult.latencyMs > 0 && (
              <div style={{ fontSize: "0.72rem", marginTop: 4 }}>Latency: {testResult.latencyMs}ms</div>
            )}
          </div>
        )}

        {/* Security Badge */}
        <div
          style={{
            marginTop: 16,
            padding: "8px 12px",
            borderRadius: 8,
            fontSize: "0.72rem",
            background: "var(--bg-elevated)",
            border: "1px solid var(--border-subtle)",
            color: "var(--text-secondary)",
            display: "flex",
            gap: 16,
          }}
        >
          <span>🔐 AES-256-GCM Encrypted at Rest</span>
          <span>🛡️ SSRF Defense Active</span>
          <span>🚫 Keys Never Logged</span>
          <span>📋 Audit Trail Enabled</span>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "60vh" }}>
        <div style={{ textAlign: "center", color: "var(--text-secondary)" }}>
          <div style={{ fontSize: "2rem", marginBottom: 8 }}>🔐</div>
          <div>Decrypting payment vault...</div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="main-header no-print">
        <div>
          <h1>Payment Gateways</h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: "4px 0 0 0" }}>
            Razorpay • PayPal • Cashfree • YouPI-PG — Encrypted credentials, payment links, and audit trail
          </p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn btn-primary" onClick={() => setShowLinkModal(true)}>
            🔗 Generate Payment Link
          </button>
        </div>
      </div>

      <div className="main-body no-print">
        {/* Tab Navigation */}
        <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
          {([
            { id: "gateways" as TabView, label: "⚙️ Gateway Setup" },
            { id: "payment-links" as TabView, label: "🔗 Payment Links" },
            { id: "history" as TabView, label: "💰 Payment History" },
            { id: "audit" as TabView, label: "📋 Security Audit" },
            { id: "production-guides" as TabView, label: "📖 Production Setup Guides" },
          ]).map((tab) => (
            <button
              key={tab.id}
              className="btn btn-secondary"
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: "8px 16px",
                fontSize: "0.85rem",
                background: activeTab === tab.id ? "rgba(118, 43, 255, 0.25)" : "var(--bg-card)",
                borderColor: activeTab === tab.id ? "var(--accent-electric-violet)" : "var(--border-subtle)",
                color: activeTab === tab.id ? "var(--text-primary)" : "var(--text-secondary)",
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* GATEWAYS TAB */}
        {activeTab === "gateways" && (
          <div>
            {/* Gateway Selector */}
            <div style={{ display: "flex", gap: 10, marginBottom: 20 }}>
              {(["razorpay", "paypal", "cashfree", "youpi"] as PaymentGateway[]).map((gw) => {
                const info = GATEWAY_INFO[gw];
                const gwConfig = settings.gateways[gw];
                return (
                  <button
                    key={gw}
                    className="btn btn-secondary"
                    onClick={() => { setActiveGateway(gw); setTestResult(null); }}
                    style={{
                      flex: 1,
                      padding: "12px 16px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 12,
                      textAlign: "left",
                      background: activeGateway === gw ? `${info.color}22` : "var(--bg-card)",
                      borderColor: activeGateway === gw ? info.color : "var(--border-subtle)",
                      position: "relative",
                    }}
                  >
                    <GatewayLogo gateway={gw} size={38} />
                    <div>
                      <div style={{ fontWeight: 600, color: activeGateway === gw ? info.color : "var(--text-primary)" }}>
                        {info.name}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)", marginTop: 2 }}>
                        {gwConfig.isConfigured ? "✅ Configured" : "⚠️ Not Set Up"}
                      </div>
                    </div>
                    {gwConfig.isEnabled && (
                      <div
                        style={{
                          position: "absolute",
                          top: 6,
                          right: 6,
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          background: "var(--success)",
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {renderGatewayConfig(activeGateway)}
          </div>
        )}

        {/* PAYMENT LINKS TAB */}
        {activeTab === "payment-links" && (
          <div className="card animate-fade-in">
            <h3 style={{ margin: "0 0 16px" }}>Generated Payment Links</h3>
            {paymentLinks.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">🔗</div>
                <h3>No payment links yet</h3>
                <p>Generate a payment link for any unpaid invoice using the button above.</p>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Gateway</th>
                    <th>Link ID</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th>Link</th>
                  </tr>
                </thead>
                <tbody>
                  {paymentLinks.map((link, idx) => (
                    <tr key={idx}>
                      <td>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, color: GATEWAY_INFO[link.gateway]?.color || "var(--text-primary)", fontWeight: 600 }}>
                          <GatewayLogo gateway={link.gateway} size={22} />
                          {GATEWAY_INFO[link.gateway]?.name || link.gateway}
                        </span>
                      </td>
                      <td style={{ fontFamily: "monospace", fontSize: "0.8rem" }}>{link.linkId.slice(0, 20)}...</td>
                      <td style={{ fontWeight: 600 }}>{link.currency} {link.amount.toLocaleString()}</td>
                      <td>
                        <span className={`badge ${link.status === "paid" ? "badge-paid" : link.status === "created" ? "badge-sent" : "badge-draft"}`}>
                          {link.status}
                        </span>
                      </td>
                      <td style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                        {new Date(link.createdAt).toLocaleDateString()}
                      </td>
                      <td>
                        <button
                          className="btn btn-secondary"
                          style={{ padding: "4px 10px", fontSize: "0.75rem" }}
                          onClick={() => navigator.clipboard.writeText(link.linkUrl)}
                        >
                          📋 Copy Link
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* PAYMENT HISTORY TAB */}
        {activeTab === "history" && (
          <div className="card animate-fade-in">
            <h3 style={{ margin: "0 0 16px" }}>Payment History</h3>
            {paymentRecords.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">💰</div>
                <h3>No payments recorded yet</h3>
                <p>Payments will appear here once clients pay through your generated links.</p>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Gateway</th>
                    <th>Transaction ID</th>
                    <th>Amount</th>
                    <th>Method</th>
                    <th>Fee</th>
                    <th>Net Amount</th>
                    <th>Status</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {paymentRecords.map((rec) => (
                    <tr key={rec.id}>
                      <td>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, color: GATEWAY_INFO[rec.gateway]?.color, fontWeight: 600 }}>
                          <GatewayLogo gateway={rec.gateway} size={22} />
                          {GATEWAY_INFO[rec.gateway]?.name}
                        </span>
                      </td>
                      <td style={{ fontFamily: "monospace", fontSize: "0.78rem" }}>{rec.transactionId.slice(0, 18)}...</td>
                      <td style={{ fontWeight: 600 }}>{rec.currency} {rec.amount.toLocaleString()}</td>
                      <td style={{ fontSize: "0.82rem" }}>{rec.method}</td>
                      <td style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>{rec.currency} {rec.gatewayFee.toFixed(2)}</td>
                      <td style={{ fontWeight: 700, color: "var(--success)" }}>{rec.currency} {rec.netAmount.toLocaleString()}</td>
                      <td>
                        <span className={`badge ${rec.status === "captured" ? "badge-paid" : "badge-sent"}`}>
                          {rec.status}
                        </span>
                      </td>
                      <td style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                        {new Date(rec.paidAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* SECURITY AUDIT TAB */}
        {activeTab === "audit" && (
          <div className="card animate-fade-in">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h3 style={{ margin: 0 }}>Payment Security Audit Trail</h3>
              <div style={{ display: "flex", gap: 8, fontSize: "0.72rem" }}>
                <span style={{ padding: "4px 10px", borderRadius: 8, background: "rgba(16, 185, 129, 0.1)", color: "var(--success)", border: "1px solid rgba(16, 185, 129, 0.3)" }}>
                  🔐 AES-256-GCM Encrypted
                </span>
                <span style={{ padding: "4px 10px", borderRadius: 8, background: "rgba(118, 43, 255, 0.1)", color: "var(--accent-electric-violet)", border: "1px solid rgba(118, 43, 255, 0.3)" }}>
                  🚫 Keys Never in Plaintext
                </span>
              </div>
            </div>
            {auditLog.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">📋</div>
                <h3>No audit entries yet</h3>
                <p>Payment actions (config changes, link creation, verifications) are logged here.</p>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Action</th>
                    <th>Gateway</th>
                    <th>Status</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLog.slice(0, 50).map((entry) => (
                    <tr key={entry.id}>
                      <td style={{ fontSize: "0.78rem", color: "var(--text-secondary)", whiteSpace: "nowrap" }}>
                        {new Date(entry.timestamp).toLocaleString()}
                      </td>
                      <td style={{ fontWeight: 600 }}>{entry.action.replace(/_/g, " ")}</td>
                      <td>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, color: GATEWAY_INFO[entry.gateway]?.color }}>
                          <GatewayLogo gateway={entry.gateway} size={20} />
                          {GATEWAY_INFO[entry.gateway]?.name || entry.gateway}
                        </span>
                      </td>
                      <td>
                        <span
                          style={{
                            fontSize: "0.72rem",
                            padding: "2px 8px",
                            borderRadius: 10,
                            background: entry.status === "success" ? "rgba(16, 185, 129, 0.15)" : "rgba(239, 68, 68, 0.15)",
                            color: entry.status === "success" ? "var(--success)" : "var(--error)",
                          }}
                        >
                          {entry.status}
                        </span>
                      </td>
                      <td style={{ fontSize: "0.78rem", color: "var(--text-secondary)", maxWidth: 300, overflow: "hidden", textOverflow: "ellipsis" }}>
                        {entry.details}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* PRODUCTION SETUP GUIDES TAB */}
        {activeTab === "production-guides" && (
          <div className="animate-fade-in" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
            <div className="card">
              <div className="card-header">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <GatewayLogo gateway="razorpay" size={30} />
                  <h3 className="card-title" style={{ color: "#528FF0", margin: 0 }}>1. Razorpay Production Setup (India)</h3>
                </div>
                <span className="badge badge-won">api.razorpay.com</span>
              </div>
              <ol style={{ paddingLeft: 18, color: "var(--text-secondary)", fontSize: "0.84rem", lineHeight: 1.75 }}>
                <li>Log in to <strong>dashboard.razorpay.com</strong> and complete Business KYC (PAN, GSTIN/Bank Cancelled Cheque) until Live Mode is activated.</li>
                <li>Switch top-bar toggle from <strong>Test Mode</strong> to <strong>Live Mode</strong>.</li>
                <li>Go to <strong>Account &amp; Settings → API Keys → Generate Key</strong>. Download and copy <code>rzp_live_...</code> Key ID and Key Secret.</li>
                <li>In AutoXcloser → Gateway Setup → Razorpay, set Mode = <strong>Production (Live)</strong>, paste Key ID &amp; Secret, and click <strong>Test Connection</strong>.</li>
                <li>To verify live invoices, generate a ₹10 test payment link on a draft invoice, pay via UPI, and confirm settlement shows under Transactions.</li>
              </ol>
            </div>

            <div className="card">
              <div className="card-header">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <GatewayLogo gateway="paypal" size={30} />
                  <h3 className="card-title" style={{ color: "#246BFF", margin: 0 }}>2. PayPal Production Setup (International USD/EUR)</h3>
                </div>
                <span className="badge badge-contacted">api-m.paypal.com</span>
              </div>
              <ol style={{ paddingLeft: 18, color: "var(--text-secondary)", fontSize: "0.84rem", lineHeight: 1.75 }}>
                <li>Convert your PayPal account to a <strong>PayPal Business</strong> account and link/verify your bank for cross-border remittance (FIRA compliant).</li>
                <li>Open <strong>developer.paypal.com/dashboard</strong> → <strong>Apps &amp; Credentials</strong> → toggle to <strong>Live</strong>.</li>
                <li>Click <strong>Create App</strong> (Type: Merchant), copy the Live <strong>Client ID</strong> and <strong>Client Secret</strong>.</li>
                <li>Ensure <strong>Orders v2</strong> and <strong>Invoicing</strong> scopes are enabled on the Live app settings.</li>
                <li>Paste Live credentials in AutoXcloser → PayPal tab with Environment = <strong>Production</strong> and click Test Connection.</li>
              </ol>
            </div>

            <div className="card">
              <div className="card-header">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <GatewayLogo gateway="cashfree" size={30} />
                  <h3 className="card-title" style={{ color: "#762BFF", margin: 0 }}>3. Cashfree Payments Production Setup</h3>
                </div>
                <span className="badge badge-proposal">api.cashfree.com</span>
              </div>
              <ol style={{ paddingLeft: 18, color: "var(--text-secondary)", fontSize: "0.84rem", lineHeight: 1.75 }}>
                <li>Complete merchant onboarding and KYC at <strong>merchant.cashfree.com</strong> and request Payment Links &amp; PG v3 activation.</li>
                <li>In Dashboard → <strong>Developers → API Keys (Production)</strong>, generate your <code>x-client-id</code> App ID and <code>x-client-secret</code>.</li>
                <li>Whitelist your static/office IP if IP-whitelisting is turned on in Cashfree Security Settings (optional for PG Payment Links).</li>
                <li>Paste App ID + Secret Key into AutoXcloser → Cashfree tab with Environment = <strong>Production</strong> and click Test Connection.</li>
              </ol>
            </div>

            <div className="card">
              <div className="card-header">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <GatewayLogo gateway="youpi" size={30} />
                  <h3 className="card-title" style={{ color: "#10B981", margin: 0 }}>4. YouPI-PG Setup (Self-Hosted 0% Fee UPI)</h3>
                </div>
                <span className="badge badge-draft">Experimental Self-Hosted</span>
              </div>
              <ol style={{ paddingLeft: 18, color: "var(--text-secondary)", fontSize: "0.84rem", lineHeight: 1.75 }}>
                <li>Clone &amp; deploy the open-source server from <code>github.com/youpi-pg/YouPI-PG</code> onto HTTPS (your domain or VPS behind TLS) or localhost.</li>
                <li>Configure your merchant VPA (<code>yourname@upi</code>) and API Token in YouPI-PG's <code>.env</code> configuration.</li>
                <li>Add your Base URL (must use <code>https://</code> for remote servers or <code>http://localhost</code> for local testing) + API Key in AutoXcloser.</li>
                <li><strong>Important Security Note:</strong> Verify every YouPI-PG settlement in your bank/UPI app before marking invoices as Paid in Accounting Prime.</li>
              </ol>
            </div>
          </div>
        )}
      </div>

      {/* GENERATE PAYMENT LINK MODAL */}
      {showLinkModal && (
        <div className="modal-overlay no-print" onClick={() => setShowLinkModal(false)}>
          <div
            className="modal-content animate-fade-in"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 560 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h3 className="modal-title" style={{ margin: 0 }}>Generate Payment Link</h3>
              <button className="btn btn-ghost" onClick={() => setShowLinkModal(false)}>✕</button>
            </div>

            <div className="form-group">
              <label className="form-label">Select Unpaid Invoice</label>
              <select
                className="form-select"
                value={selectedInvoiceId}
                onChange={(e) => setSelectedInvoiceId(e.target.value)}
              >
                <option value="">Choose an invoice...</option>
                {invoices
                  .filter((i) => i.status !== "paid" && i.status !== "cancelled")
                  .map((inv) => {
                    const client = clients.find((c) => c.id === inv.client_id);
                    return (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoice_number} — {client?.name || "Unknown"} — {inv.currency} {inv.total.toLocaleString()}
                      </option>
                    );
                  })}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Payment Gateway</label>
              <select
                className="form-select"
                value={linkGateway}
                onChange={(e) => setLinkGateway(e.target.value as PaymentGateway)}
              >
                {(["razorpay", "paypal", "cashfree", "youpi"] as PaymentGateway[])
                  .filter((gw) => settings.gateways[gw].isConfigured)
                  .map((gw) => (
                    <option key={gw} value={gw}>
                      {GATEWAY_INFO[gw].name} {gw === "youpi" ? "(0% Fee)" : ""}
                    </option>
                  ))}
                {Object.values(settings.gateways).every((g) => !g.isConfigured) && (
                  <option disabled>No gateways configured — set up credentials first</option>
                )}
              </select>
            </div>

            {linkError && (
              <div
                style={{
                  padding: "10px 14px",
                  borderRadius: 8,
                  fontSize: "0.82rem",
                  background: "rgba(239, 68, 68, 0.1)",
                  border: "1px solid rgba(239, 68, 68, 0.3)",
                  color: "var(--error)",
                  marginBottom: 12,
                }}
              >
                ❌ {linkError}
              </div>
            )}

            {generatedLink && (
              <div
                style={{
                  padding: "14px",
                  borderRadius: 8,
                  fontSize: "0.82rem",
                  background: "rgba(16, 185, 129, 0.1)",
                  border: "1px solid rgba(16, 185, 129, 0.3)",
                  marginBottom: 12,
                }}
              >
                <strong style={{ color: "var(--success)" }}>✅ Payment Link Created!</strong>
                <div style={{ marginTop: 8, fontFamily: "monospace", wordBreak: "break-all", color: "var(--accent-cyan-glow)" }}>
                  {generatedLink.linkUrl}
                </div>
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button
                    className="btn btn-primary"
                    style={{ fontSize: "0.78rem", padding: "6px 12px" }}
                    onClick={() => navigator.clipboard.writeText(generatedLink.linkUrl)}
                  >
                    📋 Copy Link
                  </button>
                </div>
              </div>
            )}

            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowLinkModal(false)}>
                Close
              </button>
              <button
                className="btn btn-primary"
                onClick={handleGenerateLink}
                disabled={!selectedInvoiceId || generatingLink}
              >
                {generatingLink ? "Generating..." : "🔗 Generate Link"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
