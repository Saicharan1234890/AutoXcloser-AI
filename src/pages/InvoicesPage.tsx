/**
 * AutoXcloser — Invoices Page
 * Create and manage GST-compliant invoices
 * Supports 18% GST for India-to-India and 0% IGST under LUT for international
 */

import React, { useEffect, useState } from "react";
import type { Invoice, Client, CreateInvoiceRequest } from "../lib/api";

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);

  const [formData, setFormData] = useState<CreateInvoiceRequest>({
    client_id: "",
    items: [{ description: "", quantity: 1, unit_price: 0 }],
    notes: "",
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      if (window.__TAURI_INTERNALS__) {
        const { listInvoices, listClients } = await import("../lib/api");
        const [inv, cls] = await Promise.all([listInvoices(), listClients()]);
        setInvoices(inv);
        setClients(cls);
      }
    } catch (err) {
      console.log("Running in browser mode");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (window.__TAURI_INTERNALS__) {
        const { createInvoice } = await import("../lib/api");
        await createInvoice(formData);
        await loadData();
      }
      setShowModal(false);
      setFormData({
        client_id: "",
        items: [{ description: "", quantity: 1, unit_price: 0 }],
        notes: "",
      });
    } catch (err) {
      console.error("Error creating invoice:", err);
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

  const formatCurrency = (amount: number, currency: string = "INR") => {
    const locale = currency === "INR" ? "en-IN" : "en-US";
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(amount);
  };

  const getClientName = (clientId: string) => {
    const client = clients.find((c) => c.id === clientId);
    return client?.name || "Unknown";
  };

  return (
    <>
      <div className="main-header">
        <h1>Invoices</h1>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          + Create Invoice
        </button>
      </div>

      <div className="main-body">
        {invoices.length === 0 ? (
          <div className="empty-state animate-fade-in">
            <div className="empty-state-icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
            </div>
            <h3>No invoices yet</h3>
            <p>
              Create your first GST-compliant invoice. India clients get 18% GST;
              international clients get 0% IGST under LUT automatically.
            </p>
            <button className="btn btn-primary" onClick={() => setShowModal(true)}>
              + Create First Invoice
            </button>
          </div>
        ) : (
          <div className="card animate-fade-in">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Client</th>
                  <th>Date</th>
                  <th>Amount</th>
                  <th>GST</th>
                  <th>Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td style={{ fontWeight: 600, color: "var(--accent-orbit-blue)" }}>
                      {inv.invoice_number}
                    </td>
                    <td>{getClientName(inv.client_id)}</td>
                    <td>{inv.issue_date}</td>
                    <td>{formatCurrency(inv.subtotal, inv.currency)}</td>
                    <td>
                      {inv.gst_rate}%
                      {inv.lut_declaration === "true" && (
                        <span style={{
                          marginLeft: 6,
                          fontSize: "0.65rem",
                          background: "rgba(57, 217, 255, 0.15)",
                          color: "var(--accent-cyan-glow)",
                          padding: "1px 6px",
                          borderRadius: 8,
                        }}>
                          LUT
                        </span>
                      )}
                    </td>
                    <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                      {formatCurrency(inv.total, inv.currency)}
                    </td>
                    <td>
                      <span className={`badge ${getStatusBadge(inv.status)}`}>
                        {inv.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Invoice Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 620 }}>
            <h3 className="modal-title">Create Invoice</h3>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">Client *</label>
                <select
                  className="form-select"
                  required
                  value={formData.client_id}
                  onChange={(e) => setFormData({ ...formData, client_id: e.target.value })}
                >
                  <option value="">Select a client...</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.client_type === "international" ? "🌍 Intl" : "🇮🇳 India"})
                    </option>
                  ))}
                </select>
                {formData.client_id && (
                  <div style={{
                    marginTop: 6,
                    fontSize: "0.75rem",
                    color: "var(--accent-cyan-glow)",
                  }}>
                    {clients.find((c) => c.id === formData.client_id)?.client_type === "international"
                      ? "💡 0% IGST under LUT will be applied automatically"
                      : "💡 18% GST (SAC 998314) will be applied automatically"}
                  </div>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">Line Items</label>
                {formData.items.map((item, i) => (
                  <div key={i} style={{
                    display: "grid",
                    gridTemplateColumns: "3fr 1fr 1fr auto",
                    gap: 8,
                    marginBottom: 8,
                  }}>
                    <input
                      className="form-input"
                      placeholder="Description"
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
                      onChange={(e) => updateItem(i, "quantity", parseFloat(e.target.value))}
                    />
                    <input
                      className="form-input"
                      type="number"
                      placeholder="Price"
                      min="0"
                      required
                      value={item.unit_price}
                      onChange={(e) => updateItem(i, "unit_price", parseFloat(e.target.value))}
                    />
                    {formData.items.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => removeItem(i)}
                        style={{ padding: "8px", color: "var(--error)" }}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
                <button type="button" className="btn btn-secondary" onClick={addItem} style={{ fontSize: "0.8rem" }}>
                  + Add Line Item
                </button>
              </div>

              <div className="form-group">
                <label className="form-label">Notes</label>
                <textarea
                  className="form-textarea"
                  placeholder="Payment terms, bank details, etc."
                  value={formData.notes || ""}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Create Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
