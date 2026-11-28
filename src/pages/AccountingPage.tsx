/**
 * AutoXcloser — Accounting Prime Double-Entry & Gateway Engine
 *
 * Features mapped from Gateway of Accounting Prime:
 * - MASTERS: Create / Alter Ledger & Accounting Groups, Chart of Accounts
 * - TRANSACTIONS: Multi-Type Vouchers (Payment, Receipt, Contra, Journal, Sales, Purchase) + Day Book
 * - UTILITIES: Banking & Reconciliation
 * - REPORTS: Balance Sheet, Profit & Loss A/c, Trial Balance, Ratio Analysis, Service Summary, GSTR-1 & LUT Table 6A
 */

import React, { useEffect, useMemo, useState } from "react";
import {
  listLedgerEntries,
  createJournalEntry,
  getFinancialReports,
  listInvoices,
  type LedgerEntry,
  type FinancialReports,
  type Invoice,
} from "../lib/api";
import { getCompanyProfile, formatCompanyMoney, type CompanyProfile } from "../lib/companyStore";

type TallySection =
  | "daybook"
  | "ledger"
  | "masters_create"
  | "chart_of_accounts"
  | "banking"
  | "balance_sheet"
  | "pnl"
  | "trial_balance"
  | "ratio_analysis"
  | "service_summary"
  | "gst";

type VoucherType = "Journal" | "Payment" | "Receipt" | "Contra" | "Sales" | "Purchase";

interface CustomLedger {
  name: string;
  group: string;
  type: "Asset" | "Liability" | "Equity" | "Revenue" | "Expense";
  openingBalance: number;
  reconciled?: boolean;
}

const DEFAULT_CUSTOM_LEDGERS: CustomLedger[] = [
  { name: "Bank & Cash Accounts", group: "Bank Accounts", type: "Asset", openingBalance: 0 },
  { name: "Accounts Receivable", group: "Sundry Debtors", type: "Asset", openingBalance: 0 },
  { name: "Cash on Hand", group: "Cash-in-Hand", type: "Asset", openingBalance: 0 },
  { name: "GST Payable", group: "Duties & Taxes", type: "Liability", openingBalance: 0 },
  { name: "CGST Payable", group: "Duties & Taxes", type: "Liability", openingBalance: 0 },
  { name: "SGST Payable", group: "Duties & Taxes", type: "Liability", openingBalance: 0 },
  { name: "IGST Payable", group: "Duties & Taxes", type: "Liability", openingBalance: 0 },
  { name: "TDS Payable", group: "Duties & Taxes", type: "Liability", openingBalance: 0 },
  { name: "Accounts Payable", group: "Sundry Creditors", type: "Liability", openingBalance: 0 },
  { name: "Capital & Retained Earnings", group: "Capital Account", type: "Equity", openingBalance: 0 },
  { name: "Service Revenue", group: "Direct Incomes", type: "Revenue", openingBalance: 0 },
  { name: "Retainer Income", group: "Direct Incomes", type: "Revenue", openingBalance: 0 },
  { name: "Consulting Revenue", group: "Direct Incomes", type: "Revenue", openingBalance: 0 },
  { name: "Cloud & AI API Compute", group: "Direct Expenses", type: "Expense", openingBalance: 0 },
  { name: "Development Software & Tools", group: "Indirect Expenses", type: "Expense", openingBalance: 0 },
  { name: "Subcontractor & Prompt Engineer Fees", group: "Direct Expenses", type: "Expense", openingBalance: 0 },
  { name: "Legal & Regulatory Compliance", group: "Indirect Expenses", type: "Expense", openingBalance: 0 },
  { name: "Office & Internet Expenses", group: "Indirect Expenses", type: "Expense", openingBalance: 0 },
];

const CUSTOM_LEDGERS_KEY = "axc_tally_custom_ledgers";
const RECONCILED_IDS_KEY = "axc_tally_reconciled_ids";

const TALLY_GROUPS: Array<{ group: string; type: CustomLedger["type"] }> = [
  { group: "Bank Accounts", type: "Asset" },
  { group: "Cash-in-Hand", type: "Asset" },
  { group: "Sundry Debtors", type: "Asset" },
  { group: "Fixed Assets", type: "Asset" },
  { group: "Current Assets", type: "Asset" },
  { group: "Duties & Taxes", type: "Liability" },
  { group: "Sundry Creditors", type: "Liability" },
  { group: "Loans (Liability)", type: "Liability" },
  { group: "Capital Account", type: "Equity" },
  { group: "Reserves & Surplus", type: "Equity" },
  { group: "Direct Incomes", type: "Revenue" },
  { group: "Indirect Incomes", type: "Revenue" },
  { group: "Direct Expenses", type: "Expense" },
  { group: "Indirect Expenses", type: "Expense" },
];

