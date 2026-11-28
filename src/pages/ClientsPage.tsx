/**
 * AutoXcloser — Clients Page (Phase 2)
 * Full client management with search, table view, and detail drawer
 */

import React, { useEffect, useState } from "react";
import type { Client, CreateClientRequest } from "../lib/api";
import ClientDetail from "../components/ClientDetail";

export default function ClientsPage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [openEditMode, setOpenEditMode] = useState(false);
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [filterType, setFilterType] = useState<"all" | "domestic" | "international">("all");
  const [filterStage, setFilterStage] = useState<string>("all");

  const [formData, setFormData] = useState<CreateClientRequest>({
    name: "", email: "", phone: "", company: "", address: "", city: "", state: "",
    country: "India", gst_number: "", pan_number: "", client_type: "domestic",
    pipeline_stage: "lead", source: "", notes: "",
  });

  useEffect(() => { loadClients(); }, []);

  const loadClients = async () => {
    try {
      const { listClients } = await import("../lib/api");
      setClients(await listClients());
    } catch (err) { console.error("Failed to load clients:", err); }
    finally { setLoading(false); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { createClient } = await import("../lib/api");
      await createClient(formData);
      await loadClients();
      setShowModal(false);
      setFormData({ name: "", email: "", phone: "", company: "", address: "", city: "", state: "", country: "India", gst_number: "", pan_number: "", client_type: "domestic", pipeline_stage: "lead", source: "", notes: "" });
    } catch (err) { console.error("Error creating client:", err); }
  };

  const handleDelete = async (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!confirm("Delete this client? All linked Sales Pipeline cards, Projects, and Invoices for this client will also be automatically removed.")) return;
    try {
      const { deleteClient } = await import("../lib/api");
      await deleteClient(id);
      if (selectedClient?.id === id) setSelectedClient(null);
      await loadClients();
    } catch (err) {
      console.error("Error deleting client:", err);
      alert("Failed to delete client.");
    }
  };

  const getStageBadgeClass = (stage: string) => {
    const map: Record<string, string> = {
      lead: "badge-lead", contacted: "badge-contacted", proposal_sent: "badge-proposal",
      negotiation: "badge-negotiation", won: "badge-won", lost: "badge-lost",
    };
    return map[stage] || "badge-draft";
  };

  // Filter & Search
  const filteredClients = clients.filter((c) => {
    const matchesSearch = searchQuery === "" ||
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.company || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.email || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = filterType === "all" || c.client_type === filterType;
    const matchesStage = filterStage === "all" || c.pipeline_stage === filterStage;
    return matchesSearch && matchesType && matchesStage;
  });

  return (
    <>
      <div className="main-header">
        <h1>Clients <span style={{ fontSize: "0.9rem", fontWeight: 400, color: "var(--text-muted)", marginLeft: 8 }}>({clients.length})</span></h1>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ Add Client</button>
      </div>

      <div className="main-body">
        {/* Search & Filters Bar */}
        <div style={{ display: "flex", gap: 12, marginBottom: 20, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <input
              className="form-input"
              placeholder="🔍 Search clients by name, company, or email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ background: "var(--bg-card)" }}
            />
          </div>
          <select className="form-select" value={filterType} onChange={(e) => setFilterType(e.target.value as any)} style={{ width: 160, background: "var(--bg-card)" }}>
            <option value="all">All Types</option>
            <option value="domestic">🇮🇳 Domestic</option>
            <option value="international">🌍 International</option>
          </select>
          <select className="form-select" value={filterStage} onChange={(e) => setFilterStage(e.target.value)} style={{ width: 160, background: "var(--bg-card)" }}>
            <option value="all">All Stages</option>
            <option value="lead">Lead</option>
            <option value="contacted">Contacted</option>
            <option value="proposal_sent">Proposal Sent</option>
            <option value="negotiation">Negotiation</option>
            <option value="won">Won</option>
            <option value="lost">Lost</option>
          </select>
          <div style={{ display: "flex", gap: 4 }}>
            <button className={`btn ${viewMode === "table" ? "btn-primary" : "btn-secondary"}`} onClick={() => setViewMode("table")} style={{ padding: "8px 12px", fontSize: "0.8rem" }}>≡</button>
            <button className={`btn ${viewMode === "grid" ? "btn-primary" : "btn-secondary"}`} onClick={() => setViewMode("grid")} style={{ padding: "8px 12px", fontSize: "0.8rem" }}>⊞</button>
          </div>
        </div>

        {filteredClients.length === 0 && clients.length === 0 ? (
          <div className="empty-state animate-fade-in">
            <div className="empty-state-icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4-4v2" /><circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 00-3-3.87" /><path d="M16 3.13a4 4 0 010 7.75" />
              </svg>
            </div>
            <h3>No clients yet</h3>
            <p>Add your first client to begin tracking your sales pipeline and generating invoices.</p>
            <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ Add Your First Client</button>
          </div>
        ) : filteredClients.length === 0 ? (
          <div style={{ textAlign: "center", padding: "40px", color: "var(--text-muted)" }}>
            <p>No clients match your search filters.</p>
          </div>
        ) : viewMode === "table" ? (
          /* Table View */
          <div className="card animate-fade-in">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th><th>Company</th><th>Email</th><th>Phone</th><th>Type</th><th>Stage</th><th></th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.map((client) => (
                  <tr key={client.id} onClick={() => { setOpenEditMode(false); setSelectedClient(client); }} style={{ cursor: "pointer" }}>
                    <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div style={{
                          width: 32, height: 32, borderRadius: "50%",
                          background: "var(--gradient-primary)", display: "flex",
                          alignItems: "center", justifyContent: "center",
                          fontSize: "0.75rem", fontWeight: 700, color: "white", flexShrink: 0,
                        }}>
                          {client.name.charAt(0).toUpperCase()}
                        </div>
                        {client.name}
                      </div>
                    </td>
                    <td>{client.company || "—"}</td>
                    <td>{client.email || "—"}</td>
                    <td>{client.phone || "—"}</td>
                    <td>
                      <span className={`badge ${client.client_type === "international" ? "badge-sent" : "badge-contacted"}`}>
                        {client.client_type === "international" ? "🌍" : "🇮🇳"} {client.client_type}
                      </span>
                    </td>
                    <td><span className={`badge ${getStageBadgeClass(client.pipeline_stage)}`}>{client.pipeline_stage.replace("_", " ")}</span></td>
                    <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                      <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                        <button
                          className="btn btn-secondary"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenEditMode(true);
                            setSelectedClient(client);
                          }}
                          style={{ fontSize: "0.74rem", padding: "4px 10px" }}
                        >
                          Edit
                        </button>
                        <button
                          className="btn btn-secondary"
                          onClick={(e) => handleDelete(client.id, e)}
                          style={{ fontSize: "0.74rem", padding: "4px 10px", color: "var(--error)" }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          /* Grid View */
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 16 }} className="animate-fade-in">
            {filteredClients.map((client) => (
              <div className="card" key={client.id} onClick={() => { setOpenEditMode(false); setSelectedClient(client); }} style={{ cursor: "pointer", padding: 20 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{
                      width: 40, height: 40, borderRadius: "50%",
                      background: "var(--gradient-primary)", display: "flex",
                      alignItems: "center", justifyContent: "center",
                      fontSize: "0.9rem", fontWeight: 700, color: "white",
                    }}>
                      {client.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: "0.95rem" }}>{client.name}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{client.company || "No company"}</div>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 4 }}>
                    <button
                      className="btn btn-secondary"
                      onClick={(e) => { e.stopPropagation(); setOpenEditMode(true); setSelectedClient(client); }}
                      style={{ fontSize: "0.7rem", padding: "3px 8px" }}
                    >
                      Edit
                    </button>
                    <button
                      className="btn btn-secondary"
                      onClick={(e) => handleDelete(client.id, e)}
                      style={{ fontSize: "0.7rem", padding: "3px 8px", color: "var(--error)" }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <span className={`badge ${client.client_type === "international" ? "badge-sent" : "badge-contacted"}`}>
                    {client.client_type === "international" ? "🌍 Intl" : "🇮🇳 India"}
                  </span>
                  <span className={`badge ${getStageBadgeClass(client.pipeline_stage)}`}>{client.pipeline_stage.replace("_", " ")}</span>
                </div>
                {client.email && <div style={{ marginTop: 10, fontSize: "0.8rem", color: "var(--text-muted)" }}>{client.email}</div>}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Client Detail Drawer */}
      {selectedClient && (
        <ClientDetail
          client={selectedClient}
          initialEditing={openEditMode}
          onClose={() => { setSelectedClient(null); setOpenEditMode(false); }}
          onUpdate={() => { loadClients(); setSelectedClient(null); setOpenEditMode(false); }}
          onDelete={(c) => handleDelete(c.id)}
        />
      )}

      {/* Add Client Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <h3 className="modal-title">Add New Client</h3>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">Full Name *</label>
                <input className="form-input" required placeholder="e.g. Rajesh Kumar" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input className="form-input" type="email" placeholder="client@example.com" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Phone</label>
                  <input className="form-input" type="tel" placeholder="+91 98765 43210" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Company</label>
                <input className="form-input" placeholder="Company name" value={formData.company} onChange={(e) => setFormData({ ...formData, company: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Address</label>
                <input className="form-input" placeholder="Street address" value={formData.address} onChange={(e) => setFormData({ ...formData, address: e.target.value })} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">City</label>
                  <input className="form-input" placeholder="City" value={formData.city} onChange={(e) => setFormData({ ...formData, city: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">State</label>
                  <input className="form-input" placeholder="State" value={formData.state} onChange={(e) => setFormData({ ...formData, state: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Country</label>
                  <input className="form-input" value={formData.country} onChange={(e) => setFormData({ ...formData, country: e.target.value })} />
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Client Type</label>
                  <select className="form-select" value={formData.client_type} onChange={(e) => setFormData({ ...formData, client_type: e.target.value })}>
                    <option value="domestic">🇮🇳 Domestic (India)</option>
                    <option value="international">🌍 International</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Pipeline Stage</label>
                  <select className="form-select" value={formData.pipeline_stage} onChange={(e) => setFormData({ ...formData, pipeline_stage: e.target.value })}>
                    <option value="lead">Lead</option>
                    <option value="contacted">Contacted</option>
                    <option value="proposal_sent">Proposal Sent</option>
                    <option value="negotiation">Negotiation</option>
                    <option value="won">Won ✓</option>
                    <option value="lost">Lost ✗</option>
                  </select>
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">GST Number</label>
                  <input className="form-input" placeholder="22AAAAA0000A1Z5" value={formData.gst_number} onChange={(e) => setFormData({ ...formData, gst_number: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">PAN Number</label>
                  <input className="form-input" placeholder="AAAAA9999A" value={formData.pan_number} onChange={(e) => setFormData({ ...formData, pan_number: e.target.value })} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Source</label>
                <input className="form-input" placeholder="e.g. LinkedIn, Referral, Website" value={formData.source} onChange={(e) => setFormData({ ...formData, source: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Notes</label>
                <textarea className="form-textarea" placeholder="Any additional notes..." value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Client</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
