/**
 * AutoXcloser — Tally-Style Double-Entry Accounting & Ledger Module (Phase 3)
 * 
 * Features:
 * - General Ledger with running debit/credit entries
 * - Quick Journal / Expense Voucher Entry (Tally-style)
 * - Real-Time Trial Balance with Double-Entry Balance Verification
 * - Profit & Loss (P&L) Statement
 * - GST Tax Summary & Foreign Export Reconciliation (GSTR-1 Table 6A)
 */

import React, { useEffect, useState } from "react";
import {
  listLedgerEntries,
  createJournalEntry,
  getFinancialReports,
  type LedgerEntry,
  type FinancialReports,
  type CreateJournalEntryRequest,
} from "../lib/api";

const COMMON_ACCOUNTS = [
  // Assets
  { name: "Bank & Cash Accounts", type: "Asset" },
  { name: "Accounts Receivable", type: "Asset" },
  { name: "Cash on Hand", type: "Asset" },
  // Liabilities
  { name: "GST Payable", type: "Liability" },
  { name: "TDS Payable", type: "Liability" },
  { name: "Accounts Payable", type: "Liability" },
  // Equity
  { name: "Capital & Retained Earnings", type: "Equity" },
  // Revenue
  { name: "Service Revenue", type: "Revenue" },
  { name: "Retainer Income", type: "Revenue" },
  { name: "Consulting Revenue", type: "Revenue" },
  // Expenses
  { name: "Cloud & AI API Compute", type: "Expense" },
  { name: "Development Software & Tools", type: "Expense" },
  { name: "Subcontractor & Prompt Engineer Fees", type: "Expense" },
  { name: "Legal & Regulatory Compliance", type: "Expense" },
  { name: "Office & Internet Expenses", type: "Expense" },
];

