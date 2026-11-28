/**
 * AutoXcloser — Dashboard (Phase 2 Hub)
 * 
 * Provides an executive overview:
 * - Real-time client count, pipeline velocity, revenue, and pending amounts
 * - Quick actions to jump straight into sales pipeline or projects
 * - Recent client activity and active client milestones
 */

import React, { useEffect, useState } from "react";
import type { DashboardStats, Client, Project } from "../lib/api";
import { getCompanyProfile, formatCompanyMoney, type CompanyProfile } from "../lib/companyStore";

interface DashboardProps {
  onNavigate?: (view: string) => void;
}

const mockStats: DashboardStats = {
  total_clients: 0,
  total_invoices: 0,
  total_revenue: 0,
  pending_amount: 0,
  clients_by_stage: [],
};

export default function Dashboard({ onNavigate }: DashboardProps) {
  const [company, setCompany] = useState<CompanyProfile>(getCompanyProfile());
  const [stats, setStats] = useState<DashboardStats>(mockStats);
  const [recentClients, setRecentClients] = useState<Client[]>([]);
  const [activeProjects, setActiveProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const syncCompany = () => setCompany(getCompanyProfile());
    window.addEventListener("axc:company-changed", syncCompany);
    loadAll();
    return () => window.removeEventListener("axc:company-changed", syncCompany);
  }, []);

  const loadAll = async () => {
    try {
      const { getDashboardStats, listClients, listProjects } = await import("../lib/api");
      const [s, c, p] = await Promise.all([
        getDashboardStats(),
        listClients(),
        listProjects(),
      ]);
      setStats(s);
      setRecentClients(c.slice(0, 5));
      setActiveProjects(p.filter((proj) => proj.status !== "completed").slice(0, 4));
    } catch (err) {
      console.error("Dashboard load error:", err);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => formatCompanyMoney(amount, company);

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
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h1>Dashboard</h1>
          <span
            style={{
              fontSize: "0.75rem",
              background: "rgba(118, 43, 255, 0.15)",
              color: "var(--accent-neon-magenta)",
              padding: "4px 10px",
              borderRadius: "var(--radius-md)",
              border: "1px solid rgba(118, 43, 255, 0.3)",
              fontWeight: 600,
            }}
          >
            v0.6.1 · {company.agencyName}
          </span>
        </div>

        <div className="flex gap-2">
          <span
            style={{
              fontSize: "0.8rem",
              color: "var(--text-muted)",
              padding: "6px 12px",
              background: "var(--bg-card)",
              borderRadius: "var(--radius-md)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            🔒 Offline · DPDP Act 2023 Compliant
          </span>
        </div>
      </div>

      <div className="main-body">
        {/* Welcome Hero Card */}
        <div
          className="card animate-fade-in"
          style={{
            marginBottom: 28,
            background:
              "linear-gradient(135deg, rgba(36, 107, 255, 0.12) 0%, rgba(118, 43, 255, 0.14) 50%, rgba(213, 43, 255, 0.08) 100%)",
            borderColor: "rgba(118, 43, 255, 0.25)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 20,
          }}
        >
          <div>
            <h2 style={{ marginBottom: 6, fontSize: "1.4rem" }}>
              AutoXcloser AI Suite
            </h2>
            <p style={{ fontSize: "0.95rem", maxWidth: 620, color: "var(--text-secondary)" }}>
              <strong style={{ color: "var(--text-primary)" }}>Smart AI. Bigger Closers.</strong> Manage
              your agency pipeline, client profiles, and active deliverables with full offline privacy.
            </p>
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <button
              className="btn btn-primary"
              onClick={() => onNavigate && onNavigate("pipeline")}
            >
              Open Sales Pipeline →
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => onNavigate && onNavigate("clients")}
            >
              Manage Clients
            </button>
          </div>
        </div>

        {/* Top Metrics Cards */}
        <div className="stats-grid animate-fade-in" style={{ animationDelay: "0.08s" }}>
          <div className="stat-card">
            <div className="stat-card-icon purple">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4-4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 00-3-3.87" />
                <path d="M16 3.13a4 4 0 010 7.75" />
              </svg>
            </div>
            <div className="stat-card-label">Total Clients</div>
            <div className="stat-card-value">{stats.total_clients}</div>
          </div>

          <div className="stat-card">
            <div className="stat-card-icon blue">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z" />
              </svg>
            </div>
            <div className="stat-card-label">Active Projects</div>
            <div className="stat-card-value">{activeProjects.length}</div>
          </div>

          <div className="stat-card">
            <div className="stat-card-icon green">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="12" y1="1" x2="12" y2="23" />
                <path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" />
              </svg>
            </div>
            <div className="stat-card-label">Realized Revenue</div>
            <div className="stat-card-value">{formatCurrency(stats.total_revenue)}</div>
          </div>

          <div className="stat-card">
            <div className="stat-card-icon amber">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>
            <div className="stat-card-label">Outstanding Invoices</div>
            <div className="stat-card-value">{formatCurrency(stats.pending_amount)}</div>
          </div>
        </div>

        {/* 2-Column Section: Pipeline Health & Active Projects */}
        <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr", gap: 20, marginBottom: 28 }}>
          {/* Pipeline Funnel */}
          <div className="card animate-fade-in" style={{ animationDelay: "0.15s" }}>
            <div className="card-header">
              <div className="card-title">Pipeline Conversion Velocity</div>
              <button
                className="btn btn-ghost"
                onClick={() => onNavigate && onNavigate("pipeline")}
                style={{ fontSize: "0.8rem", padding: "4px 8px" }}
              >
                View Kanban →
              </button>
            </div>

            {stats.clients_by_stage.length === 0 ? (
              <p style={{ fontSize: "0.85rem", textAlign: "center", padding: "24px 0" }}>
                No deals tracked in pipeline yet.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {stats.clients_by_stage.map((s) => (
                  <div key={s.stage}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "0.8rem",
                        marginBottom: 4,
                      }}
                    >
                      <span className={`badge ${getStageBadgeClass(s.stage)}`}>
                        {s.stage.replace("_", " ").toUpperCase()}
                      </span>
                      <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                        {s.count} {s.count === 1 ? "lead" : "leads"}
                      </span>
                    </div>
                    {/* Mini progress bar */}
                    <div
                      style={{
                        height: 6,
                        borderRadius: 3,
                        background: "rgba(255, 255, 255, 0.05)",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          height: "100%",
                          width: `${Math.min(100, (s.count / Math.max(1, stats.total_clients)) * 100)}%`,
                          background: "var(--gradient-primary)",
                          borderRadius: 3,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Active Projects Quick View */}
          <div className="card animate-fade-in" style={{ animationDelay: "0.2s" }}>
            <div className="card-header">
              <div className="card-title">Active Projects in Delivery</div>
              <button
                className="btn btn-ghost"
                onClick={() => onNavigate && onNavigate("projects")}
                style={{ fontSize: "0.8rem", padding: "4px 8px" }}
              >
                All Projects →
              </button>
            </div>

            {activeProjects.length === 0 ? (
              <p style={{ fontSize: "0.85rem", textAlign: "center", padding: "24px 0" }}>
                No active projects right now.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {activeProjects.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      padding: "10px 14px",
                      borderRadius: "var(--radius-md)",
                      background: "rgba(255, 255, 255, 0.02)",
                      border: "1px solid var(--border-subtle)",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: "0.875rem" }}>{p.title}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                        Deadline: {p.deadline || "Flexible"}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: "0.75rem",
                        padding: "2px 8px",
                        borderRadius: 10,
                        background:
                          p.status === "in_progress"
                            ? "rgba(57, 217, 255, 0.15)"
                            : "rgba(118, 43, 255, 0.15)",
                        color:
                          p.status === "in_progress"
                            ? "var(--accent-cyan-glow)"
                            : "var(--accent-electric-violet)",
                      }}
                    >
                      {p.status.replace("_", " ")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Recent Client Leads */}
        <div className="card animate-fade-in" style={{ animationDelay: "0.25s" }}>
          <div className="card-header">
            <div className="card-title">Recent Clients & Inquiries</div>
            <button
              className="btn btn-secondary"
              onClick={() => onNavigate && onNavigate("clients")}
              style={{ fontSize: "0.8rem", padding: "6px 12px" }}
            >
              Open Full Directory →
            </button>
          </div>

          <table className="data-table">
            <thead>
              <tr>
                <th>Client Name</th>
                <th>Company</th>
                <th>Origin</th>
                <th>Pipeline Stage</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {recentClients.map((client) => (
                <tr key={client.id}>
                  <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                    {client.name}
                  </td>
                  <td>{client.company || "—"}</td>
                  <td>
                    <span
                      className={`badge ${
                        client.client_type === "international"
                          ? "badge-sent"
                          : "badge-contacted"
                      }`}
                    >
                      {client.client_type === "international"
                        ? "🌍 International"
                        : "🇮🇳 Domestic"}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${getStageBadgeClass(client.pipeline_stage)}`}>
                      {client.pipeline_stage.replace("_", " ")}
                    </span>
                  </td>
                  <td style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    {new Date(client.created_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
