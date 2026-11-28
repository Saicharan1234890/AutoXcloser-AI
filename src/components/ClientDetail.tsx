/**
 * AutoXcloser — Client Detail Drawer
 * Slide-out panel showing full client profile, projects, and invoices
 */

import React, { useEffect, useState } from "react";
import type { Client, Invoice, Project, CreateClientRequest } from "../lib/api";

interface ClientDetailProps {
  client: Client;
  onClose: () => void;
  onUpdate: () => void;
  initialEditing?: boolean;
  onDelete?: (client: Client) => void;
}

export default function ClientDetail({
  client,
  onClose,
  onUpdate,
  initialEditing = false,
  onDelete,
}: ClientDetailProps) {
  const [activeTab, setActiveTab] = useState<"profile" | "projects" | "invoices">("profile");
  const [editing, setEditing] = useState(initialEditing);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [formData, setFormData] = useState<CreateClientRequest>({
    name: client.name,
    email: client.email || "",
    phone: client.phone || "",
    company: client.company || "",
    address: client.address || "",
    city: client.city || "",
    state: client.state || "",
    country: client.country || "India",
    gst_number: client.gst_number || "",
    pan_number: client.pan_number || "",
    client_type: client.client_type,
    pipeline_stage: client.pipeline_stage,
    source: client.source || "",
    notes: client.notes || "",
  });

  useEffect(() => {
    loadRelatedData();
  }, [client.id]);

  const loadRelatedData = async () => {
    try {
      const { listInvoices, listProjects } = await import("../lib/api");
      const [allInvoices, allProjects] = await Promise.all([listInvoices(), listProjects()]);
      setInvoices(allInvoices.filter((i) => i.client_id === client.id));
      setProjects(allProjects.filter((p) => p.client_id === client.id));
    } catch (err) {
      console.error("Failed to load client details:", err);
    }
  };

  const handleSave = async () => {
    try {
      const { updateClient } = await import("../lib/api");
      await updateClient(client.id, formData);
      onUpdate();
      setEditing(false);
    } catch (err) {
      console.error("Error updating client:", err);
    }
  };

  const getStageBadgeClass = (stage: string) => {
    const map: Record<string, string> = {
      lead: "badge-lead", contacted: "badge-contacted",
      proposal_sent: "badge-proposal", negotiation: "badge-negotiation",
      won: "badge-won", lost: "badge-lost",
    };
    return map[stage] || "badge-draft";
  };

  const getStatusColor = (status: string) => {
    const map: Record<string, string> = {
      planning: "#246BFF", in_progress: "#39D9FF",
      review: "#762BFF", completed: "#22C55E", on_hold: "#F59E0B",
    };
    return map[status] || "#A9A2BC";
  };

  const formatCurrency = (amount: number, currency: string = "INR") => {
    const locale = currency === "INR" ? "en-IN" : "en-US";
    return new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: 0 }).format(amount);
  };

  const totalBilled = invoices.reduce((sum, i) => sum + i.total, 0);
  const totalPaid = invoices.filter((i) => i.status === "paid").reduce((sum, i) => sum + i.total, 0);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "fixed", right: 0, top: 0, bottom: 0,
          width: "min(560px, 90vw)", background: "var(--bg-sidebar)",
          borderLeft: "1px solid var(--border-subtle)",
          display: "flex", flexDirection: "column",
          animation: "slideInRight 0.25s ease",
          overflowY: "auto",
        }}
      >
        {/* Header */}
        <div style={{
          padding: "20px 24px", borderBottom: "1px solid var(--border-subtle)",
          display: "flex", justifyContent: "space-between", alignItems: "flex-start",
        }}>
          <div>
            <h2 style={{ fontSize: "1.3rem", marginBottom: 4 }}>{client.name}</h2>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span className={`badge ${client.client_type === "international" ? "badge-sent" : "badge-contacted"}`}>
                {client.client_type === "international" ? "🌍 International" : "🇮🇳 Domestic"}
              </span>
              <span className={`badge ${getStageBadgeClass(client.pipeline_stage)}`}>
                {client.pipeline_stage.replace("_", " ")}
              </span>
            </div>
          </div>
          <button className="btn btn-ghost" onClick={onClose} style={{ fontSize: "1.2rem", padding: 8 }}>✕</button>
        </div>

        {/* Tabs */}
        <div style={{
          display: "flex", gap: 0, borderBottom: "1px solid var(--border-subtle)",
        }}>
          {(["profile", "projects", "invoices"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                flex: 1, padding: "12px 16px", border: "none", background: "transparent",
                color: activeTab === tab ? "var(--text-primary)" : "var(--text-muted)",
                borderBottom: activeTab === tab ? "2px solid var(--accent-electric-violet)" : "2px solid transparent",
                fontWeight: activeTab === tab ? 600 : 400, cursor: "pointer",
                fontFamily: "var(--font-body)", fontSize: "0.85rem",
                textTransform: "capitalize",
              }}
            >
              {tab} {tab === "projects" ? `(${projects.length})` : tab === "invoices" ? `(${invoices.length})` : ""}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div style={{ flex: 1, padding: "20px 24px", overflowY: "auto" }}>
          {activeTab === "profile" && (
            <div>
              {/* Financial Summary */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 20 }}>
                <div className="card" style={{ padding: 16 }}>
                  <div className="stat-card-label">Total Billed</div>
                  <div style={{ fontSize: "1.2rem", fontWeight: 700, fontFamily: "var(--font-heading)", color: "var(--text-primary)" }}>
                    {formatCurrency(totalBilled)}
                  </div>
                </div>
                <div className="card" style={{ padding: 16 }}>
                  <div className="stat-card-label">Total Paid</div>
                  <div style={{ fontSize: "1.2rem", fontWeight: 700, fontFamily: "var(--font-heading)", color: "var(--success)" }}>
                    {formatCurrency(totalPaid)}
                  </div>
                </div>
              </div>

              {!editing ? (
                <>
                  {/* Read-only Profile */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                    <h4>Contact Details</h4>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button className="btn btn-secondary" onClick={() => setEditing(true)} style={{ fontSize: "0.8rem", padding: "6px 14px" }}>
                        ✏️ Edit
                      </button>
                      {onDelete && (
                        <button
                          className="btn btn-secondary"
                          onClick={() => onDelete(client)}
                          style={{ fontSize: "0.8rem", padding: "6px 14px", color: "var(--error)" }}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                  <div style={{ display: "grid", gap: 12 }}>
                    {[
                      ["Company", client.company], ["Email", client.email], ["Phone", client.phone],
                      ["Address", [client.address, client.city, client.state].filter(Boolean).join(", ") || null],
                      ["Country", client.country], ["GST Number", client.gst_number],
                      ["PAN Number", client.pan_number], ["Source", client.source],
                    ].map(([label, value]) => (
                      <div key={label as string} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                        <span style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>{label}</span>
                        <span style={{ color: value ? "var(--text-primary)" : "var(--text-muted)", fontSize: "0.85rem", fontWeight: value ? 500 : 400 }}>
                          {(value as string) || "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                  {client.notes && (
                    <div style={{ marginTop: 16 }}>
                      <div className="stat-card-label">Notes</div>
                      <p style={{ fontSize: "0.85rem", marginTop: 4, lineHeight: 1.6 }}>{client.notes}</p>
                    </div>
                  )}
                  <div style={{ marginTop: 16, fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    Created: {new Date(client.created_at).toLocaleDateString()} · Updated: {new Date(client.updated_at).toLocaleDateString()}
                  </div>
                </>
              ) : (
                <>
                  {/* Editable Form */}
                  <h4 style={{ marginBottom: 16 }}>Edit Client</h4>
                  <div className="form-group">
                    <label className="form-label">Name *</label>
                    <input className="form-input" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} />
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                    <div className="form-group">
                      <label className="form-label">Email</label>
                      <input className="form-input" type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Phone</label>
                      <input className="form-input" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} />
                    </div>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Company</label>
                    <input className="form-input" value={formData.company} onChange={(e) => setFormData({ ...formData, company: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Address</label>
                    <input className="form-input" value={formData.address} onChange={(e) => setFormData({ ...formData, address: e.target.value })} />
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                    <div className="form-group">
                      <label className="form-label">City</label>
                      <input className="form-input" value={formData.city} onChange={(e) => setFormData({ ...formData, city: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">State</label>
                      <input className="form-input" value={formData.state} onChange={(e) => setFormData({ ...formData, state: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Country</label>
                      <input className="form-input" value={formData.country} onChange={(e) => setFormData({ ...formData, country: e.target.value })} />
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                    <div className="form-group">
                      <label className="form-label">GST Number</label>
                      <input className="form-input" value={formData.gst_number} onChange={(e) => setFormData({ ...formData, gst_number: e.target.value })} placeholder="22AAAAA0000A1Z5" />
                    </div>
                    <div className="form-group">
                      <label className="form-label">PAN Number</label>
                      <input className="form-input" value={formData.pan_number} onChange={(e) => setFormData({ ...formData, pan_number: e.target.value })} placeholder="AAAAA9999A" />
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                    <div className="form-group">
                      <label className="form-label">Client Type</label>
                      <select className="form-select" value={formData.client_type} onChange={(e) => setFormData({ ...formData, client_type: e.target.value })}>
                        <option value="domestic">🇮🇳 Domestic</option>
                        <option value="international">🌍 International</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Source</label>
                      <input className="form-input" value={formData.source} onChange={(e) => setFormData({ ...formData, source: e.target.value })} placeholder="e.g. LinkedIn, Referral" />
                    </div>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Notes</label>
                    <textarea className="form-textarea" value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} />
                  </div>
                  <div className="modal-actions">
                    <button className="btn btn-secondary" onClick={() => setEditing(false)}>Cancel</button>
                    <button className="btn btn-primary" onClick={handleSave}>Save Changes</button>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === "projects" && (
            <div>
              {projects.length === 0 ? (
                <div style={{ textAlign: "center", padding: "40px 0", color: "var(--text-muted)" }}>
                  <p>No projects for this client yet.</p>
                </div>
              ) : (
                projects.map((p) => (
                  <div className="card" key={p.id} style={{ marginBottom: 12, padding: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                      <span style={{ fontWeight: 600, fontSize: "0.95rem" }}>{p.title}</span>
                      <span className="badge" style={{ background: `${getStatusColor(p.status)}20`, color: getStatusColor(p.status) }}>
                        {p.status.replace("_", " ")}
                      </span>
                    </div>
                    {p.description && <p style={{ fontSize: "0.8rem", marginBottom: 8 }}>{p.description}</p>}
                    <div style={{ display: "flex", gap: 16, fontSize: "0.75rem", color: "var(--text-muted)" }}>
                      <span>Budget: {formatCurrency(p.budget, p.currency)}</span>
                      {p.deadline && <span>Deadline: {p.deadline}</span>}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === "invoices" && (
            <div>
              {invoices.length === 0 ? (
                <div style={{ textAlign: "center", padding: "40px 0", color: "var(--text-muted)" }}>
                  <p>No invoices for this client yet.</p>
                </div>
              ) : (
                invoices.map((inv) => (
                  <div className="card" key={inv.id} style={{ marginBottom: 12, padding: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div>
                        <span style={{ fontWeight: 600, color: "var(--accent-orbit-blue)", fontSize: "0.9rem" }}>{inv.invoice_number}</span>
                        <span style={{ marginLeft: 8, fontSize: "0.75rem", color: "var(--text-muted)" }}>{inv.issue_date}</span>
                      </div>
                      <span className={`badge badge-${inv.status}`}>{inv.status}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.85rem" }}>
                      <span style={{ color: "var(--text-muted)" }}>
                        {inv.currency} · GST {inv.gst_rate}%
                        {inv.lut_declaration === "true" && <span style={{ marginLeft: 4, color: "var(--accent-cyan-glow)" }}>(LUT)</span>}
                      </span>
                      <span style={{ fontWeight: 700, fontFamily: "var(--font-heading)" }}>
                        {formatCurrency(inv.total, inv.currency)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