export default function AccountingPage() {
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [reports, setReports] = useState<FinancialReports | null>(null);
  const [activeTab, setActiveTab] = useState<"ledger" | "trial_balance" | "pnl" | "gst">("ledger");
  const [accountFilter, setAccountFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [loading, setLoading] = useState(true);

  const [voucherData, setVoucherData] = useState<CreateJournalEntryRequest>({
    entry_date: new Date().toISOString().slice(0, 10),
    debit_account: "Cloud & AI API Compute",
    credit_account: "Bank & Cash Accounts",
    amount: 5000,
    narration: "",
  });

  useEffect(() => {
    loadAccountingData();
  }, []);

  const loadAccountingData = async () => {
    try {
      const [l, r] = await Promise.all([
        listLedgerEntries(),
        getFinancialReports(),
      ]);
      setEntries(l);
      setReports(r);
    } catch (err) {
      console.error("Failed to load accounting data:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createJournalEntry(voucherData);
      await loadAccountingData();
      setShowVoucherModal(false);
      setVoucherData({
        entry_date: new Date().toISOString().slice(0, 10),
        debit_account: "Cloud & AI API Compute",
        credit_account: "Bank & Cash Accounts",
        amount: 5000,
        narration: "",
      });
    } catch (err) {
      console.error("Error creating voucher:", err);
    }
  };

  const formatCurrency = (amount: number, prefix: string = "₹ ") => {
    return (
      prefix +
      new Intl.NumberFormat("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(amount)
    );
  };

  const filteredEntries = entries.filter((e) => {
    const matchesAccount =
      accountFilter === "all" ||
      e.account_name.toLowerCase() === accountFilter.toLowerCase();
    const matchesSearch =
      !searchQuery ||
      e.account_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (e.narration || "").toLowerCase().includes(searchQuery.toLowerCase());
    return matchesAccount && matchesSearch;
  });

  return (
    <>
      {/* Page Header */}
      <div className="main-header no-print">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h1>Tally-Style Accounting & Ledger</h1>
          <span
            style={{
              fontSize: "0.75rem",
              background: reports?.is_balanced
                ? "rgba(34, 197, 94, 0.15)"
                : "rgba(239, 68, 68, 0.15)",
              color: reports?.is_balanced ? "var(--success)" : "var(--error)",
              padding: "4px 10px",
              borderRadius: "var(--radius-md)",
              border: reports?.is_balanced
                ? "1px solid rgba(34, 197, 94, 0.3)"
                : "1px solid rgba(239, 68, 68, 0.3)",
              fontWeight: 600,
            }}
          >
            {reports?.is_balanced ? "✓ Double-Entry Balanced" : "⚠️ Unbalanced Books"}
          </span>
        </div>

        <button className="btn btn-primary" onClick={() => setShowVoucherModal(true)}>
          + Record Expense Voucher
        </button>
      </div>

      <div className="main-body">
        {/* Top Financial Stat Highlights */}
        <div className="stats-grid animate-fade-in" style={{ marginBottom: 24 }}>
          <div className="stat-card">
            <div className="stat-card-icon green">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="12" y1="1" x2="12" y2="23" />
                <path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" />
              </svg>
            </div>
            <div className="stat-card-label">Net Operating Profit</div>
            <div
              className="stat-card-value"
              style={{
                color: (reports?.net_profit || 0) >= 0 ? "var(--success)" : "var(--error)",
              }}
            >
              {formatCurrency(reports?.net_profit || 0)}
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-card-icon blue">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
                <polyline points="17 6 23 6 23 12" />
              </svg>
            </div>
            <div className="stat-card-label">Recognized Revenue</div>
            <div className="stat-card-value">{formatCurrency(reports?.total_revenue || 0)}</div>
          </div>

          <div className="stat-card">
            <div className="stat-card-icon amber">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <line x1="15" y1="9" x2="9" y2="15" />
                <line x1="9" y1="9" x2="15" y2="15" />
              </svg>
            </div>
            <div className="stat-card-label">Total Operating Expenses</div>
            <div className="stat-card-value">{formatCurrency(reports?.total_expenses || 0)}</div>
          </div>

          <div className="stat-card">
            <div className="stat-card-icon purple">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <line x1="2" y1="10" x2="22" y2="10" />
              </svg>
            </div>
            <div className="stat-card-label">GST Liability / Export Turnover</div>
            <div className="stat-card-value" style={{ fontSize: "1.2rem" }}>
              Tax: {formatCurrency(reports?.total_gst_collected || 0)}
            </div>
          </div>
        </div>

        {/* Tab Controls */}
        <div style={{ display: "flex", gap: 10, marginBottom: 20, borderBottom: "1px solid var(--border-subtle)", paddingBottom: 10 }}>
          <button
            className={`btn ${activeTab === "ledger" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setActiveTab("ledger")}
            style={{ fontSize: "0.85rem" }}
          >
            📖 General Ledger ({entries.length})
          </button>
          <button
            className={`btn ${activeTab === "trial_balance" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setActiveTab("trial_balance")}
            style={{ fontSize: "0.85rem" }}
          >
            ⚖️ Trial Balance
          </button>
          <button
            className={`btn ${activeTab === "pnl" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setActiveTab("pnl")}
            style={{ fontSize: "0.85rem" }}
          >
            📊 Profit & Loss (P&L)
          </button>
          <button
            className={`btn ${activeTab === "gst" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setActiveTab("gst")}
            style={{ fontSize: "0.85rem" }}
          >
            🇮🇳 GST & Export (GSTR-1)
          </button>
        </div>

        {/* TAB 1: GENERAL LEDGER */}
        {activeTab === "ledger" && (
          <div className="animate-fade-in">
            {/* Filters */}
            <div style={{ display: "flex", gap: 12, marginBottom: 18, flexWrap: "wrap", alignItems: "center" }}>
              <div style={{ flex: 1, minWidth: 240 }}>
                <input
                  className="form-input"
                  placeholder="🔍 Search entries by narration or account..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ background: "var(--bg-card)" }}
                />
              </div>

              <select
                className="form-select"
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
                style={{ width: 260, background: "var(--bg-card)" }}
              >
                <option value="all">-- All Ledger Accounts --</option>
                {COMMON_ACCOUNTS.map((acc) => (
                  <option key={acc.name} value={acc.name}>
                    {acc.name} ({acc.type})
                  </option>
                ))}
              </select>
            </div>

            {/* Table */}
            <div className="card">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Account Name</th>
                    <th>Narration / Voucher Details</th>
                    <th style={{ textAlign: "right" }}>Debit (Dr)</th>
                    <th style={{ textAlign: "right" }}>Credit (Cr)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEntries.map((e) => (
                    <tr key={e.id}>
                      <td style={{ whiteSpace: "nowrap", fontSize: "0.8rem" }}>{e.entry_date}</td>
                      <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                        <span
                          style={{
                            fontSize: "0.7rem",
                            padding: "2px 6px",
                            borderRadius: 6,
                            background: "rgba(118, 43, 255, 0.15)",
                            color: "var(--accent-electric-violet)",
                            marginRight: 8,
                          }}
                        >
                          {e.debit > 0 ? "Dr" : "Cr"}
                        </span>
                        {e.account_name}
                      </td>
                      <td style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                        {e.narration || "General Journal Voucher"}
                      </td>
                      <td
                        style={{
                          textAlign: "right",
                          fontWeight: 600,
                          color: e.debit > 0 ? "var(--text-primary)" : "var(--text-muted)",
                        }}
                      >
                        {e.debit > 0 ? formatCurrency(e.debit) : "—"}
                      </td>
                      <td
                        style={{
                          textAlign: "right",
                          fontWeight: 600,
                          color: e.credit > 0 ? "var(--accent-cyan-glow)" : "var(--text-muted)",
                        }}
                      >
                        {e.credit > 0 ? formatCurrency(e.credit) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: TRIAL BALANCE */}
        {activeTab === "trial_balance" && reports && (
          <div className="animate-fade-in">
            <div className="card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 16,
                  paddingBottom: 12,
                  borderBottom: "1px solid var(--border-subtle)",
                }}
              >
                <div>
                  <h3 style={{ fontSize: "1.1rem", margin: 0 }}>Trial Balance Statement</h3>
                  <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", margin: 0 }}>
                    As of {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} · Dual-sided verification
                  </p>
                </div>

                <span
                  style={{
                    fontSize: "0.8rem",
                    padding: "4px 12px",
                    borderRadius: 8,
                    background: reports.is_balanced
                      ? "rgba(34, 197, 94, 0.15)"
                      : "rgba(239, 68, 68, 0.15)",
                    color: reports.is_balanced ? "var(--success)" : "var(--error)",
                    fontWeight: 600,
                  }}
                >
                  {reports.is_balanced
                    ? "✓ Equations Balance (Debits = Credits)"
                    : "⚠️ Imbalance Detected"}
                </span>
              </div>

              <table className="data-table">
                <thead>
                  <tr>
                    <th>Account Title</th>
                    <th>Classification</th>
                    <th style={{ textAlign: "right" }}>Total Debits (₹)</th>
                    <th style={{ textAlign: "right" }}>Total Credits (₹)</th>
                    <th style={{ textAlign: "right" }}>Net Closing Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.trial_balance.map((acc) => (
                    <tr key={acc.account_name}>
                      <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                        {acc.account_name}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            acc.account_type === "Asset"
                              ? "badge-contacted"
                              : acc.account_type === "Liability"
                              ? "badge-negotiation"
                              : acc.account_type === "Revenue"
                              ? "badge-won"
                              : "badge-draft"
                          }`}
                        >
                          {acc.account_type}
                        </span>
                      </td>
                      <td style={{ textAlign: "right", fontFamily: "var(--font-heading)" }}>
                        {acc.total_debit > 0 ? formatCurrency(acc.total_debit) : "—"}
                      </td>
                      <td style={{ textAlign: "right", fontFamily: "var(--font-heading)" }}>
                        {acc.total_credit > 0 ? formatCurrency(acc.total_credit) : "—"}
                      </td>
                      <td
                        style={{
                          textAlign: "right",
                          fontWeight: 700,
                          fontFamily: "var(--font-heading)",
                          color: acc.net_balance >= 0 ? "var(--text-primary)" : "var(--error)",
                        }}
                      >
                        {formatCurrency(acc.net_balance)}
                      </td>
                    </tr>
                  ))}
                  {/* Grand Totals */}
                  <tr
                    style={{
                      borderTop: "2px solid var(--accent-electric-violet)",
                      background: "rgba(118, 43, 255, 0.05)",
                    }}
                  >
                    <td colSpan={2} style={{ fontWeight: 700, color: "var(--text-primary)" }}>
                      GRAND TOTALS
                    </td>
                    <td
                      style={{
                        textAlign: "right",
                        fontWeight: 700,
                        fontFamily: "var(--font-heading)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {formatCurrency(reports.total_debits)}
                    </td>
                    <td
                      style={{
                        textAlign: "right",
                        fontWeight: 700,
                        fontFamily: "var(--font-heading)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {formatCurrency(reports.total_credits)}
                    </td>
                    <td
                      style={{
                        textAlign: "right",
                        fontWeight: 700,
                        color: reports.is_balanced ? "var(--success)" : "var(--error)",
                      }}
                    >
                      {reports.is_balanced ? "✓ Balanced" : "Diff: ₹ " + Math.abs(reports.total_debits - reports.total_credits)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: PROFIT & LOSS STATEMENT */}
        {activeTab === "pnl" && reports && (
          <div className="animate-fade-in" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
            {/* Revenue Column */}
            <div className="card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  borderBottom: "1px solid var(--border-subtle)",
                  paddingBottom: 12,
                  marginBottom: 16,
                }}
              >
                <h3 style={{ fontSize: "1.1rem", color: "var(--success)" }}>
                  Operating Revenue
                </h3>
                <span style={{ fontWeight: 700, fontFamily: "var(--font-heading)" }}>
                  {formatCurrency(reports.total_revenue)}
                </span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {reports.trial_balance
                  .filter((a) => a.account_type === "Revenue")
                  .map((rev) => (
                    <div
                      key={rev.account_name}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        padding: "8px 0",
                        borderBottom: "1px solid rgba(255,255,255,0.03)",
                      }}
                    >
                      <span style={{ color: "var(--text-secondary)" }}>{rev.account_name}</span>
                      <span style={{ fontWeight: 600, fontFamily: "var(--font-heading)" }}>
                        {formatCurrency(rev.net_balance)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            {/* Expenses Column */}
            <div className="card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  borderBottom: "1px solid var(--border-subtle)",
                  paddingBottom: 12,
                  marginBottom: 16,
                }}
              >
                <h3 style={{ fontSize: "1.1rem", color: "var(--error)" }}>
                  Operating Expenses
                </h3>
                <span style={{ fontWeight: 700, fontFamily: "var(--font-heading)" }}>
                  {formatCurrency(reports.total_expenses)}
                </span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {reports.trial_balance
                  .filter((a) => a.account_type === "Expense")
                  .map((exp) => (
                    <div
                      key={exp.account_name}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        padding: "8px 0",
                        borderBottom: "1px solid rgba(255,255,255,0.03)",
                      }}
                    >
                      <span style={{ color: "var(--text-secondary)" }}>{exp.account_name}</span>
                      <span style={{ fontWeight: 600, fontFamily: "var(--font-heading)" }}>
                        {formatCurrency(exp.net_balance)}
                      </span>
                    </div>
                  ))}
              </div>

              {/* Net Operating Income Summary */}
              <div
                style={{
                  marginTop: 24,
                  padding: "16px",
                  borderRadius: "var(--radius-md)",
                  background:
                    reports.net_profit >= 0
                      ? "rgba(34, 197, 94, 0.08)"
                      : "rgba(239, 68, 68, 0.08)",
                  border:
                    reports.net_profit >= 0
                      ? "1px solid rgba(34, 197, 94, 0.3)"
                      : "1px solid rgba(239, 68, 68, 0.3)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <div style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)" }}>
                    Net Agency Profit
                  </div>
                  <div style={{ fontSize: "1.3rem", fontWeight: 700, fontFamily: "var(--font-heading)", color: reports.net_profit >= 0 ? "var(--success)" : "var(--error)" }}>
                    {formatCurrency(reports.net_profit)}
                  </div>
                </div>

                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Net Margin</div>
                  <div style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--accent-cyan-glow)" }}>
                    {reports.total_revenue > 0
                      ? `${Math.round((reports.net_profit / reports.total_revenue) * 100)}%`
                      : "0%"}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: GST & EXPORT SUMMARY */}
        {activeTab === "gst" && reports && (
          <div className="animate-fade-in" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
            {/* Domestic GST Invoicing */}
            <div className="card">
              <h3 style={{ fontSize: "1.1rem", marginBottom: 14, color: "var(--accent-orbit-blue)" }}>
                🇮🇳 Domestic GST Summary (SAC 998314)
              </h3>
              <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: 16 }}>
                Reported under Table 4 (B2B Supplies) of GSTR-1. Standard 18% GST rate applied on Indian clients.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                  <span style={{ color: "var(--text-muted)" }}>Domestic Taxable Value</span>
                  <span style={{ fontWeight: 600, fontFamily: "var(--font-heading)" }}>
                    {formatCurrency(reports.total_domestic_taxable)}
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                  <span style={{ color: "var(--text-muted)" }}>GST Collected @ 18%</span>
                  <span style={{ fontWeight: 700, color: "var(--warning)", fontFamily: "var(--font-heading)" }}>
                    {formatCurrency(reports.total_gst_collected)}
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
                  <span style={{ color: "var(--text-muted)" }}>Total Domestic Realization</span>
                  <span style={{ fontWeight: 700, color: "var(--text-primary)", fontFamily: "var(--font-heading)" }}>
                    {formatCurrency(reports.total_domestic_taxable + reports.total_gst_collected)}
                  </span>
                </div>
              </div>
            </div>

            {/* Export Under LUT */}
            <div className="card">
              <h3 style={{ fontSize: "1.1rem", marginBottom: 14, color: "var(--accent-cyan-glow)" }}>
                🌍 Export of Services Under LUT (0% IGST)
              </h3>
              <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: 16 }}>
                Reported under Table 6A (Exports without payment of tax under LUT) of GSTR-1.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                  <span style={{ color: "var(--text-muted)" }}>Total Export Turnover (0% IGST)</span>
                  <span style={{ fontWeight: 700, color: "var(--accent-cyan-glow)", fontFamily: "var(--font-heading)" }}>
                    {formatCurrency(reports.total_export_turnover)}
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                  <span style={{ color: "var(--text-muted)" }}>Integrated Tax (IGST) Payable</span>
                  <span style={{ fontWeight: 600, color: "var(--success)" }}>
                    ₹ 0.00 (Zero-Rated under LUT)
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
                  <span style={{ color: "var(--text-muted)" }}>RBI FEMA Realization Period</span>
                  <span style={{ fontWeight: 600 }}>15 Months from Invoice Date</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* RECORD JOURNAL / EXPENSE VOUCHER MODAL */}
      {showVoucherModal && (
        <div className="modal-overlay" onClick={() => setShowVoucherModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3 className="modal-title">Record Expense / Journal Voucher</h3>
            <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: 18 }}>
              Tally-style double-entry record: Debits and credits will balance automatically.
            </p>

            <form onSubmit={handleCreateVoucher}>
              <div className="form-group">
                <label className="form-label">Voucher Date</label>
                <input
                  className="form-input"
                  type="date"
                  required
                  value={voucherData.entry_date}
                  onChange={(e) => setVoucherData({ ...voucherData, entry_date: e.target.value })}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Debit (Dr) Account *</label>
                  <select
                    className="form-select"
                    value={voucherData.debit_account}
                    onChange={(e) => setVoucherData({ ...voucherData, debit_account: e.target.value })}
                  >
                    {COMMON_ACCOUNTS.filter((a) => a.type === "Expense" || a.type === "Asset").map((a) => (
                      <option key={a.name} value={a.name}>
                        {a.name} ({a.type})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Credit (Cr) Account *</label>
                  <select
                    className="form-select"
                    value={voucherData.credit_account}
                    onChange={(e) => setVoucherData({ ...voucherData, credit_account: e.target.value })}
                  >
                    {COMMON_ACCOUNTS.filter((a) => a.type === "Asset" || a.type === "Liability" || a.type === "Revenue").map((a) => (
                      <option key={a.name} value={a.name}>
                        {a.name} ({a.type})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Amount (₹) *</label>
                <input
                  className="form-input"
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={voucherData.amount}
                  onChange={(e) => setVoucherData({ ...voucherData, amount: parseFloat(e.target.value) || 0 })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Narration / Expense Purpose *</label>
                <textarea
                  className="form-textarea"
                  required
                  placeholder="e.g. OpenAI GPT-4o API compute tokens for client workflows"
                  value={voucherData.narration}
                  onChange={(e) => setVoucherData({ ...voucherData, narration: e.target.value })}
                />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowVoucherModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Post Voucher
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
