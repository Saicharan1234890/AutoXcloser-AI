/**
 * AutoXcloser — Clients Page
 * List, add, and manage client records
 */

import React, { useEffect, useState } from "react";
import type { Client, CreateClientRequest } from "../lib/api";

export default function ClientsPage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [formData, setFormData] = useState<CreateClientRequest>({
    name: "",
    email: "",
    phone: "",
    company: "",
    client_type: "domestic",
    pipeline_stage: "lead",
    notes: "",
  });

  useEffect(() => {
    loadClients();
  }, []);

  const loadClients = async () => {
    try {
      if (window.__TAURI_INTERNALS__) {
        const { listClients } = await import("../lib/api");
        const data = await listClients();
        setClients(data);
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
        const { createClient } = await import("../lib/api");
        await createClient(formData);
        await loadClients();
      }
      setShowModal(false);
      setFormData({ name: "", email: "", phone: "", company: "", client_type: "domestic", pipeline_stage: "lead", notes: "" });
    } catch (err) {
      console.error("Error creating client:", err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this client?")) return;
    try {
      if (window.__TAURI_INTERNALS__) {
        const { deleteClient } = await import("../lib/api");
        await deleteClient(id);
        await loadClients();
      }
    } catch (err) {
      console.error("Error deleting client:", err);
    }
  };

  const getStageBadgeClass = (stage: string) => {
    const map: Record<string, string> = {
      lead: "badge-lead",
      contacted: "badge-contacted",
      proposal_sent: "badge-proposal",
      negotiation: "badge-negotiation",
      won: "badge-won",
      lost: "badge-lost",
    };
    return map[stage] || "badge-draft";
  };

  return (
    <>
      <div className="main-header">
        <h1>Clients</h1>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          + Add Client
        </button>
      </div>

      <div className="main-body">
        {clients.length === 0 ? (
          <div className="empty-state animate-fade-in">
            <div className="empty-state-icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4-4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 00-3-3.87" />
                <path d="M16 3.13a4 4 0 010 7.75" />
              </svg>
            </div>
            <h3>No clients yet</h3>
            <p>Add your first client to begin tracking your sales pipeline and generating invoices.</p>
            <button className="btn btn-primary" onClick={() => setShowModal(true)}>
              + Add Your First Client
            </button>
          </div>
        ) : (
          <div className="card animate-fade-in">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Company</th>
                  <th>Email</th>
                  <th>Type</th>
                  <th>Stage</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((client) => (
                  <tr key={client.id}>
                    <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>{client.name}</td>
                    <td>{client.company || "—"}</td>
                    <td>{client.email || "—"}</td>
                    <td>
                      <span className={`badge ${client.client_type === "international" ? "badge-sent" : "badge-contacted"}`}>
                        {client.client_type}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${getStageBadgeClass(client.pipeline_stage)}`}>
                        {client.pipeline_stage.replace("_", " ")}
                      </span>
                    </td>
                    <td>
                      <button className="btn btn-ghost" onClick={() => handleDelete(client.id)} style={{ fontSize: "0.8rem" }}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Client Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3 className="modal-title">Add New Client</h3>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">Full Name *</label>
                <input
                  className="form-input"
                  type="text"
                  required
                  placeholder="e.g. Rajesh Kumar"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input
                    className="form-input"
                    type="email"
                    placeholder="client@example.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Phone</label>
                  <input
                    className="form-input"
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Company</label>
                <input
                  className="form-input"
                  type="text"
                  placeholder="Company name"
                  value={formData.company}
                  onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                <div className="form-group">
                  <label className="form-label">Client Type</label>
                  <select
                    className="form-select"
                    value={formData.client_type}
                    onChange={(e) => setFormData({ ...formData, client_type: e.target.value })}
                  >
                    <option value="domestic">🇮🇳 Domestic (India)</option>
                    <option value="international">🌍 International</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Pipeline Stage</label>
                  <select
                    className="form-select"
                    value={formData.pipeline_stage}
                    onChange={(e) => setFormData({ ...formData, pipeline_stage: e.target.value })}
                  >
                    <option value="lead">Lead</option>
                    <option value="contacted">Contacted</option>
                    <option value="proposal_sent">Proposal Sent</option>
                    <option value="negotiation">Negotiation</option>
                    <option value="won">Won ✓</option>
                    <option value="lost">Lost ✗</option>
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Notes</label>
                <textarea
                  className="form-textarea"
                  placeholder="Any additional notes about this client..."
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Client
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
