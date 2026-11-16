/**
 * AutoXcloser — Dashboard Page
 * Shows key metrics: total clients, invoices, revenue, pending payments
 */

import React, { useEffect, useState } from "react";
import type { DashboardStats } from "../lib/api";

// Mock data for development (before Tauri backend is compiled)
const mockStats: DashboardStats = {
  total_clients: 0,
  total_invoices: 0,
  total_revenue: 0,
  pending_amount: 0,
  clients_by_stage: [],
};

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats>(mockStats);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    try {
      // Try Tauri IPC first, fall back to mock data
      if (window.__TAURI_INTERNALS__) {
        const { getDashboardStats } = await import("../lib/api");
        const data = await getDashboardStats();
        setStats(data);
      }
    } catch (err) {
      console.log("Running in browser mode (no Tauri backend)");
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 0,
    }).format(amount);
  };

  return (
    <>
      <div className="main-header">
        <h1>Dashboard</h1>
        <div className="flex gap-2">
          <span style={{ 
            fontSize: "0.8rem", 
            color: "var(--text-muted)",
            padding: "6px 12px",
            background: "var(--bg-card)",
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--border-subtle)"
          }}>
            🔒 Offline · Data Secure
          </span>
        </div>
      </div>

      <div className="main-body">
        {/* Welcome Banner */}
        <div className="card animate-fade-in" style={{ 
          marginBottom: 28,
          background: "linear-gradient(135deg, rgba(36, 107, 255, 0.08) 0%, rgba(118, 43, 255, 0.08) 50%, rgba(213, 43, 255, 0.05) 100%)",
          borderColor: "rgba(118, 43, 255, 0.2)"
        }}>
          <h2 style={{ marginBottom: 8 }}>Welcome to AutoXcloser</h2>
          <p style={{ fontSize: "0.95rem", maxWidth: 600 }}>
            Your Agentic AI CRM + Tally-Style Accounting suite. All data is stored
            locally on your machine — fully offline, fully secure, DPDP Act 2023 compliant.
          </p>
        </div>

        {/* Stats Grid */}
        <div className="stats-grid animate-fade-in" style={{ animationDelay: "0.1s" }}>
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
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
            </div>
            <div className="stat-card-label">Total Invoices</div>
            <div className="stat-card-value">{stats.total_invoices}</div>
          </div>

          <div className="stat-card">
            <div className="stat-card-icon green">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="12" y1="1" x2="12" y2="23" />
                <path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" />
              </svg>
            </div>
            <div className="stat-card-label">Total Revenue</div>
            <div className="stat-card-value">{formatCurrency(stats.total_revenue)}</div>
          </div>

          <div className="stat-card">
            <div className="stat-card-icon amber">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>
            <div className="stat-card-label">Pending Amount</div>
            <div className="stat-card-value">{formatCurrency(stats.pending_amount)}</div>
          </div>
        </div>

        {/* Quick Actions + Pipeline Summary */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
          <div className="card animate-fade-in" style={{ animationDelay: "0.2s" }}>
            <div className="card-header">
              <div className="card-title">Quick Actions</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <button className="btn btn-primary" style={{ justifyContent: "center" }}>
                + Add New Client
              </button>
              <button className="btn btn-secondary" style={{ justifyContent: "center" }}>
                + Create Invoice
              </button>
            </div>
          </div>

          <div className="card animate-fade-in" style={{ animationDelay: "0.3s" }}>
            <div className="card-header">
              <div className="card-title">Pipeline Summary</div>
            </div>
            {stats.clients_by_stage.length === 0 ? (
              <p style={{ fontSize: "0.85rem", textAlign: "center", padding: "20px 0" }}>
                No clients in pipeline yet. Add your first client to get started!
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {stats.clients_by_stage.map((s) => (
                  <div key={s.stage} style={{ 
                    display: "flex", 
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "6px 0"
                  }}>
                    <span className={`badge badge-${s.stage}`}>
                      {s.stage.replace("_", " ").toUpperCase()}
                    </span>
                    <span style={{ fontWeight: 600, fontFamily: "var(--font-heading)" }}>
                      {s.count}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* System Info */}
        <div className="card animate-fade-in" style={{ marginTop: 20, animationDelay: "0.4s" }}>
          <div className="card-header">
            <div className="card-title">System Information</div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
            <div>
              <div className="stat-card-label">Framework</div>
              <div style={{ fontSize: "0.9rem", fontWeight: 500 }}>Tauri v2 (Rust)</div>
            </div>
            <div>
              <div className="stat-card-label">Database</div>
              <div style={{ fontSize: "0.9rem", fontWeight: 500 }}>SQLite (Local)</div>
            </div>
            <div>
              <div className="stat-card-label">Data Privacy</div>
              <div style={{ fontSize: "0.9rem", fontWeight: 500 }}>DPDP Act 2023 ✓</div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
