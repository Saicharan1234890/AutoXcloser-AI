/**
 * AutoXcloser — Projects Page
 * Kanban board for project management with budget and deadline tracking
 */

import React, { useEffect, useState } from "react";
import type { Project, Client, CreateProjectRequest } from "../lib/api";

const PROJECT_STAGES = [
  { id: "planning", label: "Planning", color: "#246BFF" },
  { id: "in_progress", label: "In Progress", color: "#39D9FF" },
  { id: "review", label: "Review", color: "#762BFF" },
  { id: "completed", label: "Completed", color: "#22C55E" },
  { id: "on_hold", label: "On Hold", color: "#F59E0B" },
];

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [draggedProjectId, setDraggedProjectId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const [formData, setFormData] = useState<CreateProjectRequest>({
    client_id: "",
    title: "",
    description: "",
    budget: 0,
    currency: "INR",
    start_date: "",
    deadline: "",
  });

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const { listProjects, listClients } = await import("../lib/api");
      const [p, c] = await Promise.all([listProjects(), listClients()]);
      setProjects(p);
      setClients(c);
    } catch (err) {
      console.error("Failed to load projects:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { createProject } = await import("../lib/api");
      await createProject(formData);
      await loadData();
      setShowModal(false);
      setFormData({ client_id: "", title: "", description: "", budget: 0, currency: "INR", start_date: "", deadline: "" });
    } catch (err) {
      console.error("Error creating project:", err);
    }
  };

  const moveProject = async (id: string, newStatus: string) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: newStatus as Project["status"] } : p))
    );
    try {
      const { updateProjectStatus } = await import("../lib/api");
      await updateProjectStatus(id, newStatus);
      await loadData();
    } catch (err) {
      console.error("Error updating project:", err);
      await loadData();
    }
  };

  const deleteProjectHandler = async (id: string) => {
    if (!confirm("Delete this project?")) return;
    try {
      const { deleteProject } = await import("../lib/api");
      await deleteProject(id);
      await loadData();
    } catch (err) {
      console.error("Error:", err);
    }
  };

  const onDragStart = (e: React.DragEvent, projectId: string) => {
    setDraggedProjectId(projectId);
    e.dataTransfer.setData("text/plain", projectId);
    e.dataTransfer.effectAllowed = "move";
  };

  const onDragEnd = () => {
    setDraggedProjectId(null);
    setDragOverStage(null);
  };

  const onDragOver = (e: React.DragEvent, stageId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverStage !== stageId) {
      setDragOverStage(stageId);
    }
  };

  const onDrop = async (e: React.DragEvent, stageId: string) => {
    e.preventDefault();
    setDragOverStage(null);
    const projectId = e.dataTransfer.getData("text/plain") || draggedProjectId;
    if (projectId) {
      await moveProject(projectId, stageId);
    }
    setDraggedProjectId(null);
  };

  const getClientName = (clientId: string) =>
    clients.find((c) => c.id === clientId)?.name || "Unknown";

  const formatCurrency = (amount: number, currency: string = "INR") => {
    const locale = currency === "INR" ? "en-IN" : "en-US";
    return new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: 0 }).format(amount);
  };

  const getDaysUntilDeadline = (deadline: string | null) => {
    if (!deadline) return null;
    const days = Math.ceil((new Date(deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    return days;
  };

  return (
    <>
      <div className="main-header">
        <h1>Projects</h1>
        <div className="flex gap-2">
          <span style={{
            fontSize: "0.8rem", color: "var(--text-muted)", padding: "6px 12px",
            background: "var(--bg-card)", borderRadius: "var(--radius-md)",
            border: "1px solid var(--border-subtle)",
          }}>
            {projects.length} projects
          </span>
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ New Project</button>
        </div>
      </div>

      <div className="main-body" style={{ padding: "20px 24px" }}>
        <div className="pipeline-board animate-fade-in">
          {PROJECT_STAGES.map((stage) => {
            const stageProjects = projects.filter((p) => p.status === stage.id);
            const stageBudget = stageProjects.reduce((sum, p) => sum + p.budget, 0);
            const isHovered = dragOverStage === stage.id;
            return (
              <div
                className="pipeline-column"
                key={stage.id}
                onDragOver={(e) => onDragOver(e, stage.id)}
                onDragLeave={(e) => e.preventDefault()}
                onDrop={(e) => onDrop(e, stage.id)}
                style={{
                  border: isHovered ? `1px solid ${stage.color}` : "1px solid var(--border-subtle)",
                  background: isHovered ? "rgba(118, 43, 255, 0.08)" : "var(--bg-card)",
                  transition: "all 0.15s ease",
                }}
              >
                <div className="pipeline-column-header">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ width: 8, height: 8, borderRadius: "50%", background: stage.color }} />
                    <span className="pipeline-column-title">{stage.label}</span>
                  </div>
                  <span className="pipeline-count">{stageProjects.length}</span>
                </div>
                {stageBudget > 0 && (
                  <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginBottom: 10, padding: "0 4px" }}>
                    Budget: {formatCurrency(stageBudget)}
                  </div>
                )}

                {stageProjects.length === 0 ? (
                  <div style={{
                    padding: "24px 12px", textAlign: "center", color: "var(--text-muted)",
                    fontSize: "0.8rem", borderRadius: "var(--radius-md)",
                    border: "1px dashed var(--border-subtle)",
                  }}>
                    No projects
                  </div>
                ) : (
                  stageProjects.map((project) => {
                    const daysLeft = getDaysUntilDeadline(project.deadline);
                    return (
                      <div
                        className="pipeline-card"
                        key={project.id}
                        draggable
                        onDragStart={(e) => onDragStart(e, project.id)}
                        onDragEnd={onDragEnd}
                        style={{
                          cursor: "grab",
                          opacity: draggedProjectId === project.id ? 0.45 : 1,
                          borderLeft: `3px solid ${stage.color}`,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                          <div className="pipeline-card-name">{project.title}</div>
                          <button
                            onClick={() => deleteProjectHandler(project.id)}
                            style={{
                              background: "none", border: "none", color: "var(--text-muted)",
                              cursor: "pointer", fontSize: "0.75rem", padding: "2px 4px",
                            }}
                          >✕</button>
                        </div>
                        <div className="pipeline-card-company">{getClientName(project.client_id)}</div>
                        {project.description && (
                          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 4, lineHeight: 1.4 }}>
                            {project.description.length > 80 ? project.description.slice(0, 80) + "..." : project.description}
                          </div>
                        )}
                        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: "0.7rem" }}>
                          {project.budget > 0 && (
                            <span style={{ color: "var(--accent-cyan-glow)" }}>
                              {formatCurrency(project.budget, project.currency)}
                            </span>
                          )}
                          {daysLeft !== null && (
                            <span style={{ color: daysLeft < 0 ? "var(--error)" : daysLeft <= 7 ? "var(--warning)" : "var(--text-muted)" }}>
                              {daysLeft < 0 ? `${Math.abs(daysLeft)}d overdue` : daysLeft === 0 ? "Due today" : `${daysLeft}d left`}
                            </span>
                          )}
                        </div>
                        <div style={{ marginTop: 8, display: "flex", gap: 4, flexWrap: "wrap" }}>
                          {PROJECT_STAGES.filter((s) => s.id !== stage.id).slice(0, 3).map((s) => (
                            <button
                              key={s.id}
                              onClick={() => moveProject(project.id, s.id)}
                              style={{
                                fontSize: "0.6rem", padding: "2px 7px", borderRadius: 10,
                                border: `1px solid ${s.color}33`, background: `${s.color}15`,
                                color: s.color, cursor: "pointer",
                              }}
                            >→ {s.label}</button>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* New Project Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3 className="modal-title">New Project</h3>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">Client *</label>
                <select className="form-select" required value={formData.client_id} onChange={(e) => setFormData({ ...formData, client_id: e.target.value })}>
                  <option value="">Select client...</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Project Title *</label>
                <input className="form-input" required placeholder="e.g. Website Redesign" value={formData.title} onChange={(e) => setFormData({ ...formData, title: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Description</label>
                <textarea className="form-textarea" placeholder="Project scope and deliverables..." value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Budget</label>
                  <input className="form-input" type="number" min="0" value={formData.budget} onChange={(e) => setFormData({ ...formData, budget: parseFloat(e.target.value) || 0 })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Currency</label>
                  <select className="form-select" value={formData.currency} onChange={(e) => setFormData({ ...formData, currency: e.target.value })}>
                    <option value="INR">₹ INR</option>
                    <option value="USD">$ USD</option>
                    <option value="EUR">€ EUR</option>
                    <option value="GBP">£ GBP</option>
                  </select>
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Start Date</label>
                  <input className="form-input" type="date" value={formData.start_date} onChange={(e) => setFormData({ ...formData, start_date: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Deadline</label>
                  <input className="form-input" type="date" value={formData.deadline} onChange={(e) => setFormData({ ...formData, deadline: e.target.value })} />
                </div>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Create Project</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
