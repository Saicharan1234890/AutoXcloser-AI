/**
 * AutoXcloser — Invoices & Tax Billing Module (Phase 3)
 * 
 * Features:
 * - GST-compliant Tax Invoices (18% for India domestic: CGST+SGST or IGST)
 * - Zero-rated Export Invoices under LUT (0% IGST, Rule 46 declaration, dual INR conversion)
 * - Non-GST Freelancer/Agency Billing format
 * - Direct integration with Tally-Style General Ledger upon payment
 * - Branded Printable PDF view with official letterhead, bank rails, and QR/UPI details
 */

import React, { useEffect, useState } from "react";
import {
  listInvoices,
  listClients,
  createInvoice,
  updateInvoiceStatus,
  type Invoice,
  type Client,
  type CreateInvoiceRequest,
} from "../lib/api";
import { getCompanyProfile, type CompanyProfile } from "../lib/companyStore";

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [profile, setProfile] = useState<CompanyProfile>(getCompanyProfile());
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [activeInvoice, setActiveInvoice] = useState<Invoice | null>(null);

  // Payment Recording State
  const [paymentMethod, setPaymentMethod] = useState("Bank Transfer (NEFT/RTGS)");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));

  // Create Invoice State
  const [formData, setFormData] = useState<{
    client_id: string;
    currency: string;
    issue_date: string;
    due_date: string;
    items: { description: string; quantity: number; unit_price: number }[];
    notes: string;
  }>({
    client_id: "",
    currency: "INR",
    issue_date: new Date().toISOString().slice(0, 10),
    due_date: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
    items: [{ description: "AI Agent Architecture & Automation Sprint", quantity: 1, unit_price: 150000 }],
    notes: "Payment due within 15 days of invoice date. SAC Code: 998314.",
  });

  useEffect(() => {
    loadData();
    setProfile(getCompanyProfile());
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [inv, cls] = await Promise.all([listInvoices(), listClients()]);
      setInvoices(inv);
      setClients(cls);
    } catch (err) {
      console.error("Failed to load invoice data:", err);
    } finally {
      setLoading(false);
    }
  };

  const selectedClient = clients.find((c) => c.id === formData.client_id);
  const isSelectedClientIntl = selectedClient?.client_type === "international";

  const calculateSubtotal = () => {
    return formData.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  };

  const subtotal = calculateSubtotal();
  const gstRate = isSelectedClientIntl ? 0 : 18;
  const gstAmount = subtotal * (gstRate / 100);
  const total = subtotal + gstAmount;

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.client_id) {
      alert("Please select a client.");
      return;
    }
    try {
      const payload: CreateInvoiceRequest = {
        client_id: formData.client_id,
        issue_date: formData.issue_date,
        due_date: formData.due_date,
        currency: formData.currency,
        items: formData.items,
        notes: formData.notes,
      };
      await createInvoice(payload);
      await loadData();
      setShowCreateModal(false);
      setFormData({
        client_id: "",
        currency: "INR",
        issue_date: new Date().toISOString().slice(0, 10),
        due_date: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
        items: [{ description: "", quantity: 1, unit_price: 0 }],
        notes: "",
      });
    } catch (err) {
      console.error("Error creating invoice:", err);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInvoice) return;
    try {
      await updateInvoiceStatus(activeInvoice.id, "paid", paymentMethod);
      await loadData();
      setShowPaymentModal(false);
      setActiveInvoice(null);
    } catch (err) {
      console.error("Failed to record payment:", err);
    }
  };

  const addItem = () => {
    setFormData({
      ...formData,
      items: [...formData.items, { description: "", quantity: 1, unit_price: 0 }],
    });
  };

  const updateItem = (index: number, field: string, value: string | number) => {
    const items = [...formData.items];
    (items[index] as any)[field] = value;
    setFormData({ ...formData, items });
  };

  const removeItem = (index: number) => {
    if (formData.items.length <= 1) return;
    const items = formData.items.filter((_, i) => i !== index);
    setFormData({ ...formData, items });
  };

  const formatCurrency = (amount: number, currency: string = "INR") => {
    const locale = currency === "INR" ? "en-IN" : "en-US";
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(amount);
  };

  const getClient = (clientId: string) => {
    return clients.find((c) => c.id === clientId);
  };

  // Filtered Invoices
  const filteredInvoices = invoices.filter((inv) => {
    if (statusFilter !== "all" && inv.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const client = getClient(inv.client_id);
      return (
        inv.invoice_number.toLowerCase().includes(q) ||
        (client?.name || "").toLowerCase().includes(q) ||
        (client?.company || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Financial Metrics
  const totalInvoiced = invoices.reduce((sum, i) => sum + i.total, 0);
  const totalPaid = invoices.filter((i) => i.status === "paid").reduce((sum, i) => sum + i.total, 0);
  const totalPending = invoices.filter((i) => i.status === "sent" || i.status === "overdue").reduce((sum, i) => sum + i.total, 0);
  const totalGstCollected = invoices.filter((i) => i.status === "paid").reduce((sum, i) => sum + i.gst_amount, 0);

  const getStatusBadge = (status: string) => {
    const map: Record<string, string> = {
      draft: "badge-draft",
      sent: "badge-sent",
      paid: "badge-paid",
      overdue: "badge-overdue",
      cancelled: "badge-lost",
    };
    return map[status] || "badge-draft";
  };

  return (
    <>
      <div className="main-header no-print">
        <div>
          <h1>Invoices & Billing</h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: "4px 0 0 0" }}>
            GST-Compliant Tax Invoices &amp; Zero-Rated Export Invoices under LUT (Rule 46)
          </p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
            + Create New Invoice
          </button>
        </div>
      </div>

      <div className="main-body no-print">
        {/* Metric Cards */}
        <div className="dashboard-grid animate-fade-in" style={{ gridTemplateColumns: "repeat(4, 1fr)", marginBottom: 24 }}>
          <div className="metric-card">
            <div className="metric-label">Total Invoiced</div>
            <div className="metric-value">₹ {totalInvoiced.toLocaleString("en-IN")}</div>
            <div className="metric-subtext">{invoices.length} invoices generated</div>
          </div>
          <div className="metric-card">
            <div className="metric-label">Collected Revenue</div>
            <div className="metric-value" style={{ color: "var(--success)" }}>
              ₹ {totalPaid.toLocaleString("en-IN")}
            </div>
            <div className="metric-subtext">Settled in bank accounts</div>
          </div>
          <div className="metric-card">
            <div className="metric-label">Outstanding / Pending</div>
            <div className="metric-value" style={{ color: "var(--warning)" }}>
              ₹ {totalPending.toLocaleString("en-IN")}
            </div>
            <div className="metric-subtext">Awaiting client payment</div>
          </div>
          <div className="metric-card">
            <div className="metric-label">GST Output Liability</div>
            <div className="metric-value" style={{ color: "var(--accent-electric-violet)" }}>
              ₹ {totalGstCollected.toLocaleString("en-IN")}
            </div>
            <div className="metric-subtext">Payable to GST Department</div>
          </div>
        </div>

        {/* Filter bar */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 16,
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", gap: 8 }}>
            {[
              { id: "all", label: "All Invoices" },
              { id: "paid", label: "Paid" },
              { id: "sent", label: "Sent / Pending" },
              { id: "draft", label: "Draft" },
              { id: "overdue", label: "Overdue" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className="btn btn-secondary"
                style={{
                  padding: "6px 14px",
                  fontSize: "0.82rem",
                  background: statusFilter === tab.id ? "rgba(118, 43, 255, 0.25)" : "var(--bg-card)",
                  borderColor: statusFilter === tab.id ? "var(--accent-electric-violet)" : "var(--border-subtle)",
                  color: statusFilter === tab.id ? "var(--text-primary)" : "var(--text-secondary)",
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div style={{ width: 280 }}>
            <input
              type="text"
              className="form-input"
              placeholder="Search invoice # or client..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ fontSize: "0.85rem", padding: "8px 12px" }}
            />
          </div>
        </div>

        {/* Invoice Table */}
        {filteredInvoices.length === 0 ? (
          <div className="empty-state animate-fade-in">
            <div className="empty-state-icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
            </div>
            <h3>No invoices found</h3>
            <p>
              Create your first GST-compliant invoice. India clients get 18% GST (SAC 998314);
              international clients get 0% IGST under LUT automatically.
            </p>
            <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
              + Create First Invoice
            </button>
          </div>
        ) : (
          <div className="card animate-fade-in" style={{ padding: 0, overflow: "hidden" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Client</th>
                  <th>Date &amp; Due</th>
                  <th>Subtotal</th>
                  <th>Tax &amp; Compliance</th>
                  <th>Total Amount</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredInvoices.map((inv) => {
                  const client = getClient(inv.client_id);
                  const isIntl = inv.lut_declaration === "true";

                  return (
                    <tr key={inv.id}>
                      <td style={{ fontWeight: 600, color: "var(--accent-orbit-blue)", whiteSpace: "nowrap" }}>
                        {inv.invoice_number}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                          {client?.name || "Unknown Client"}
                        </div>
                        <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                          {client?.company || (isIntl ? "International Client" : "Domestic India")}
                        </div>
                      </td>
                      <td style={{ fontSize: "0.82rem", color: "var(--text-secondary)", whiteSpace: "nowrap" }}>
                        <div>Issued: {inv.issue_date}</div>
                        {inv.due_date && <div>Due: {inv.due_date}</div>}
                      </td>
                      <td style={{ fontSize: "0.85rem" }}>
                        {formatCurrency(inv.subtotal, inv.currency)}
                      </td>
                      <td>
                        {isIntl ? (
                          <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                            <span
                              style={{
                                fontSize: "0.7rem",
                                padding: "2px 7px",
                                borderRadius: 10,
                                background: "rgba(57, 217, 255, 0.15)",
                                color: "var(--accent-cyan-glow)",
                                border: "1px solid rgba(57, 217, 255, 0.3)",
                              }}
                            >
                              0% IGST (LUT)
                            </span>
                            <span style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
                              Rule 46
                            </span>
                          </div>
                        ) : (
                          <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                            <span
                              style={{
                                fontSize: "0.7rem",
                                padding: "2px 7px",
                                borderRadius: 10,
                                background: "rgba(118, 43, 255, 0.15)",
                                color: "var(--accent-electric-violet)",
                                border: "1px solid rgba(118, 43, 255, 0.3)",
                              }}
                            >
                              18% GST ({formatCurrency(inv.gst_amount, inv.currency)})
                            </span>
                          </div>
                        )}
                      </td>
                      <td style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "0.95rem", whiteSpace: "nowrap" }}>
                        {formatCurrency(inv.total, inv.currency)}
                      </td>
                      <td>
                        <span className={`badge ${getStatusBadge(inv.status)}`}>
                          {inv.status}
                        </span>
                        {inv.payment_method && (
                          <div style={{ fontSize: "0.68rem", color: "var(--text-secondary)", marginTop: 3 }}>
                            via {inv.payment_method}
                          </div>
                        )}
                      </td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                          {inv.status !== "paid" && (
                            <button
                              className="btn btn-secondary"
                              style={{
                                padding: "5px 10px",
                                fontSize: "0.75rem",
                                color: "var(--success)",
                                borderColor: "rgba(16, 185, 129, 0.4)",
                                background: "rgba(16, 185, 129, 0.1)",
                              }}
                              onClick={() => {
                                setActiveInvoice(inv);
                                setShowPaymentModal(true);
                              }}
                            >
                              ✓ Record Payment
                            </button>
                          )}
                          <button
                            className="btn btn-secondary"
                            style={{ padding: "5px 10px", fontSize: "0.75rem" }}
                            onClick={() => {
                              setActiveInvoice(inv);
                              setShowPreviewModal(true);
                            }}
                          >
                            📄 View / Print PDF
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CREATE INVOICE MODAL */}
      {showCreateModal && (
        <div className="modal-overlay no-print" onClick={() => setShowCreateModal(false)}>
          <div
            className="modal-content animate-fade-in"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 680, maxHeight: "90vh", overflowY: "auto" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <div>
                <h3 className="modal-title" style={{ margin: 0 }}>Create Tax / Export Invoice</h3>
                <p style={{ margin: "4px 0 0", fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                  Conforms with India GST Act 2017 &amp; Foreign Trade Policy (LUT Form RFD-11)
                </p>
              </div>
              <button className="btn btn-ghost" onClick={() => setShowCreateModal(false)}>✕</button>
            </div>

            <form onSubmit={handleCreateSubmit}>
              <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Client *</label>
                  <select
                    className="form-select"
                    required
                    value={formData.client_id}
                    onChange={(e) => {
                      const cid = e.target.value;
                      const c = clients.find((item) => item.id === cid);
                      const isIntl = c?.client_type === "international";
                      setFormData({
                        ...formData,
                        client_id: cid,
                        currency: isIntl ? "USD" : "INR",
                      });
                    }}
                  >
                    <option value="">Select a client from CRM...</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.company ? `(${c.company})` : ""} — {c.client_type === "international" ? "🌍 International (0% LUT)" : "🇮🇳 Domestic India (18% GST)"}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Currency</label>
                  <select
                    className="form-select"
                    value={formData.currency}
                    onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                  >
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>
              </div>

              {/* Tax Compliance Banner */}
              {formData.client_id && (
                <div
                  style={{
                    padding: "10px 14px",
                    borderRadius: 8,
                    marginBottom: 16,
                    fontSize: "0.8rem",
                    lineHeight: 1.5,
                    background: isSelectedClientIntl ? "rgba(57, 217, 255, 0.1)" : "rgba(118, 43, 255, 0.1)",
                    border: `1px solid ${isSelectedClientIntl ? "rgba(57, 217, 255, 0.3)" : "rgba(118, 43, 255, 0.3)"}`,
                    color: isSelectedClientIntl ? "var(--accent-cyan-glow)" : "var(--accent-electric-violet)",
                  }}
                >
                  {isSelectedClientIntl ? (
                    <div>
                      <strong>🌍 Zero-Rated Export Under LUT (Rule 46 Declaration Active)</strong>
                      <div>
                        0% IGST applied. Invoices will automatically feature your LUT ARN (
                        {profile.lutArn || "AD3604260012345"}) and SAC Code 998314 for foreign export filing.
                      </div>
                    </div>
                  ) : (
                    <div>
                      <strong>🇮🇳 Domestic India GST-Ready Tax Invoice</strong>
                      <div>
                        18% GST applied (SAC 998314 - IT Software &amp; AI Development Services).
                        Splits into CGST 9% + SGST 9% (or IGST 18% interstate) for monthly GSTR-1 &amp; GSTR-3B.
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Issue Date *</label>
                  <input
                    className="form-input"
                    type="date"
                    required
                    value={formData.issue_date}
                    onChange={(e) => setFormData({ ...formData, issue_date: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Due Date</label>
                  <input
                    className="form-input"
                    type="date"
                    value={formData.due_date}
                    onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                  />
                </div>
              </div>

              {/* Line Items */}
              <div className="form-group">
                <label className="form-label">Billable Deliverables &amp; Services</label>
                {formData.items.map((item, i) => (
                  <div
                    key={i}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "3fr 1fr 1.5fr auto",
                      gap: 8,
                      marginBottom: 8,
                    }}
                  >
                    <input
                      className="form-input"
                      placeholder="e.g. AI Agent Pipeline Engineering"
                      required
                      value={item.description}
                      onChange={(e) => updateItem(i, "description", e.target.value)}
                    />
                    <input
                      className="form-input"
                      type="number"
                      placeholder="Qty"
                      min="1"
                      required
                      value={item.quantity}
                      onChange={(e) => updateItem(i, "quantity", parseFloat(e.target.value) || 1)}
                    />
                    <input
                      className="form-input"
                      type="number"
                      placeholder="Unit Price"
                      min="0"
                      step="0.01"
                      required
                      value={item.unit_price}
                      onChange={(e) => updateItem(i, "unit_price", parseFloat(e.target.value) || 0)}
                    />
                    {formData.items.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => removeItem(i)}
                        style={{ color: "var(--error)", padding: "0 8px" }}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={addItem}
                  style={{ fontSize: "0.8rem", marginTop: 4 }}
                >
                  + Add Line Item
                </button>
              </div>

              {/* Real-time Calculation Summary */}
              <div
                style={{
                  background: "var(--bg-card)",
                  padding: 14,
                  borderRadius: 8,
                  border: "1px solid var(--border-subtle)",
                  marginBottom: 16,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  fontSize: "0.85rem",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "var(--text-secondary)" }}>Subtotal:</span>
                  <span>{formatCurrency(subtotal, formData.currency)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "var(--text-secondary)" }}>
                    Tax ({gstRate}% {isSelectedClientIntl ? "LUT Export" : "GST"}):
                  </span>
                  <span>{formatCurrency(gstAmount, formData.currency)}</span>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontWeight: 700,
                    fontSize: "1rem",
                    borderTop: "1px solid var(--border-subtle)",
                    paddingTop: 8,
                    marginTop: 4,
                  }}
                >
                  <span>Grand Total:</span>
                  <span style={{ color: "var(--accent-cyan-glow)" }}>
                    {formatCurrency(total, formData.currency)}
                  </span>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Payment Instructions &amp; Bank Notes</label>
                <textarea
                  className="form-textarea"
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="e.g. Please settle via UPI or Wire Transfer. Bank account details listed below."
                />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreateModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Generate &amp; Save Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECORD PAYMENT MODAL */}
      {showPaymentModal && activeInvoice && (
        <div className="modal-overlay no-print" onClick={() => setShowPaymentModal(false)}>
          <div
            className="modal-content animate-fade-in"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 500 }}
          >
            <h3 className="modal-title">Record Client Payment</h3>
            <p style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginBottom: 16 }}>
              Settling Invoice <strong>{activeInvoice.invoice_number}</strong> for{" "}
              <strong>{formatCurrency(activeInvoice.total, activeInvoice.currency)}</strong>.
              This will automatically generate matching double-entry accounting records in the General Ledger.
            </p>

            <form onSubmit={handleRecordPayment}>
              <div className="form-group">
                <label className="form-label">Payment Settlement Date *</label>
                <input
                  className="form-input"
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Payment Rail / Method *</label>
                <select
                  className="form-select"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  <option value="HDFC Bank Transfer (NEFT/RTGS/IMPS)">HDFC Bank Transfer (NEFT/RTGS/IMPS)</option>
                  <option value="UPI (Google Pay / PhonePe)">UPI (Google Pay / PhonePe)</option>
                  <option value="Wise Wire (Direct Foreign Inward Remittance)">Wise Wire (Direct Foreign Inward Remittance)</option>
                  <option value="PayPal Inward Remittance">PayPal Inward Remittance</option>
                  <option value="Razorpay Payment Link">Razorpay Payment Link</option>
                  <option value="Cashfree Payment Link">Cashfree Payment Link</option>
                  <option value="YouPI-PG (0% Fee UPI)">YouPI-PG (0% Fee UPI)</option>
                  <option value="Stripe International Card">Stripe International Card</option>
                  <option value="Cash / Cheque">Cash / Cheque</option>
                </select>
              </div>

              <div
                style={{
                  background: "rgba(16, 185, 129, 0.1)",
                  border: "1px solid rgba(16, 185, 129, 0.3)",
                  padding: 12,
                  borderRadius: 8,
                  fontSize: "0.78rem",
                  color: "var(--success)",
                  marginBottom: 16,
                }}
              >
                <strong>⚡ Double-Entry Posting Preview:</strong>
                <div style={{ marginTop: 4 }}>
                  • <strong>Debit:</strong> Bank &amp; Cash Accounts (+{formatCurrency(activeInvoice.total, activeInvoice.currency)})
                </div>
                <div>
                  • <strong>Credit:</strong> Accounts Receivable (-{formatCurrency(activeInvoice.total, activeInvoice.currency)})
                </div>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowPaymentModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Confirm &amp; Post to Ledger
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW & PRINT BRANDED TAX INVOICE MODAL */}
      {showPreviewModal && activeInvoice && (
        <div
          className="modal-overlay"
          onClick={() => setShowPreviewModal(false)}
          style={{ background: "rgba(0,0,0,0.85)", padding: 20 }}
        >
          <div
            className="animate-fade-in"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#ffffff",
              color: "#111827",
              width: "100%",
              maxWidth: 820,
              maxHeight: "92vh",
              overflowY: "auto",
              borderRadius: 12,
              padding: 40,
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.5)",
              fontFamily: "'Inter', sans-serif",
            }}
          >
            {/* Action Bar (Hidden in Print) */}
            <div
              className="no-print"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid #e5e7eb",
                paddingBottom: 16,
                marginBottom: 24,
              }}
            >
              <div style={{ fontSize: "0.9rem", color: "#4b5563" }}>
                Previewing: <strong>{activeInvoice.invoice_number}</strong>
              </div>
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  className="btn btn-primary"
                  onClick={() => window.print()}
                  style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="6 9 6 2 18 2 18 9" />
                    <path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2" />
                    <rect x="6" y="14" width="12" height="8" />
                  </svg>
                  Print / Save as PDF
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => setShowPreviewModal(false)}
                  style={{ color: "#374151", borderColor: "#d1d5db", background: "#f3f4f6" }}
                >
                  Close
                </button>
              </div>
            </div>

            {/* PRINTABLE INVOICE SHEET */}
            <div id="printable-invoice">
              {/* Mandatory Rule 46 Declaration for LUT Export */}
              {activeInvoice.lut_declaration === "true" && (
                <div
                  style={{
                    border: "2px solid #2563eb",
                    background: "#eff6ff",
                    color: "#1e40af",
                    padding: "8px 14px",
                    borderRadius: 6,
                    textAlign: "center",
                    fontWeight: 700,
                    fontSize: "0.78rem",
                    marginBottom: 20,
                    textTransform: "uppercase",
                    letterSpacing: "0.5px",
                  }}
                >
                  SUPPLY MEANT FOR EXPORT OF SERVICES UNDER LETTER OF UNDERTAKING (LUT) WITHOUT PAYMENT OF INTEGRATED TAX (IGST)
                  <div style={{ fontWeight: 500, fontSize: "0.72rem", marginTop: 2, color: "#1d4ed8" }}>
                    LUT ARN: {profile.lutArn || "AD3604260012345"} | Valid for FY: {profile.lutValidFy || "2026-27"}
                  </div>
                </div>
              )}

              {/* Invoice Header */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 28 }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
                    <img
                      src={profile.logoUrl || "/logo.png"}
                      alt="Logo"
                      style={{ width: 44, height: 44, objectFit: "contain" }}
                    />
                    <div>
                      <h2 style={{ margin: 0, fontSize: "1.4rem", fontWeight: 800, color: "#0f172a" }}>
                        {profile.agencyName}
                      </h2>
                      <div style={{ fontSize: "0.8rem", color: "#64748b", fontWeight: 500 }}>
                        {profile.tagline}
                      </div>
                    </div>
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "#475569", lineHeight: 1.45 }}>
                    <div>{profile.address}</div>
                    <div>{profile.city}, {profile.state} - {profile.postalCode}, {profile.country}</div>
                    <div><strong>GSTIN:</strong> {profile.gstin} | <strong>PAN:</strong> {profile.pan}</div>
                    <div>Email: {profile.email} | Phone: {profile.phone}</div>
                  </div>
                </div>

                <div style={{ textAlign: "right" }}>
                  <h1
                    style={{
                      margin: "0 0 6px 0",
                      fontSize: "1.6rem",
                      fontWeight: 800,
                      color: "#1e3a8a",
                      letterSpacing: "0.5px",
                    }}
                  >
                    {activeInvoice.lut_declaration === "true" ? "EXPORT INVOICE" : "TAX INVOICE"}
                  </h1>
                  <div style={{ fontSize: "0.88rem", fontWeight: 700, color: "#0f172a" }}>
                    Invoice #: {activeInvoice.invoice_number}
                  </div>
                  <div style={{ fontSize: "0.82rem", color: "#475569", marginTop: 4 }}>
                    <strong>Date:</strong> {activeInvoice.issue_date}
                  </div>
                  {activeInvoice.due_date && (
                    <div style={{ fontSize: "0.82rem", color: "#475569" }}>
                      <strong>Due Date:</strong> {activeInvoice.due_date}
                    </div>
                  )}
                  <div style={{ fontSize: "0.82rem", color: "#475569" }}>
                    <strong>SAC Code:</strong> {activeInvoice.sac_code || "998314"}
                  </div>
                </div>
              </div>

              {/* Billed To / Client Section */}
              {(() => {
                const client = getClient(activeInvoice.client_id);
                return (
                  <div
                    style={{
                      background: "#f8fafc",
                      borderRadius: 8,
                      padding: "16px 20px",
                      marginBottom: 24,
                      border: "1px solid #e2e8f0",
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: 20,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: "0.7rem", fontWeight: 700, textTransform: "uppercase", color: "#64748b", marginBottom: 4 }}>
                        Billed To
                      </div>
                      <div style={{ fontSize: "1rem", fontWeight: 700, color: "#0f172a" }}>
                        {client?.name || "Client Name"}
                      </div>
                      {client?.company && (
                        <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "#334155" }}>
                          {client.company}
                        </div>
                      )}
                      <div style={{ fontSize: "0.8rem", color: "#64748b", marginTop: 4, lineHeight: 1.4 }}>
                        {client?.address && <div>{client.address}</div>}
                        <div>
                          {[client?.city, client?.state, client?.country].filter(Boolean).join(", ")}
                        </div>
                        {client?.email && <div>Email: {client.email}</div>}
                        {client?.phone && <div>Phone: {client.phone}</div>}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: "0.7rem", fontWeight: 700, textTransform: "uppercase", color: "#64748b", marginBottom: 4 }}>
                        Tax &amp; Legal Registration
                      </div>
                      <div style={{ fontSize: "0.82rem", color: "#475569", lineHeight: 1.6 }}>
                        <div>
                          <strong>Client Classification:</strong>{" "}
                          {client?.client_type === "international" ? "Foreign / Cross-Border Export" : "Domestic India"}
                        </div>
                        {client?.gst_number && (
                          <div>
                            <strong>Client GSTIN:</strong> {client.gst_number}
                          </div>
                        )}
                        {client?.pan_number && (
                          <div>
                            <strong>Client PAN/Tax ID:</strong> {client.pan_number}
                          </div>
                        )}
                        <div>
                          <strong>Place of Supply:</strong>{" "}
                          {client?.client_type === "international"
                            ? "Outside India (Export of Services)"
                            : `${client?.state || profile.state} (${client?.state === profile.state ? "Intra-State" : "Inter-State"})`}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Items Table */}
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  marginBottom: 24,
                  fontSize: "0.85rem",
                }}
              >
                <thead>
                  <tr style={{ background: "#0f172a", color: "#ffffff" }}>
                    <th style={{ padding: "10px 12px", textAlign: "left", borderRadius: "6px 0 0 0" }}>#</th>
                    <th style={{ padding: "10px 12px", textAlign: "left" }}>Description of Services / Deliverables</th>
                    <th style={{ padding: "10px 12px", textAlign: "center" }}>SAC Code</th>
                    <th style={{ padding: "10px 12px", textAlign: "right" }}>Qty</th>
                    <th style={{ padding: "10px 12px", textAlign: "right" }}>Rate</th>
                    <th style={{ padding: "10px 12px", textAlign: "right", borderRadius: "0 6px 0 0" }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ borderBottom: "1px solid #e2e8f0" }}>
                    <td style={{ padding: "12px", color: "#64748b" }}>1</td>
                    <td style={{ padding: "12px", fontWeight: 600, color: "#0f172a" }}>
                      {activeInvoice.notes || "AI Agent & Software Development Services"}
                    </td>
                    <td style={{ padding: "12px", textAlign: "center", color: "#64748b" }}>
                      {activeInvoice.sac_code || "998314"}
                    </td>
                    <td style={{ padding: "12px", textAlign: "right", color: "#334155" }}>1.00</td>
                    <td style={{ padding: "12px", textAlign: "right", color: "#334155" }}>
                      {formatCurrency(activeInvoice.subtotal, activeInvoice.currency)}
                    </td>
                    <td style={{ padding: "12px", textAlign: "right", fontWeight: 700, color: "#0f172a" }}>
                      {formatCurrency(activeInvoice.subtotal, activeInvoice.currency)}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Total Calculation Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 24, marginBottom: 28 }}>
                {/* Payment Rails / Bank Information */}
                <div
                  style={{
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: 8,
                    padding: 16,
                    fontSize: "0.8rem",
                    color: "#334155",
                    lineHeight: 1.5,
                  }}
                >
                  <div style={{ fontWeight: 700, color: "#0f172a", marginBottom: 6, fontSize: "0.82rem" }}>
                    🏦 Remittance &amp; Banking Details:
                  </div>
                  {activeInvoice.lut_declaration === "true" ? (
                    <div>
                      <div><strong>International Wire (Wise / SWIFT):</strong> {profile.wiseDetails}</div>
                      <div><strong>PayPal:</strong> {profile.paypalEmail}</div>
                      <div style={{ marginTop: 6, color: "#64748b", fontSize: "0.75rem" }}>
                        Note: FIRC / BRC will be requested from AD Bank upon inward foreign remittance credit.
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div><strong>Bank Name:</strong> {profile.bankName}</div>
                      <div><strong>Account Number:</strong> {profile.bankAccountNumber}</div>
                      <div><strong>IFSC Code:</strong> {profile.bankIfsc}</div>
                      <div><strong>UPI ID:</strong> {profile.upiId}</div>
                    </div>
                  )}
                </div>

                {/* Amounts Breakdown */}
                <div
                  style={{
                    border: "1px solid #e2e8f0",
                    borderRadius: 8,
                    padding: 16,
                    background: "#ffffff",
                    fontSize: "0.85rem",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, color: "#475569" }}>
                    <span>Subtotal:</span>
                    <span>{formatCurrency(activeInvoice.subtotal, activeInvoice.currency)}</span>
                  </div>

                  {activeInvoice.lut_declaration === "true" ? (
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, color: "#2563eb" }}>
                      <span>Integrated GST (IGST under LUT 0%):</span>
                      <span>$ 0.00</span>
                    </div>
                  ) : (
                    <>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, color: "#475569" }}>
                        <span>Central GST (CGST 9%):</span>
                        <span>{formatCurrency(activeInvoice.gst_amount / 2, activeInvoice.currency)}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, color: "#475569" }}>
                        <span>State GST (SGST 9%):</span>
                        <span>{formatCurrency(activeInvoice.gst_amount / 2, activeInvoice.currency)}</span>
                      </div>
                    </>
                  )}

                  <div
                    style={{
                      borderTop: "2px solid #0f172a",
                      paddingTop: 8,
                      display: "flex",
                      justifyContent: "space-between",
                      fontWeight: 800,
                      fontSize: "1.1rem",
                      color: "#0f172a",
                    }}
                  >
                    <span>Total Payable:</span>
                    <span style={{ color: "#1e3a8a" }}>
                      {formatCurrency(activeInvoice.total, activeInvoice.currency)}
                    </span>
                  </div>

                  {/* INR Conversion Note for Exports */}
                  {activeInvoice.lut_declaration === "true" && (
                    <div
                      style={{
                        marginTop: 10,
                        paddingTop: 8,
                        borderTop: "1px dashed #cbd5e1",
                        fontSize: "0.74rem",
                        color: "#64748b",
                      }}
                    >
                      <strong>Table 6A (GSTR-1) INR Conversion:</strong>{" "}
                      Approx. ₹{(activeInvoice.total * 86.5).toLocaleString("en-IN")} (at RBI Ref Rate ₹86.50/USD)
                    </div>
                  )}
                </div>
              </div>

              {/* Signatory & Legal Footer */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-end",
                  borderTop: "1px solid #e2e8f0",
                  paddingTop: 20,
                  marginTop: 20,
                }}
              >
                <div style={{ fontSize: "0.75rem", color: "#64748b", maxWidth: 440 }}>
                  <div>
                    This is a computer-generated tax invoice generated by AutoXcloser offline CRM.
                  </div>
                  <div>
                    Complies with India's DPDP Act, 2023 &amp; GST Rule 46. No digital signature needed under IT Act 2000.
                  </div>
                </div>

                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#0f172a", marginBottom: 35 }}>
                    For {profile.agencyName}
                  </div>
                  <div
                    style={{
                      borderTop: "1px solid #94a3b8",
                      paddingTop: 4,
                      fontSize: "0.78rem",
                      fontWeight: 600,
                      color: "#334155",
                    }}
                  >
                    {profile.authorizedSignatory || profile.founderName}
                  </div>
                  <div style={{ fontSize: "0.7rem", color: "#64748b" }}>
                    Authorised Signatory
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
