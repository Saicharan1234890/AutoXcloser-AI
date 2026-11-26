/**
 * AutoXcloser — Sidebar Navigation Component
 * Displays active synced Company Logo/Identity, organized feature sections,
 * and 3-mode Appearance Switcher (Light, Dark, System Default).
 */

import React, { useEffect, useState } from "react";
import { getCompanyProfile, type CompanyProfile } from "../lib/companyStore";
import { getThemeMode, setThemeMode, type ThemeMode } from "../lib/themeStore";

interface SidebarProps {
  activePage: string;
  onNavigate: (page: string) => void;
}

const navItems = [
  {
    section: "CRM & Operations",
    items: [
      { id: "dashboard", label: "Dashboard", icon: "dashboard" },
      { id: "company", label: "Company Details", icon: "company" },
      { id: "clients", label: "Clients", icon: "clients" },
      { id: "pipeline", label: "Sales Pipeline", icon: "pipeline" },
      { id: "projects", label: "Projects", icon: "projects" },
    ],
  },
  {
    section: "Finance & Accounting",
    items: [
      { id: "invoices", label: "Invoices & Billing", icon: "invoices" },
      { id: "accounting", label: "TallyPrime Accounting", icon: "accounting" },
      { id: "payments", label: "Payment Gateways", icon: "payments" },
      { id: "gdrive-sync", label: "Google Drive Sync", icon: "gdrive" },
    ],
  },
  {
    section: "Intelligence & Automation",
    items: [
      { id: "ai-agents", label: "Autonomous AI Agents", icon: "ai" },
      { id: "ai-providers", label: "Model Providers", icon: "providers" },
      { id: "mcp-bots", label: "MCP External Bots", icon: "mcp" },
    ],
  },
];

function NavIcon({ name }: { name: string }) {
  switch (name) {
    case "dashboard":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
        </svg>
      );
    case "company":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 21h18" />
          <path d="M5 21V7l8-4v18" />
          <path d="M19 21V11l-6-4" />
          <path d="M9 9h.01M9 13h.01M9 17h.01" />
        </svg>
      );
    case "clients":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "pipeline":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
        </svg>
      );
    case "projects":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
        </svg>
      );
    case "invoices":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
        </svg>
      );
    case "accounting":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="1" x2="12" y2="23" />
          <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </svg>
      );
    case "ai":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2L14.8 8.5L21 9.5L16.2 14L17.5 20.5L12 17.2L6.5 20.5L7.8 14L3 9.5L9.2 8.5L12 2Z" />
        </svg>
      );
    case "providers":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="4" width="16" height="16" rx="2" />
          <rect x="9" y="9" width="6" height="6" />
          <line x1="9" y1="1" x2="9" y2="4" />
          <line x1="15" y1="1" x2="15" y2="4" />
          <line x1="9" y1="20" x2="9" y2="23" />
          <line x1="15" y1="20" x2="15" y2="23" />
        </svg>
      );
    case "mcp":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33" />
          <path d="M4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06" />
        </svg>
      );
    case "payments":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
          <line x1="1" y1="10" x2="23" y2="10" />
        </svg>
      );
    case "gdrive":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
        </svg>
      );
    default:
      return null;
  }
}

export default function Sidebar({ activePage, onNavigate }: SidebarProps) {
  const [company, setCompany] = useState<CompanyProfile>(getCompanyProfile());
  const [themeMode, setModeState] = useState<ThemeMode>(getThemeMode());

  useEffect(() => {
    const syncCompany = () => setCompany(getCompanyProfile());
    window.addEventListener("axc:company-changed", syncCompany);
    return () => window.removeEventListener("axc:company-changed", syncCompany);
  }, []);

  const handleThemeSelect = (mode: ThemeMode) => {
    setModeState(mode);
    setThemeMode(mode);
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <div className="sidebar-logo" onClick={() => onNavigate("company")} style={{ cursor: "pointer" }} title="Manage Companies">
          <img
            src={company.logoUrl || "/logo.png"}
            alt={company.agencyName}
            style={{
              width: 38,
              height: 38,
              borderRadius: "var(--radius-md)",
              objectFit: "contain",
              background: "var(--bg-card)",
              padding: 2,
              flexShrink: 0,
            }}
          />
          <div style={{ minWidth: 0 }}>
            <div className="sidebar-logo-text" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {company.agencyName || "AutoXcloser"}
            </div>
            <div className="sidebar-logo-tagline">
              FY {company.financialYearFrom?.slice(0, 4) || "2026"} · {company.formalCurrencyName || "INR"}
            </div>
          </div>
        </div>
      </div>

      <nav className="sidebar-nav">
        {navItems.map((group) => (
          <div key={group.section}>
            <div className="sidebar-section-label">{group.section}</div>
            {group.items.map((item) => (
              <button
                key={item.id}
                className={`sidebar-item ${activePage === item.id ? "active" : ""}`}
                onClick={() => onNavigate(item.id)}
              >
                <NavIcon name={item.icon} />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        ))}
      </nav>

      {/* Bottom Appearance Theme Switcher + Version */}
      <div className="sidebar-footer">
        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: "0.68rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)", marginBottom: 6 }}>
            Appearance Theme
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4, background: "var(--bg-input)", padding: 3, borderRadius: 8, border: "1px solid var(--border-subtle)" }}>
            {(
              [
                { id: "light", label: "Light" },
                { id: "dark", label: "Dark" },
                { id: "system", label: "System" },
              ] as Array<{ id: ThemeMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleThemeSelect(opt.id)}
                style={{
                  border: "none",
                  borderRadius: 6,
                  padding: "5px 4px",
                  fontSize: "0.72rem",
                  fontWeight: themeMode === opt.id ? 700 : 500,
                  cursor: "pointer",
                  background: themeMode === opt.id ? "var(--accent-electric-violet)" : "transparent",
                  color: themeMode === opt.id ? "#FFFFFF" : "var(--text-secondary)",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="sidebar-version">
          AutoXcloser AI v0.6.0
          <br />
          <span style={{ color: "var(--accent-cyan-glow)", fontSize: "0.68rem" }}>
            Local SQLite · TallyPrime Ready
          </span>
        </div>
      </div>
    </aside>
  );
}
