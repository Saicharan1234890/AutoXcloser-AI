/**
 * AutoXcloser — Sales Pipeline (Interactive Kanban Board)
 * 
 * Features:
 * - Native Drag-and-Drop between stages
 * - Quick click card to open Client Profile Drawer
 * - Column value metrics and client count
 * - Search & Filter
 * - Quick lead capture modal
 */

import React, { useEffect, useRef, useState } from "react";
import type { Client, CreateClientRequest } from "../lib/api";
import ClientDetail from "../components/ClientDetail";

const PIPELINE_STAGES = [
  { id: "lead", label: "Leads", color: "#246BFF", hint: "New prospects & inquiries" },
  { id: "contacted", label: "Contacted", color: "#39D9FF", hint: "Initial discovery & outreach" },
  { id: "proposal_sent", label: "Proposal Sent", color: "#762BFF", hint: "SOW & quotation delivered" },
  { id: "negotiation", label: "Negotiation", color: "#F59E0B", hint: "Contract terms & closing" },
  { id: "won", label: "Won", color: "#22C55E", hint: "Signed client & active deal" },
  { id: "lost", label: "Lost", color: "#EF4444", hint: "Archived or cold opportunities" },
];

export default function PipelinePage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [draggedClientId, setDraggedClientId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const draggingClientIdRef = useRef<string | null>(null);
  const wasDraggingRef = useRef<boolean>(false);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const [newLead, setNewLead] = useState<CreateClientRequest>({
    name: "",
    company: "",
    email: "",
    phone: "",
    client_type: "domestic",
    pipeline_stage: "lead",
    notes: "",
  });

  useEffect(() => {
    loadClients();
  }, []);

  const loadClients = async () => {
    try {
      const { listClients } = await import("../lib/api");
      const data = await listClients();
      setClients(data);
    } catch (err) {
      console.error("Failed to load pipeline clients:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleStageChange = async (clientId: string, newStage: string) => {
    // Optimistic update for snappy DnD feel
    setClients((prev) =>
      prev.map((c) =>
        c.id === clientId ? { ...c, pipeline_stage: newStage as Client["pipeline_stage"] } : c
      )
    );
    try {
      const { updateClientStage } = await import("../lib/api");
      await updateClientStage(clientId, newStage);
      await loadClients();
    } catch (err) {
      console.error("Error moving client stage:", err);
      await loadClients();
    }
  };

  // Drag and Drop handlers
  const onDragStart = (e: React.DragEvent, clientId: string) => {
    draggingClientIdRef.current = clientId;
    wasDraggingRef.current = true;
    setDraggedClientId(clientId);
    e.dataTransfer.setData("text/plain", clientId);
    e.dataTransfer.effectAllowed = "move";
  };

  const onDragEnd = () => {
    draggingClientIdRef.current = null;
    setDraggedClientId(null);
    setDragOverStage(null);
    setTimeout(() => {
      wasDraggingRef.current = false;
    }, 120);
  };

  const onDragOver = (e: React.DragEvent, stageId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverStage !== stageId) {
      setDragOverStage(stageId);
    }
  };

  const onDragLeave = (e: React.DragEvent, stageId: string) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      if (dragOverStage === stageId) setDragOverStage(null);
    }
  };

  const onDrop = async (e: React.DragEvent, stageId: string) => {
    e.preventDefault();
    setDragOverStage(null);
    const clientId = e.dataTransfer.getData("text/plain") || draggingClientIdRef.current || draggedClientId;
    draggingClientIdRef.current = null;
    setDraggedClientId(null);
    if (clientId) {
      await handleStageChange(clientId, stageId);
    }
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { createClient } = await import("../lib/api");
      await createClient(newLead);
      await loadClients();
      setShowAddModal(false);
      setNewLead({
        name: "",
        company: "",
        email: "",
        phone: "",
        client_type: "domestic",
        pipeline_stage: "lead",
        notes: "",
      });
    } catch (err) {
      console.error("Error creating lead:", err);
    }
  };

  // Filter clients by search
  const filteredClients = clients.filter((c) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.company || "").toLowerCase().includes(q) ||
      (c.email || "").toLowerCase().includes(q)
    );
  });

  const wonCount = clients.filter((c) => c.pipeline_stage === "won").length;
  const activeCount = clients.filter(
    (c) => c.pipeline_stage !== "won" && c.pipeline_stage !== "lost"
  ).length;

  return (
    <>
      <div className="main-header">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h1>Sales Pipeline</h1>
          <span
            style={{
              fontSize: "0.8rem",
              color: "var(--accent-cyan-glow)",
              padding: "4px 10px",
              background: "rgba(57, 217, 255, 0.1)",
              borderRadius: "var(--radius-md)",
              border: "1px solid rgba(57, 217, 255, 0.2)",
            }}
          >
            {activeCount} Active In Flight · {wonCount} Closed Deals
          </span>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <input
            className="form-input"
            placeholder="🔍 Search cards..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ width: 200, padding: "8px 12px", fontSize: "0.85rem" }}
          />
          <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
            + Add Lead
          </button>
        </div>
      </div>

      <div className="main-body" style={{ padding: "20px 24px" }}>
        <div className="pipeline-board animate-fade-in">
          {PIPELINE_STAGES.map((stage) => {
            const stageClients = filteredClients.filter(
              (c) => c.pipeline_stage === stage.id
            );
            const isHovered = dragOverStage === stage.id;

            return (
              <div
                className="pipeline-column"
                key={stage.id}
                onDragOver={(e) => onDragOver(e, stage.id)}
                onDragLeave={(e) => onDragLeave(e, stage.id)}
                onDrop={(e) => onDrop(e, stage.id)}
                style={{
                  border: isHovered
                    ? `2px solid ${stage.color}`
                    : "1px solid var(--border-subtle)",
                  background: isHovered
                    ? "rgba(118, 43, 255, 0.08)"
                    : "var(--bg-card)",
                  transition: "all 0.15s ease",
                }}
              >
                {/* Column Header */}
                <div className="pipeline-column-header">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: "50%",
                        background: stage.color,
                        boxShadow: `0 0 8px ${stage.color}88`,
                      }}
                    />
                    <div>
                      <span className="pipeline-column-title">{stage.label}</span>
                    </div>
                  </div>
                  <span className="pipeline-count">{stageClients.length}</span>
                </div>

                <div
                  style={{
                    fontSize: "0.7rem",
                    color: "var(--text-muted)",
                    marginBottom: 12,
                    padding: "0 2px",
                  }}
                >
                  {stage.hint}
                </div>

                {/* Cards List */}
                {stageClients.length === 0 ? (
                  <div
                    style={{
                      padding: "32px 12px",
                      textAlign: "center",
                      color: "var(--text-muted)",
                      fontSize: "0.8rem",
                      borderRadius: "var(--radius-md)",
                      border: "1px dashed var(--border-subtle)",
                    }}
                  >
                    Drag leads here
                  </div>
                ) : (
                  stageClients.map((client) => (
                    <div
                      className="pipeline-card"
                      key={client.id}
                      draggable
                      onDragStart={(e) => onDragStart(e, client.id)}
                      onDragEnd={onDragEnd}
                      onClick={() => {
                        if (!wasDraggingRef.current) setSelectedClient(client);
                      }}
                      style={{
                        cursor: "grab",
                        opacity: draggedClientId === client.id ? 0.45 : 1,
                        borderLeft: `3px solid ${stage.color}`,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                        }}
                      >
                        <div className="pipeline-card-name">{client.name}</div>
                        <span
                          style={{
                            fontSize: "0.7rem",
                            padding: "1px 6px",
                            borderRadius: 6,
                            background:
                              client.client_type === "international"
                                ? "rgba(36, 107, 255, 0.2)"
                                : "rgba(34, 197, 94, 0.15)",
                            color:
                              client.client_type === "international"
                                ? "var(--accent-orbit-blue)"
                                : "var(--success)",
                          }}
                        >
                          {client.client_type === "international" ? "🌍 Intl" : "🇮🇳 Ind"}
                        </span>
                      </div>

                      <div className="pipeline-card-company">
                        {client.company || "Independent Client"}
                      </div>

                      {client.email && (
                        <div
                          style={{
                            fontSize: "0.75rem",
                            color: "var(--text-muted)",
                            marginTop: 4,
                          }}
                        >
                          {client.email}
                        </div>
                      )}

                      {/* Explicit Stage Selector */}
                      <div
                        style={{
                          marginTop: 10,
                          paddingTop: 8,
                          borderTop: "1px solid var(--border-subtle)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 6,
                        }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Stage:</span>
                        <select
                          className="form-select"
                          value={client.pipeline_stage}
                          onChange={(e) => handleStageChange(client.id, e.target.value)}
                          style={{
                            padding: "4px 8px",
                            fontSize: "0.74rem",
                            height: "auto",
                            flex: 1,
                          }}
                        >
                          {PIPELINE_STAGES.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Slide-out Client Detail Drawer */}
      {selectedClient && (
        <ClientDetail
          client={selectedClient}
          onClose={() => setSelectedClient(null)}
          onUpdate={() => {
            loadClients();
            setSelectedClient(null);
          }}
        />
      )}

      {/* Quick Add Lead Modal */}
      {showAddModal && (
        <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3 className="modal-title">Capture New Lead</h3>
            <form onSubmit={handleCreateLead}>
              <div className="form-group">
                <label className="form-label">Full Name *</label>
                <input
                  className="form-input"
                  required
                  placeholder="e.g. Vikram Malhotra"
                  value={newLead.name}
                  onChange={(e) => setNewLead({ ...newLead, name: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Company Name</label>
                <input
                  className="form-input"
                  placeholder="e.g. Acme AI Corp"
                  value={newLead.company || ""}
                  onChange={(e) =>
                    setNewLead({ ...newLead, company: e.target.value })
                  }
                />
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 12,
                }}
              >
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input
                    className="form-input"
                    type="email"
                    placeholder="vikram@acme.ai"
                    value={newLead.email || ""}
                    onChange={(e) =>
                      setNewLead({ ...newLead, email: e.target.value })
                    }
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Phone</label>
                  <input
                    className="form-input"
                    placeholder="+91 98765 00000"
                    value={newLead.phone || ""}
                    onChange={(e) =>
                      setNewLead({ ...newLead, phone: e.target.value })
                    }
                  />
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 12,
                }}
              >
                <div className="form-group">
                  <label className="form-label">Client Type</label>
                  <select
                    className="form-select"
                    value={newLead.client_type}
                    onChange={(e) =>
                      setNewLead({ ...newLead, client_type: e.target.value })
                    }
                  >
                    <option value="domestic">🇮🇳 Domestic (India 18% GST)</option>
                    <option value="international">🌍 International (0% LUT)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Initial Stage</label>
                  <select
                    className="form-select"
                    value={newLead.pipeline_stage}
                    onChange={(e) =>
                      setNewLead({ ...newLead, pipeline_stage: e.target.value })
                    }
                  >
                    <option value="lead">Lead</option>
                    <option value="contacted">Contacted</option>
                    <option value="proposal_sent">Proposal Sent</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Lead Notes / Requirements</label>
                <textarea
                  className="form-textarea"
                  placeholder="Key deliverables, budget discussion, closing notes..."
                  value={newLead.notes || ""}
                  onChange={(e) =>
                    setNewLead({ ...newLead, notes: e.target.value })
                  }
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Add to Pipeline
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
