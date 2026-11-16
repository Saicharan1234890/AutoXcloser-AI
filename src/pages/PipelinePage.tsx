/**
 * AutoXcloser — Sales Pipeline (Kanban Board)
 * Visual Kanban tracking leads from initial contact to signed client
 */

import React, { useEffect, useState } from "react";
import type { Client } from "../lib/api";

const PIPELINE_STAGES = [
  { id: "lead", label: "Leads", color: "#246BFF" },
  { id: "contacted", label: "Contacted", color: "#39D9FF" },
  { id: "proposal_sent", label: "Proposal Sent", color: "#762BFF" },
  { id: "negotiation", label: "Negotiation", color: "#F59E0B" },
  { id: "won", label: "Won ✓", color: "#22C55E" },
  { id: "lost", label: "Lost ✗", color: "#EF4444" },
];

export default function PipelinePage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);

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

  const moveClient = async (clientId: string, newStage: string) => {
    try {
      if (window.__TAURI_INTERNALS__) {
        const { updateClientStage } = await import("../lib/api");
        await updateClientStage(clientId, newStage);
        await loadClients();
      }
    } catch (err) {
      console.error("Error moving client:", err);
    }
  };

  const getClientsInStage = (stageId: string) =>
    clients.filter((c) => c.pipeline_stage === stageId);

  return (
    <>
      <div className="main-header">
        <h1>Sales Pipeline</h1>
        <span style={{
          fontSize: "0.8rem",
          color: "var(--text-muted)",
          padding: "6px 12px",
          background: "var(--bg-card)",
          borderRadius: "var(--radius-md)",
          border: "1px solid var(--border-subtle)"
        }}>
          {clients.length} total clients
        </span>
      </div>

      <div className="main-body" style={{ padding: "20px 24px" }}>
        <div className="pipeline-board animate-fade-in">
          {PIPELINE_STAGES.map((stage) => {
            const stageClients = getClientsInStage(stage.id);
            return (
              <div className="pipeline-column" key={stage.id}>
                <div className="pipeline-column-header">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: stage.color,
                    }} />
                    <span className="pipeline-column-title">{stage.label}</span>
                  </div>
                  <span className="pipeline-count">{stageClients.length}</span>
                </div>

                {stageClients.length === 0 ? (
                  <div style={{
                    padding: "24px 12px",
                    textAlign: "center",
                    color: "var(--text-muted)",
                    fontSize: "0.8rem",
                    borderRadius: "var(--radius-md)",
                    border: "1px dashed var(--border-subtle)",
                  }}>
                    No clients here
                  </div>
                ) : (
                  stageClients.map((client) => (
                    <div className="pipeline-card" key={client.id}>
                      <div className="pipeline-card-name">{client.name}</div>
                      <div className="pipeline-card-company">
                        {client.company || "No company"}
                      </div>
                      {client.email && (
                        <div style={{
                          fontSize: "0.75rem",
                          color: "var(--text-muted)",
                          marginTop: 4,
                        }}>
                          {client.email}
                        </div>
                      )}
                      <div style={{
                        marginTop: 8,
                        display: "flex",
                        gap: 4,
                        flexWrap: "wrap",
                      }}>
                        {PIPELINE_STAGES.filter((s) => s.id !== stage.id)
                          .slice(0, 3)
                          .map((s) => (
                            <button
                              key={s.id}
                              onClick={() => moveClient(client.id, s.id)}
                              style={{
                                fontSize: "0.65rem",
                                padding: "2px 8px",
                                borderRadius: 12,
                                border: `1px solid ${s.color}33`,
                                background: `${s.color}15`,
                                color: s.color,
                                cursor: "pointer",
                              }}
                            >
                              → {s.label}
                            </button>
                          ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