export default function AccountingPage() {
  const [company, setCompany] = useState<CompanyProfile>(getCompanyProfile());
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [reports, setReports] = useState<FinancialReports | null>(null);
  const [activeSection, setActiveSection] = useState<TallySection>("daybook");
  const [accountFilter, setAccountFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [voucherType, setVoucherType] = useState<VoucherType>("Journal");
  const [loading, setLoading] = useState(true);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const [customLedgers, setCustomLedgers] = useState<CustomLedger[]>(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_LEDGERS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return DEFAULT_CUSTOM_LEDGERS;
  });

  const [reconciledIds, setReconciledIds] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(RECONCILED_IDS_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [newLedger, setNewLedger] = useState<{
    name: string;
    group: string;
    openingBalance: number;
  }>({
    name: "",
    group: "Indirect Expenses",
    openingBalance: 0,
  });

  const [alteringLedgerName, setAlteringLedgerName] = useState<string | null>(null);

  const [voucherData, setVoucherData] = useState({
    entry_date: new Date().toISOString().slice(0, 10),
    debit_account: "Cloud & AI API Compute",
    credit_account: "Bank & Cash Accounts",
    amount: 5000,
    narration: "",
  });

  useEffect(() => {
    const syncCompany = () => setCompany(getCompanyProfile());
    window.addEventListener("axc:company-changed", syncCompany);
    loadAccountingData();
    return () => window.removeEventListener("axc:company-changed", syncCompany);
  }, []);

  const loadAccountingData = async () => {
    try {
      const [l, r, inv] = await Promise.all([
        listLedgerEntries(),
        getFinancialReports(),
        listInvoices(),
      ]);
      setEntries(l);
      setReports(r);
      setInvoices(inv);
    } catch (err) {
      console.error("Failed to load accounting data:", err);
    } finally {
      setLoading(false);
    }
  };

  const openVoucherModal = (type: VoucherType) => {
    setVoucherType(type);
    const defaults: Record<VoucherType, { dr: string; cr: string }> = {
      Payment: { dr: "Cloud & AI API Compute", cr: "Bank & Cash Accounts" },
      Receipt: { dr: "Bank & Cash Accounts", cr: "Accounts Receivable" },
      Contra: { dr: "Bank & Cash Accounts", cr: "Cash on Hand" },
      Sales: { dr: "Accounts Receivable", cr: "Service Revenue" },
      Purchase: { dr: "Development Software & Tools", cr: "Accounts Payable" },
      Journal: { dr: "Cloud & AI API Compute", cr: "Bank & Cash Accounts" },
    };
    setVoucherData({
      entry_date: new Date().toISOString().slice(0, 10),
      debit_account: defaults[type].dr,
      credit_account: defaults[type].cr,
      amount: 5000,
      narration: "",
    });
    setShowVoucherModal(true);
  };

  const handleCreateVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const prefixedNarration = `[${voucherType.toUpperCase()}] ${voucherData.narration.trim()}`;
      await createJournalEntry({
        ...voucherData,
        narration: prefixedNarration,
      });
      await loadAccountingData();
      setShowVoucherModal(false);
      setStatusNote(`Posted ${voucherType} Voucher for ${formatMoney(voucherData.amount)} successfully.`);
      setTimeout(() => setStatusNote(null), 3500);
    } catch (err) {
      console.error("Error creating voucher:", err);
    }
  };

  const saveCustomLedgers = (next: CustomLedger[]) => {
    setCustomLedgers(next);
    localStorage.setItem(CUSTOM_LEDGERS_KEY, JSON.stringify(next));
  };

  const handleSaveLedgerMaster = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newLedger.name.trim();
    if (!cleanName) return;
    const grpMeta = TALLY_GROUPS.find((g) => g.group === newLedger.group) || TALLY_GROUPS[0];

    if (alteringLedgerName) {
      const updated = customLedgers.map((l) =>
        l.name === alteringLedgerName
          ? { name: cleanName, group: grpMeta.group, type: grpMeta.type, openingBalance: newLedger.openingBalance }
          : l
      );
      saveCustomLedgers(updated);
      setStatusNote(`Altered Ledger "${cleanName}" (${grpMeta.group}).`);
      setAlteringLedgerName(null);
    } else {
      if (customLedgers.some((l) => l.name.toLowerCase() === cleanName.toLowerCase())) {
        setStatusNote(`Ledger "${cleanName}" already exists.`);
        return;
      }
      saveCustomLedgers([
        ...customLedgers,
        { name: cleanName, group: grpMeta.group, type: grpMeta.type, openingBalance: newLedger.openingBalance },
      ]);
      setStatusNote(`Created Accounting Prime Ledger "${cleanName}" under ${grpMeta.group}.`);
    }
    setNewLedger({ name: "", group: "Indirect Expenses", openingBalance: 0 });
  };

  const toggleReconcile = (entryId: string) => {
    const next = { ...reconciledIds, [entryId]: !reconciledIds[entryId] };
    setReconciledIds(next);
    localStorage.setItem(RECONCILED_IDS_KEY, JSON.stringify(next));
  };

  const formatMoney = (amount: number) => formatCompanyMoney(amount, company);

  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      const matchesAccount =
        accountFilter === "all" ||
        e.account_name.toLowerCase() === accountFilter.toLowerCase();
      const matchesSearch =
        !searchQuery ||
        e.account_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (e.narration || "").toLowerCase().includes(searchQuery.toLowerCase());
      return matchesAccount && matchesSearch;
    });
  }, [entries, accountFilter, searchQuery]);

  // Derived Tally Balance Sheet & Ratio Metrics
  const balanceSheetData = useMemo(() => {
    const tb = reports?.trial_balance || [];
    const assets = tb.filter((a) => a.account_type === "Asset");
    const liabilities = tb.filter((a) => a.account_type === "Liability");
    const equity = tb.filter((a) => a.account_type === "Equity");
    const totalAssets = assets.reduce((acc, a) => acc + a.net_balance, 0);
    const totalLiabilities = liabilities.reduce((acc, a) => acc + Math.abs(a.net_balance), 0);
    const totalEquity = equity.reduce((acc, a) => acc + Math.abs(a.net_balance), 0);
    const netProfit = reports?.net_profit || 0;
    const cashInBank = assets
      .filter((a) => a.account_name.toLowerCase().includes("bank") || a.account_name.toLowerCase().includes("cash"))
      .reduce((sum, a) => sum + a.net_balance, 0);
    const receivables = assets
      .filter((a) => a.account_name.toLowerCase().includes("receivable"))
      .reduce((sum, a) => sum + a.net_balance, 0);

    return {
      assets,
      liabilities,
      equity,
      totalAssets,
      totalLiabilities,
      totalEquity,
      netProfit,
      cashInBank,
      receivables,
      currentRatio: totalLiabilities > 0 ? (totalAssets / totalLiabilities).toFixed(2) : "∞",
      netMarginPct:
        (reports?.total_revenue || 0) > 0
          ? (((reports?.net_profit || 0) / (reports?.total_revenue || 1)) * 100).toFixed(1)
          : "0.0",
    };
  }, [reports]);

  // Service / Item Profitability Summary (Invoices breakdown)
  const serviceSummaryRows = useMemo(() => {
    const map = new Map<string, { item: string; count: number; totalValue: number; paidValue: number }>();
    for (const inv of invoices) {
      const label = inv.notes?.trim() || `SAC ${inv.sac_code || "998314"} — ${inv.currency} Services`;
      const existing = map.get(label) || { item: label, count: 0, totalValue: 0, paidValue: 0 };
      existing.count += 1;
      existing.totalValue += inv.total;
      if (inv.status === "paid") existing.paidValue += inv.total;
      map.set(label, existing);
    }
    return Array.from(map.values());
  }, [invoices]);

  return (
    <>
      {/* Page Header */}
      <div className="main-header no-print">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h1>Accounting Prime &amp; Gateway</h1>
          <span className="badge badge-proposal">
            {company.agencyName} · FY {company.financialYearFrom?.slice(0, 4) || "2026"}
          </span>
          <span
            style={{
              fontSize: "0.75rem",
              background: reports?.is_balanced ? "var(--success-bg)" : "var(--error-bg)",
              color: reports?.is_balanced ? "var(--success)" : "var(--error)",
              padding: "4px 10px",
              borderRadius: "var(--radius-md)",
              fontWeight: 600,
            }}
          >
            {reports?.is_balanced ? "Double-Entry Balanced" : "Unbalanced Books"}
          </span>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-secondary" style={{ fontSize: "0.8rem", padding: "8px 14px" }} onClick={() => openVoucherModal("Payment")}>
            F5: Payment
          </button>
          <button className="btn btn-secondary" style={{ fontSize: "0.8rem", padding: "8px 14px" }} onClick={() => openVoucherModal("Receipt")}>
            F6: Receipt
          </button>
          <button className="btn btn-primary" style={{ fontSize: "0.82rem", padding: "8px 16px" }} onClick={() => openVoucherModal("Journal")}>
            F7: Record Voucher
          </button>
        </div>
      </div>

      <div className="main-body">
        {statusNote && (
          <div style={{ padding: "10px 16px", borderRadius: 10, background: "var(--success-bg)", color: "var(--success)", fontWeight: 600, fontSize: "0.84rem", marginBottom: 16 }}>
            {statusNote}
          </div>
        )}

        {/* Top Stats */}
        <div className="stats-grid animate-fade-in" style={{ marginBottom: 22 }}>
          <div className="stat-card">
            <div className="stat-card-label">Net Operating Profit</div>
            <div className="stat-card-value" style={{ color: (reports?.net_profit || 0) >= 0 ? "var(--success)" : "var(--error)" }}>
              {formatMoney(reports?.net_profit || 0)}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Recognized Revenue</div>
            <div className="stat-card-value">{formatMoney(reports?.total_revenue || 0)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Total Operating Expenses</div>
            <div className="stat-card-value">{formatMoney(reports?.total_expenses || 0)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Cash & Receivables</div>
            <div className="stat-card-value" style={{ fontSize: "1.35rem" }}>
              {formatMoney(balanceSheetData.cashInBank + balanceSheetData.receivables)}
            </div>
          </div>
        </div>

        {/* Gateway of Accounting Prime Grid: Left Menu + Right Workspace */}
        <div style={{ display: "grid", gridTemplateColumns: "260px 1fr", gap: 22, alignItems: "start" }}>
          {/* LEFT: Gateway of Accounting Prime Menu */}
          <div className="accounting-gateway-card no-print">
            <div style={{ fontWeight: 700, fontSize: "0.9rem", paddingBottom: 10, borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>Gateway of Accounting Prime</span>
              <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>{company.formalCurrencyName}</span>
            </div>

            <div className="accounting-gateway-section">Masters</div>
            <button className={`accounting-gateway-btn ${activeSection === "masters_create" ? "active" : ""}`} onClick={() => setActiveSection("masters_create")}>
              <span>Create / Alter Ledger</span>
              <span style={{ opacity: 0.6, fontSize: "0.72rem" }}>C / A</span>
            </button>
            <button className={`accounting-gateway-btn ${activeSection === "chart_of_accounts" ? "active" : ""}`} onClick={() => setActiveSection("chart_of_accounts")}>
              <span>Chart of Accounts</span>
              <span style={{ opacity: 0.6, fontSize: "0.72rem" }}>H</span>
            </button>

            <div className="accounting-gateway-section">Transactions</div>
            <button className="accounting-gateway-btn" onClick={() => openVoucherModal("Journal")}>
              <span>Vouchers (F4–F9)</span>
              <span style={{ opacity: 0.6, fontSize: "0.72rem" }}>V</span>
            </button>
            <button className={`accounting-gateway-btn ${activeSection === "daybook" ? "active" : ""}`} onClick={() => setActiveSection("daybook")}>
              <span>Day Book</span>
              <span style={{ opacity: 0.6, fontSize: "0.72rem" }}>K</span>
            </button>
            <button className={`accounting-gateway-btn ${activeSection === "ledger" ? "active" : ""}`} onClick={() => setActiveSection("ledger")}>
              <span>General Ledger ({entries.length})</span>
              <span style={{ opacity: 0.6, fontSize: "0.72rem" }}>L</span>
            </button>

            <div className="accounting-gateway-section">Utilities</div>
            <button className={`accounting-gateway-btn ${activeSection === "banking" ? "active" : ""}`} onClick={() => setActiveSection("banking")}>
              <span>Banking & Reconciliation</span>
              <span style={{ opacity: 0.6, fontSize: "0.72rem" }}>N</span>
            </button>

            <div className="accounting-gateway-section">Reports</div>
            <button className={`accounting-gateway-btn ${activeSection === "balance_sheet" ? "active" : ""}`} onClick={() => setActiveSection("balance_sheet")}>
              <span>Balance Sheet</span>
              <span style={{ opacity: 0.6, fontSize: "0.72rem" }}>B</span>
            </button>
            <button className={`accounting-gateway-btn ${activeSection === "pnl" ? "active" : ""}`} onClick={() => setActiveSection("pnl")}>
              <span>Profit & Loss A/c</span>
              <span style={{ opacity: 0.6, fontSize: "0.72rem" }}>P</span>
            </button>
            <button className={`accounting-gateway-btn ${activeSection === "trial_balance" ? "active" : ""}`} onClick={() => setActiveSection("trial_balance")}>
              <span>Trial Balance</span>
              <span style={{ opacity: 0.6, fontSize: "0.72rem" }}>T</span>
            </button>
            <button className={`accounting-gateway-btn ${activeSection === "service_summary" ? "active" : ""}`} onClick={() => setActiveSection("service_summary")}>
              <span>Stock / Service Summary</span>
              <span style={{ opacity: 0.6, fontSize: "0.72rem" }}>S</span>
            </button>
            <button className={`accounting-gateway-btn ${activeSection === "ratio_analysis" ? "active" : ""}`} onClick={() => setActiveSection("ratio_analysis")}>
              <span>Ratio Analysis</span>
              <span style={{ opacity: 0.6, fontSize: "0.72rem" }}>R</span>
            </button>
            <button className={`accounting-gateway-btn ${activeSection === "gst" ? "active" : ""}`} onClick={() => setActiveSection("gst")}>
              <span>GST & Export (GSTR-1)</span>
              <span style={{ opacity: 0.6, fontSize: "0.72rem" }}>G</span>
            </button>
          </div>

          {/* RIGHT: Active Gateway Workspace */}
          <div>
            {loading && <div className="card">Loading Accounting Prime ledger & vouchers...</div>}

            {/* DAY BOOK / GENERAL LEDGER */}
            {(activeSection === "daybook" || activeSection === "ledger") && !loading && (
              <div className="animate-fade-in">
                <div style={{ display: "flex", gap: 12, marginBottom: 16, flexWrap: "wrap", alignItems: "center" }}>
                  <input
                    className="form-input"
                    style={{ flex: 1, minWidth: 220, background: "var(--bg-card)" }}
                    placeholder="Search Day Book or Ledger by narration, voucher type, or account..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <select
                    className="form-select"
                    style={{ width: 250, background: "var(--bg-card)" }}
                    value={accountFilter}
                    onChange={(e) => setAccountFilter(e.target.value)}
                  >
                    <option value="all">-- All Ledger Accounts --</option>
                    {customLedgers.map((acc) => (
                      <option key={acc.name} value={acc.name}>
                        {acc.name} ({acc.group})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">
                      {activeSection === "daybook" ? "Day Book (Voucher Register)" : "General Ledger Entries"}
                    </h3>
                    <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                      {filteredEntries.length} postings
                    </span>
                  </div>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Particulars (Ledger)</th>
                        <th>Voucher / Narration</th>
                        <th style={{ textAlign: "right" }}>Debit (Dr)</th>
                        <th style={{ textAlign: "right" }}>Credit (Cr)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEntries.map((e) => (
                        <tr key={e.id}>
                          <td style={{ whiteSpace: "nowrap", fontSize: "0.8rem" }}>{e.entry_date}</td>
                          <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                            <span className="badge badge-proposal" style={{ marginRight: 8, padding: "2px 7px", fontSize: "0.68rem" }}>
                              {e.debit > 0 ? "Dr" : "Cr"}
                            </span>
                            {e.account_name}
                          </td>
                          <td style={{ fontSize: "0.84rem" }}>{e.narration || "Journal Voucher"}</td>
                          <td style={{ textAlign: "right", fontWeight: 600 }}>
                            {e.debit > 0 ? formatMoney(e.debit) : "—"}
                          </td>
                          <td style={{ textAlign: "right", fontWeight: 600, color: "var(--accent-cyan-glow)" }}>
                            {e.credit > 0 ? formatMoney(e.credit) : "—"}
                          </td>
                        </tr>
                      ))}
                      {filteredEntries.length === 0 && (
                        <tr>
                          <td colSpan={5} style={{ textAlign: "center", padding: 32, color: "var(--text-muted)" }}>
                            No vouchers match your filter. Record a Payment, Receipt, or Journal voucher to begin.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* MASTERS: CREATE / ALTER LEDGER */}
            {activeSection === "masters_create" && (
              <div className="animate-fade-in" style={{ display: "grid", gridTemplateColumns: "1fr 1.1fr", gap: 20 }}>
                <div className="card">
                  <h3 className="card-title" style={{ marginBottom: 14 }}>
                    {alteringLedgerName ? `Alter Ledger: ${alteringLedgerName}` : "Ledger Creation (Single)"}
                  </h3>
                  <form onSubmit={handleSaveLedgerMaster}>
                    <div className="form-group">
                      <label className="form-label">Ledger Name *</label>
                      <input
                        className="form-input"
                        required
                        placeholder="e.g. AWS Cloud Hosting / Razorpay Clearing"
                        value={newLedger.name}
                        onChange={(e) => setNewLedger({ ...newLedger, name: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Under Accounting Group *</label>
                      <select
                        className="form-select"
                        value={newLedger.group}
                        onChange={(e) => setNewLedger({ ...newLedger, group: e.target.value })}
                      >
                        {TALLY_GROUPS.map((g) => (
                          <option key={g.group} value={g.group}>
                            {g.group} ({g.type})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Opening Balance ({company.baseCurrencySymbol})</label>
                      <input
                        className="form-input"
                        type="number"
                        step="0.01"
                        value={newLedger.openingBalance}
                        onChange={(e) => setNewLedger({ ...newLedger, openingBalance: parseFloat(e.target.value) || 0 })}
                      />
                    </div>
                    <div style={{ display: "flex", gap: 10 }}>
                      <button type="submit" className="btn btn-primary">
                        {alteringLedgerName ? "Save Altered Ledger" : "Create Ledger"}
                      </button>
                      {alteringLedgerName && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => {
                            setAlteringLedgerName(null);
                            setNewLedger({ name: "", group: "Indirect Expenses", openingBalance: 0 });
                          }}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                </div>

                <div className="card">
                  <h3 className="card-title" style={{ marginBottom: 12 }}>
                    Existing Ledgers ({customLedgers.length}) — Click to Alter
                  </h3>
                  <div style={{ maxHeight: 420, overflowY: "auto" }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Ledger Name</th>
                          <th>Group</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {customLedgers.map((l) => (
                          <tr key={l.name}>
                            <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>{l.name}</td>
                            <td>{l.group}</td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-secondary"
                                style={{ padding: "4px 10px", fontSize: "0.72rem" }}
                                onClick={() => {
                                  setAlteringLedgerName(l.name);
                                  setNewLedger({ name: l.name, group: l.group, openingBalance: l.openingBalance });
                                }}
                              >
                                Alter
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* CHART OF ACCOUNTS */}
            {activeSection === "chart_of_accounts" && (
              <div className="card animate-fade-in">
                <div className="card-header">
                  <h3 className="card-title">Chart of Accounts (Accounting Groups &amp; Ledgers)</h3>
                  <button className="btn btn-primary" style={{ padding: "6px 14px", fontSize: "0.78rem" }} onClick={() => setActiveSection("masters_create")}>
                    + Create Ledger
                  </button>
                </div>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Primary Type</th>
                      <th>Accounting Group</th>
                      <th>Ledger Accounts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {TALLY_GROUPS.map((grp) => {
                      const matches = customLedgers.filter((l) => l.group === grp.group);
                      return (
                        <tr key={grp.group}>
                          <td><span className="badge badge-contacted">{grp.type}</span></td>
                          <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>{grp.group}</td>
                          <td>{matches.length > 0 ? matches.map((m) => m.name).join(", ") : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* UTILITIES: BANKING RECONCILIATION */}
            {activeSection === "banking" && (
              <div className="card animate-fade-in">
                <div className="card-header">
                  <div>
                    <h3 className="card-title">Banking & Cheque / UPI Reconciliation</h3>
                    <p style={{ fontSize: "0.8rem" }}>Mark Bank & Cash postings as reconciled against your bank statement.</p>
                  </div>
                  <button className="btn btn-primary" style={{ fontSize: "0.78rem", padding: "7px 14px" }} onClick={() => openVoucherModal("Contra")}>
                    + F4 Contra Entry
                  </button>
                </div>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Bank / Cash Account</th>
                      <th>Narration</th>
                      <th style={{ textAlign: "right" }}>Deposit (Dr)</th>
                      <th style={{ textAlign: "right" }}>Withdrawal (Cr)</th>
                      <th>Bank Date Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries
                      .filter((e) => e.account_name.toLowerCase().includes("bank") || e.account_name.toLowerCase().includes("cash"))
                      .map((e) => {
                        const isRec = !!reconciledIds[e.id];
                        return (
                          <tr key={e.id}>
                            <td>{e.entry_date}</td>
                            <td style={{ fontWeight: 600 }}>{e.account_name}</td>
                            <td>{e.narration}</td>
                            <td style={{ textAlign: "right" }}>{e.debit > 0 ? formatMoney(e.debit) : "—"}</td>
                            <td style={{ textAlign: "right" }}>{e.credit > 0 ? formatMoney(e.credit) : "—"}</td>
                            <td>
                              <button
                                type="button"
                                className={`btn ${isRec ? "btn-success" : "btn-secondary"}`}
                                style={{ padding: "4px 10px", fontSize: "0.72rem" }}
                                onClick={() => toggleReconcile(e.id)}
                              >
                                {isRec ? "✓ Reconciled" : "Mark Reconciled"}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            )}

            {/* BALANCE SHEET */}
            {activeSection === "balance_sheet" && reports && (
              <div className="animate-fade-in" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title" style={{ color: "var(--accent-orbit-blue)" }}>Liabilities & Capital</h3>
                    <span style={{ fontWeight: 700 }}>{formatMoney(balanceSheetData.totalLiabilities + balanceSheetData.totalEquity + Math.max(0, balanceSheetData.netProfit))}</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {balanceSheetData.equity.map((eq) => (
                      <div key={eq.account_name} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                        <span>{eq.account_name}</span>
                        <strong>{formatMoney(Math.abs(eq.net_balance))}</strong>
                      </div>
                    ))}
                    {balanceSheetData.liabilities.map((liab) => (
                      <div key={liab.account_name} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                        <span>{liab.account_name}</span>
                        <strong>{formatMoney(Math.abs(liab.net_balance))}</strong>
                      </div>
                    ))}
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", color: "var(--success)", fontWeight: 600 }}>
                      <span>Profit & Loss A/c (Current Period)</span>
                      <span>{formatMoney(balanceSheetData.netProfit)}</span>
                    </div>
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title" style={{ color: "var(--success)" }}>Assets</h3>
                    <span style={{ fontWeight: 700 }}>{formatMoney(balanceSheetData.totalAssets)}</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {balanceSheetData.assets.map((ast) => (
                      <div key={ast.account_name} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                        <span>{ast.account_name}</span>
                        <strong>{formatMoney(ast.net_balance)}</strong>
                      </div>
                    ))}
                    {balanceSheetData.assets.length === 0 && (
                      <div style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>No Asset entries posted yet.</div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* RATIO ANALYSIS */}
            {activeSection === "ratio_analysis" && reports && (
              <div className="card animate-fade-in">
                <h3 className="card-title" style={{ marginBottom: 16 }}>Principal Ratios & Liquidity Snapshot</h3>
                <div className="stats-grid" style={{ marginBottom: 0 }}>
                  <div className="stat-card">
                    <div className="stat-card-label">Current Ratio (Assets / Liabilities)</div>
                    <div className="stat-card-value">{balanceSheetData.currentRatio}</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-card-label">Net Profit Margin</div>
                    <div className="stat-card-value" style={{ color: "var(--success)" }}>{balanceSheetData.netMarginPct}%</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-card-label">Receivables Turnover</div>
                    <div className="stat-card-value">{formatMoney(balanceSheetData.receivables)}</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-card-label">Working Cash Position</div>
                    <div className="stat-card-value">{formatMoney(balanceSheetData.cashInBank)}</div>
                  </div>
                </div>
              </div>
            )}

            {/* STOCK / SERVICE ITEM SUMMARY */}
            {activeSection === "service_summary" && (
              <div className="card animate-fade-in">
                <h3 className="card-title" style={{ marginBottom: 14 }}>Service & Item-Wise Profitability Summary</h3>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Service / Deliverable Item</th>
                      <th style={{ textAlign: "right" }}>Invoices Count</th>
                      <th style={{ textAlign: "right" }}>Total Billed</th>
                      <th style={{ textAlign: "right" }}>Collected</th>
                    </tr>
                  </thead>
                  <tbody>
                    {serviceSummaryRows.map((row) => (
                      <tr key={row.item}>
                        <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>{row.item}</td>
                        <td style={{ textAlign: "right" }}>{row.count}</td>
                        <td style={{ textAlign: "right" }}>{formatMoney(row.totalValue)}</td>
                        <td style={{ textAlign: "right", color: "var(--success)", fontWeight: 600 }}>{formatMoney(row.paidValue)}</td>
                      </tr>
                    ))}
                    {serviceSummaryRows.length === 0 && (
                      <tr>
                        <td colSpan={4} style={{ textAlign: "center", padding: 30, color: "var(--text-muted)" }}>
                          Create invoices to populate service profitability analytics.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* TRIAL BALANCE */}
            {activeSection === "trial_balance" && reports && (
              <div className="card animate-fade-in">
                <div className="card-header">
                  <h3 className="card-title">Trial Balance Statement</h3>
                  <span className={`badge ${reports.is_balanced ? "badge-won" : "badge-overdue"}`}>
                    {reports.is_balanced ? "Debits = Credits" : "Imbalance"}
                  </span>
                </div>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Account Title</th>
                      <th>Classification</th>
                      <th style={{ textAlign: "right" }}>Total Debits</th>
                      <th style={{ textAlign: "right" }}>Total Credits</th>
                      <th style={{ textAlign: "right" }}>Closing Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reports.trial_balance.map((acc) => (
                      <tr key={acc.account_name}>
                        <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>{acc.account_name}</td>
                        <td><span className="badge badge-contacted">{acc.account_type}</span></td>
                        <td style={{ textAlign: "right" }}>{acc.total_debit > 0 ? formatMoney(acc.total_debit) : "—"}</td>
                        <td style={{ textAlign: "right" }}>{acc.total_credit > 0 ? formatMoney(acc.total_credit) : "—"}</td>
                        <td style={{ textAlign: "right", fontWeight: 700 }}>{formatMoney(acc.net_balance)}</td>
                      </tr>
                    ))}
                    <tr style={{ borderTop: "2px solid var(--accent-electric-violet)" }}>
                      <td colSpan={2} style={{ fontWeight: 700 }}>GRAND TOTALS</td>
                      <td style={{ textAlign: "right", fontWeight: 700 }}>{formatMoney(reports.total_debits)}</td>
                      <td style={{ textAlign: "right", fontWeight: 700 }}>{formatMoney(reports.total_credits)}</td>
                      <td style={{ textAlign: "right", fontWeight: 700, color: reports.is_balanced ? "var(--success)" : "var(--error)" }}>
                        {reports.is_balanced ? "Balanced" : "Diff"}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {/* PROFIT & LOSS */}
            {activeSection === "pnl" && reports && (
              <div className="animate-fade-in" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title" style={{ color: "var(--success)" }}>Income / Revenue</h3>
                    <strong>{formatMoney(reports.total_revenue)}</strong>
                  </div>
                  {reports.trial_balance
                    .filter((a) => a.account_type === "Revenue")
                    .map((rev) => (
                      <div key={rev.account_name} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                        <span>{rev.account_name}</span>
                        <strong>{formatMoney(rev.net_balance)}</strong>
                      </div>
                    ))}
                </div>

                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title" style={{ color: "var(--error)" }}>Expenses</h3>
                    <strong>{formatMoney(reports.total_expenses)}</strong>
                  </div>
                  {reports.trial_balance
                    .filter((a) => a.account_type === "Expense")
                    .map((exp) => (
                      <div key={exp.account_name} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                        <span>{exp.account_name}</span>
                        <strong>{formatMoney(exp.net_balance)}</strong>
                      </div>
                    ))}
                  <div style={{ marginTop: 18, padding: 14, borderRadius: 10, background: reports.net_profit >= 0 ? "var(--success-bg)" : "var(--error-bg)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontWeight: 700 }}>Net Profit</span>
                    <strong style={{ fontSize: "1.15rem", color: reports.net_profit >= 0 ? "var(--success)" : "var(--error)" }}>
                      {formatMoney(reports.net_profit)}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            {/* GST & EXPORT */}
            {activeSection === "gst" && reports && (
              <div className="animate-fade-in" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                <div className="card">
                  <h3 className="card-title" style={{ color: "var(--accent-orbit-blue)", marginBottom: 12 }}>
                    Domestic GST Summary (GSTR-1 Table 4 · SAC {company.sacCode || "998314"})
                  </h3>
                  <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                    <span>Domestic Taxable Value</span>
                    <strong>{formatMoney(reports.total_domestic_taxable)}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                    <span>GST Collected</span>
                    <strong style={{ color: "var(--warning)" }}>{formatMoney(reports.total_gst_collected)}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
                    <span>Total Domestic Realization</span>
                    <strong>{formatMoney(reports.total_domestic_taxable + reports.total_gst_collected)}</strong>
                  </div>
                </div>

                <div className="card">
                  <h3 className="card-title" style={{ color: "var(--accent-cyan-glow)", marginBottom: 12 }}>
                    Export Under LUT (Table 6A · ARN: {company.lutArn || "Pending"})
                  </h3>
                  <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                    <span>Total Export Turnover (0% IGST)</span>
                    <strong>{formatMoney(reports.total_export_turnover)}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
                    <span>LUT Validity FY</span>
                    <strong>{company.lutValidFy || "2026-27"}</strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MULTI-TYPE VOUCHER MODAL */}
      {showVoucherModal && (
        <div className="modal-overlay" onClick={() => setShowVoucherModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <h3 className="modal-title">Record Accounting Prime Voucher</h3>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
              {(["Journal", "Payment", "Receipt", "Contra", "Sales", "Purchase"] as VoucherType[]).map((vt) => (
                <button
                  key={vt}
                  type="button"
                  className={`btn ${voucherType === vt ? "btn-primary" : "btn-secondary"}`}
                  style={{ padding: "5px 12px", fontSize: "0.76rem" }}
                  onClick={() => openVoucherModal(vt)}
                >
                  {vt}
                </button>
              ))}
            </div>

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
                    {customLedgers.map((a) => (
                      <option key={a.name} value={a.name}>
                        {a.name} ({a.group})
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
                    {customLedgers.map((a) => (
                      <option key={a.name} value={a.name}>
                        {a.name} ({a.group})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Amount ({company.baseCurrencySymbol || "₹"}) *</label>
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
                <label className="form-label">Narration / Voucher Details *</label>
                <textarea
                  className="form-textarea"
                  required
                  placeholder={`[${voucherType}] Describe transaction details...`}
                  value={voucherData.narration}
                  onChange={(e) => setVoucherData({ ...voucherData, narration: e.target.value })}
                />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowVoucherModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Post {voucherType} Voucher
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
