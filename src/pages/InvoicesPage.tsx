/**
 * AutoXcloser — Invoices & Tax Billing Module
 *
 * Features:
 * - GST-compliant Tax Invoices & Zero-Rated Export Invoices under LUT (Rule 46)
 * - Editable custom SAC codes per invoice (kept strictly in SAC field/column)
 * - Separated Deliverables / Items table & bottom Description of Services block
 * - Full Edit, Delete, Payment Recording, & Dedicated Invoice-Only Print/PDF output
 */

import React, { useEffect, useState } from "react";
import {
  listInvoices,
  listClients,
  createInvoice,
  updateInvoice,
  deleteInvoice,
  getInvoiceItems,
  updateInvoiceStatus,
  type Invoice,
  type InvoiceItem,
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
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [activeInvoice, setActiveInvoice] = useState<Invoice | null>(null);
  const [activeItems, setActiveItems] = useState<InvoiceItem[]>([]);

  // Payment Recording State
  const [paymentMethod, setPaymentMethod] = useState("Bank Transfer (NEFT/RTGS)");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));

  // Create / Edit Invoice State
  const [formData, setFormData] = useState<{
    client_id: string;
    currency: string;
    issue_date: string;
    due_date: string;
    sac_code: string;
    items: { description: string; quantity: number; unit_price: number }[];
    notes: string;
  }>({
    client_id: "",
    currency: "INR",
    issue_date: new Date().toISOString().slice(0, 10),
    due_date: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
    sac_code: getCompanyProfile().sacCode || "998314",
    items: [{ description: "", quantity: 1, unit_price: 0 }],
    notes: "",
  });

  useEffect(() => {
    const syncCompany = () => setProfile(getCompanyProfile());
    window.addEventListener("axc:company-changed", syncCompany);
    loadData();
    return () => window.removeEventListener("axc:company-changed", syncCompany);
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

  const openCreateModal = () => {
    setEditingInvoice(null);
    setFormData({
      client_id: "",
      currency: profile.formalCurrencyName || "INR",
      issue_date: new Date().toISOString().slice(0, 10),
      due_date: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
      sac_code: profile.sacCode || "998314",
      items: [{ description: "", quantity: 1, unit_price: 0 }],
      notes: "",
    });
    setShowCreateModal(true);
  };

  const openEditModal = async (inv: Invoice) => {
    setEditingInvoice(inv);
    let items: InvoiceItem[] = [];
    try {
      items = await getInvoiceItems(inv.id);
    } catch {
      items = [];
    }
    setFormData({
      client_id: inv.client_id,
      currency: inv.currency,
      issue_date: inv.issue_date,
      due_date: inv.due_date || "",
      sac_code: inv.sac_code || "",
      items:
        items.length > 0
          ? items.map((it) => ({
              description: it.description,
              quantity: it.quantity,
              unit_price: it.unit_price,
            }))
          : [{ description: "Service Deliverable", quantity: 1, unit_price: inv.subtotal }],
      notes: inv.notes || "",
    });
    setShowCreateModal(true);
  };

  const openPreviewModal = async (inv: Invoice) => {
    setActiveInvoice(inv);
    try {
      const items = await getInvoiceItems(inv.id);
      setActiveItems(items);
    } catch {
      setActiveItems([]);
    }
    setShowPreviewModal(true);
  };

  const handleDeleteInvoice = async (inv: Invoice) => {
    if (!confirm(`Delete invoice ${inv.invoice_number}? Its ledger postings will also be removed.`)) {
      return;
    }
    try {
      await deleteInvoice(inv.id);
      if (activeInvoice?.id === inv.id) {
        setShowPreviewModal(false);
        setActiveInvoice(null);
      }
      await loadData();
    } catch (err) {
      console.error("Failed to delete invoice:", err);
      alert("Failed to delete invoice.");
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

  const handleCreateOrEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.client_id) {
      alert("Please select a client.");
      return;
    }
    try {
      const payload: CreateInvoiceRequest = {
        client_id: formData.client_id,
        issue_date: formData.issue_date,
        due_date: formData.due_date || undefined,
        currency: formData.currency,
        sac_code: formData.sac_code.trim() || undefined,
        items: formData.items,
        notes: formData.notes.trim() || undefined,
      };
      if (editingInvoice) {
        await updateInvoice(editingInvoice.id, payload);
      } else {
        await createInvoice(payload);
      }
      await loadData();
      setShowCreateModal(false);
      setEditingInvoice(null);
    } catch (err) {
      console.error("Error saving invoice:", err);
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

  const getClient = (clientId: string) => clients.find((c) => c.id === clientId);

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

  const displayItemsForPreview: Array<{ description: string; quantity: number; unit_price: number; amount: number }> =
    activeItems.length > 0
      ? activeItems.map((it) => ({
          description: it.description,
          quantity: it.quantity,
          unit_price: it.unit_price,
          amount: it.amount,
        }))
      : activeInvoice
      ? [
          {
            description: "Deliverables & Services",
            quantity: 1,
            unit_price: activeInvoice.subtotal,
            amount: activeInvoice.subtotal,
          },
        ]
      : [];

  return (
    <>
      <div className="main-header no-print">
        <div>
          <h1>Invoices &amp; Billing</h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: "4px 0 0 0" }}>
            GST-Compliant Tax Invoices &amp; Zero-Rated Export Invoices under LUT (Rule 46)
          </p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn btn-primary" onClick={openCreateModal}>
            + Create New Invoice
          </button>
        </div>
      </div>

      <div className="main-body no-print">
        {loading && <div className="card">Loading invoices...</div>}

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
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, gap: 12, flexWrap: "wrap" }}>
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
            <h3>No invoices found</h3>
            <p>Create your first invoice. Domestic and International Export tax rules apply automatically.</p>
            <button className="btn btn-primary" onClick={openCreateModal}>
              + Create First Invoice
            </button>
          </div>
        ) : (
          <div className="card animate-fade-in" style={{ padding: 0, overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Client</th>
                  <th>Date &amp; SAC</th>
                  <th>Subtotal</th>
                  <th>Tax</th>
                  <th>Total</th>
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
                          {client?.name || "Client"}
                        </div>
                        <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                          {client?.company || (isIntl ? "International" : "Domestic India")}
                        </div>
                      </td>
                      <td style={{ fontSize: "0.8rem", color: "var(--text-secondary)", whiteSpace: "nowrap" }}>
                        <div>Issued: {inv.issue_date}</div>
                        <div>SAC: {inv.sac_code || "—"}</div>
                      </td>
                      <td style={{ fontSize: "0.85rem" }}>{formatCurrency(inv.subtotal, inv.currency)}</td>
                      <td>
                        {isIntl ? (
                          <span className="badge badge-contacted">0% LUT</span>
                        ) : (
                          <span className="badge badge-proposal">18% GST ({formatCurrency(inv.gst_amount, inv.currency)})</span>
                        )}
                      </td>
                      <td style={{ fontWeight: 700, color: "var(--text-primary)", whiteSpace: "nowrap" }}>
                        {formatCurrency(inv.total, inv.currency)}
                      </td>
                      <td>
                        <span className={`badge ${getStatusBadge(inv.status)}`}>{inv.status}</span>
                      </td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                          {inv.status !== "paid" && (
                            <button
                              className="btn btn-secondary"
                              style={{ padding: "5px 9px", fontSize: "0.74rem", color: "var(--success)" }}
                              onClick={() => {
                                setActiveInvoice(inv);
                                setShowPaymentModal(true);
                              }}
                            >
                              ✓ Pay
                            </button>
                          )}
                          <button
                            className="btn btn-secondary"
                            style={{ padding: "5px 9px", fontSize: "0.74rem" }}
                            onClick={() => openPreviewModal(inv)}
                          >
                            Print / View
                          </button>
                          <button
                            className="btn btn-secondary"
                            style={{ padding: "5px 9px", fontSize: "0.74rem" }}
                            onClick={() => openEditModal(inv)}
                          >
                            Edit
                          </button>
                          <button
                            className="btn btn-secondary"
                            style={{ padding: "5px 9px", fontSize: "0.74rem", color: "var(--error)" }}
                            onClick={() => handleDeleteInvoice(inv)}
                          >
                            Delete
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

      {/* CREATE / EDIT INVOICE MODAL */}
      {showCreateModal && (
        <div className="modal-overlay no-print" onClick={() => setShowCreateModal(false)}>
          <div
            className="modal-content animate-fade-in"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 700, maxHeight: "90vh", overflowY: "auto" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <div>
                <h3 className="modal-title" style={{ margin: 0 }}>
                  {editingInvoice ? `Edit Invoice — ${editingInvoice.invoice_number}` : "Create Tax / Export Invoice"}
                </h3>
                <p style={{ margin: "4px 0 0", fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                  Add line-item deliverables in the table and optional Description of Services at the bottom.
                </p>
              </div>
              <button className="btn btn-ghost" onClick={() => setShowCreateModal(false)}>✕</button>
            </div>

            <form onSubmit={handleCreateOrEditSubmit}>
              <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 12 }}>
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
                        currency: editingInvoice ? formData.currency : isIntl ? "USD" : "INR",
                      });
                    }}
                  >
                    <option value="">Select a client...</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.company ? `(${c.company})` : ""}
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

                <div className="form-group">
                  <label className="form-label">SAC Code (Editable)</label>
                  <input
                    className="form-input"
                    placeholder="e.g. 998314"
                    value={formData.sac_code}
                    onChange={(e) => setFormData({ ...formData, sac_code: e.target.value })}
                  />
                </div>
              </div>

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

              {/* Deliverables Table Items ONLY */}
              <div className="form-group">
                <label className="form-label">Deliverables / Items (Shown in Invoice Table) *</label>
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
                      placeholder="Deliverable name (e.g. AI Chatbot Development)"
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
                  + Add Deliverable Row
                </button>
              </div>

              <div
                style={{
                  background: "var(--bg-input)",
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
                  <span>Subtotal:</span>
                  <span>{formatCurrency(subtotal, formData.currency)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Tax ({gstRate}% {isSelectedClientIntl ? "LUT Export" : "GST"}):</span>
                  <span>{formatCurrency(gstAmount, formData.currency)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "1rem", borderTop: "1px solid var(--border-subtle)", paddingTop: 8 }}>
                  <span>Grand Total:</span>
                  <span style={{ color: "var(--accent-cyan-glow)" }}>{formatCurrency(total, formData.currency)}</span>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Description of Services &amp; Notes (Shown at Bottom of Invoice)</label>
                <textarea
                  className="form-textarea"
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="Describe scope notes, delivery timeline, or payment instructions..."
                />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreateModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingInvoice ? "Save Invoice Changes" : "Generate & Save Invoice"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECORD PAYMENT MODAL */}
      {showPaymentModal && activeInvoice && (
        <div className="modal-overlay no-print" onClick={() => setShowPaymentModal(false)}>
          <div className="modal-content animate-fade-in" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 500 }}>
            <h3 className="modal-title">Record Client Payment</h3>
            <p style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginBottom: 16 }}>
              Settling Invoice <strong>{activeInvoice.invoice_number}</strong> for{" "}
              <strong>{formatCurrency(activeInvoice.total, activeInvoice.currency)}</strong> in Accounting Prime Ledger.
            </p>

            <form onSubmit={handleRecordPayment}>
              <div className="form-group">
                <label className="form-label">Payment Settlement Date *</label>
                <input className="form-input" type="date" required value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
              </div>

              <div className="form-group">
                <label className="form-label">Payment Method *</label>
                <select className="form-select" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                  <option value="Bank Transfer (NEFT/RTGS/IMPS)">Bank Transfer (NEFT/RTGS/IMPS)</option>
                  <option value="UPI">UPI</option>
                  <option value="Wise Wire">Wise Wire</option>
                  <option value="PayPal">PayPal</option>
                  <option value="Razorpay Payment Link">Razorpay Payment Link</option>
                  <option value="Cashfree Payment Link">Cashfree Payment Link</option>
                  <option value="YouPI-PG">YouPI-PG (0% Fee UPI)</option>
                  <option value="Cash / Cheque">Cash / Cheque</option>
                </select>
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

      {/* VIEW & PRINT ONLY INVOICE MODAL */}
      {showPreviewModal && activeInvoice && (
        <div
          className="modal-overlay print-modal-root"
          onClick={() => setShowPreviewModal(false)}
          style={{ background: "rgba(0,0,0,0.85)", padding: 20 }}
        >
          <div
            className="animate-fade-in print-paper"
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
            {/* Action Bar (Hidden when Printing) */}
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

            {/* PRINTABLE INVOICE DOCUMENT ONLY */}
            <div id="printable-invoice">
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
                  }}
                >
                  SUPPLY MEANT FOR EXPORT OF SERVICES UNDER LETTER OF UNDERTAKING (LUT) WITHOUT PAYMENT OF IGST
                  <div style={{ fontWeight: 500, fontSize: "0.72rem", marginTop: 2 }}>
                    LUT ARN: {profile.lutArn || "—"} | Valid FY: {profile.lutValidFy || "2026-27"}
                  </div>
                </div>
              )}

              {/* Invoice Header */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
                    <img src={profile.logoUrl || "/logo.png"} alt="Logo" style={{ width: 46, height: 46, objectFit: "contain" }} />
                    <div>
                      <h2 style={{ margin: 0, fontSize: "1.35rem", fontWeight: 800, color: "#0f172a" }}>
                        {profile.agencyName}
                      </h2>
                      <div style={{ fontSize: "0.8rem", color: "#64748b" }}>{profile.tagline}</div>
                    </div>
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "#475569", lineHeight: 1.45 }}>
                    <div>{profile.address}</div>
                    <div>{profile.city}, {profile.state} {profile.postalCode}, {profile.country}</div>
                    {profile.gstin && <div><strong>GSTIN:</strong> {profile.gstin} {profile.pan ? `| PAN: ${profile.pan}` : ""}</div>}
                    <div>{profile.email} {profile.phone || profile.mobile ? `| ${profile.phone || profile.mobile}` : ""}</div>
                  </div>
                </div>

                <div style={{ textAlign: "right" }}>
                  <h1 style={{ margin: "0 0 6px 0", fontSize: "1.55rem", fontWeight: 800, color: "#1e3a8a" }}>
                    {activeInvoice.lut_declaration === "true" ? "EXPORT INVOICE" : "TAX INVOICE"}
                  </h1>
                  <div style={{ fontSize: "0.88rem", fontWeight: 700, color: "#0f172a" }}>
                    Invoice #: {activeInvoice.invoice_number}
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "#475569", marginTop: 4 }}>
                    <strong>Date:</strong> {activeInvoice.issue_date}
                  </div>
                  {activeInvoice.due_date && (
                    <div style={{ fontSize: "0.8rem", color: "#475569" }}>
                      <strong>Due Date:</strong> {activeInvoice.due_date}
                    </div>
                  )}
                  <div style={{ fontSize: "0.8rem", color: "#475569" }}>
                    <strong>SAC Code:</strong> {activeInvoice.sac_code || "—"}
                  </div>
                </div>
              </div>

              {/* Billed To */}
              {(() => {
                const client = getClient(activeInvoice.client_id);
                return (
                  <div
                    style={{
                      background: "#f8fafc",
                      borderRadius: 8,
                      padding: "14px 18px",
                      marginBottom: 22,
                      border: "1px solid #e2e8f0",
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: 18,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: "0.7rem", fontWeight: 700, textTransform: "uppercase", color: "#64748b", marginBottom: 4 }}>
                        Billed To
                      </div>
                      <div style={{ fontSize: "1rem", fontWeight: 700, color: "#0f172a" }}>{client?.name || "Client"}</div>
                      {client?.company && <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "#334155" }}>{client.company}</div>}
                      <div style={{ fontSize: "0.8rem", color: "#64748b", marginTop: 4 }}>
                        {client?.address && <div>{client.address}</div>}
                        <div>{[client?.city, client?.state, client?.country].filter(Boolean).join(", ")}</div>
                        {client?.email && <div>Email: {client.email}</div>}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: "0.7rem", fontWeight: 700, textTransform: "uppercase", color: "#64748b", marginBottom: 4 }}>
                        Tax &amp; Supply Details
                      </div>
                      <div style={{ fontSize: "0.8rem", color: "#475569", lineHeight: 1.55 }}>
                        <div><strong>Classification:</strong> {client?.client_type === "international" ? "Export of Services" : "Domestic India"}</div>
                        {client?.gst_number && <div><strong>Client GSTIN:</strong> {client.gst_number}</div>}
                        {client?.pan_number && <div><strong>Client PAN:</strong> {client.pan_number}</div>}
                        <div><strong>Place of Supply:</strong> {client?.client_type === "international" ? "Outside India" : client?.state || profile.state}</div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* DELIVERABLES / ITEMS TABLE ONLY */}
              <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 22, fontSize: "0.85rem" }}>
                <thead>
                  <tr style={{ background: "#0f172a", color: "#ffffff" }}>
                    <th style={{ padding: "10px 12px", textAlign: "left" }}>#</th>
                    <th style={{ padding: "10px 12px", textAlign: "left" }}>Deliverables / Items</th>
                    <th style={{ padding: "10px 12px", textAlign: "center" }}>SAC Code</th>
                    <th style={{ padding: "10px 12px", textAlign: "right" }}>Qty</th>
                    <th style={{ padding: "10px 12px", textAlign: "right" }}>Rate</th>
                    <th style={{ padding: "10px 12px", textAlign: "right" }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {displayItemsForPreview.map((item, idx) => (
                    <tr key={idx} style={{ borderBottom: "1px solid #e2e8f0" }}>
                      <td style={{ padding: "11px 12px", color: "#64748b" }}>{idx + 1}</td>
                      <td style={{ padding: "11px 12px", fontWeight: 600, color: "#0f172a" }}>{item.description}</td>
                      <td style={{ padding: "11px 12px", textAlign: "center", color: "#475569" }}>{activeInvoice.sac_code || "—"}</td>
                      <td style={{ padding: "11px 12px", textAlign: "right", color: "#334155" }}>{item.quantity}</td>
                      <td style={{ padding: "11px 12px", textAlign: "right", color: "#334155" }}>{formatCurrency(item.unit_price, activeInvoice.currency)}</td>
                      <td style={{ padding: "11px 12px", textAlign: "right", fontWeight: 700, color: "#0f172a" }}>{formatCurrency(item.amount, activeInvoice.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Totals & Banking Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 22, marginBottom: 22 }}>
                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8, padding: 14, fontSize: "0.78rem", color: "#334155", lineHeight: 1.55 }}>
                  <div style={{ fontWeight: 700, color: "#0f172a", marginBottom: 6 }}>Remittance &amp; Banking Details</div>
                  {activeInvoice.lut_declaration === "true" ? (
                    <>
                      {profile.wiseDetails && <div><strong>Wire / SWIFT:</strong> {profile.wiseDetails}</div>}
                      {profile.paypalEmail && <div><strong>PayPal:</strong> {profile.paypalEmail}</div>}
                    </>
                  ) : (
                    <>
                      {profile.bankName && <div><strong>Bank:</strong> {profile.bankName}</div>}
                      {profile.bankAccountNumber && <div><strong>Account #:</strong> {profile.bankAccountNumber}</div>}
                      {profile.bankIfsc && <div><strong>IFSC:</strong> {profile.bankIfsc}</div>}
                      {profile.upiId && <div><strong>UPI ID:</strong> {profile.upiId}</div>}
                    </>
                  )}
                </div>

                <div style={{ border: "1px solid #e2e8f0", borderRadius: 8, padding: 14, background: "#ffffff", fontSize: "0.84rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                    <span>Subtotal:</span>
                    <span>{formatCurrency(activeInvoice.subtotal, activeInvoice.currency)}</span>
                  </div>
                  {activeInvoice.lut_declaration === "true" ? (
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, color: "#2563eb" }}>
                      <span>IGST under LUT (0%):</span>
                      <span>{formatCurrency(0, activeInvoice.currency)}</span>
                    </div>
                  ) : (
                    <>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                        <span>CGST (9%):</span>
                        <span>{formatCurrency(activeInvoice.gst_amount / 2, activeInvoice.currency)}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                        <span>SGST (9%):</span>
                        <span>{formatCurrency(activeInvoice.gst_amount / 2, activeInvoice.currency)}</span>
                      </div>
                    </>
                  )}
                  <div style={{ borderTop: "2px solid #0f172a", paddingTop: 8, display: "flex", justifyContent: "space-between", fontWeight: 800, fontSize: "1.05rem" }}>
                    <span>Total Payable:</span>
                    <span style={{ color: "#1e3a8a" }}>{formatCurrency(activeInvoice.total, activeInvoice.currency)}</span>
                  </div>
                </div>
              </div>

              {/* BOTTOM: DESCRIPTION OF SERVICES & NOTES */}
              {activeInvoice.notes && (
                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8, padding: "12px 16px", marginBottom: 22 }}>
                  <div style={{ fontSize: "0.72rem", fontWeight: 700, textTransform: "uppercase", color: "#64748b", marginBottom: 4 }}>
                    Description of Services &amp; Payment Terms
                  </div>
                  <div style={{ fontSize: "0.82rem", color: "#334155", whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                    {activeInvoice.notes}
                  </div>
                </div>
              )}

              {/* Signatory Footer */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", borderTop: "1px solid #e2e8f0", paddingTop: 18 }}>
                <div style={{ fontSize: "0.74rem", color: "#64748b", maxWidth: 440 }}>
                  Computer-generated tax invoice by AutoXcloser offline CRM.
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#0f172a", marginBottom: 28 }}>
                    For {profile.agencyName}
                  </div>
                  <div style={{ borderTop: "1px solid #94a3b8", paddingTop: 4, fontSize: "0.78rem", fontWeight: 600 }}>
                    {profile.authorizedSignatory || profile.founderName}
                  </div>
                  <div style={{ fontSize: "0.7rem", color: "#64748b" }}>Authorised Signatory</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
