/**
 * AutoXcloser — Smart Documents & Contract Engine (Phase 3)
 * 
 * Features:
 * - 11 Battle-tested Legal, Proposal & Invoicing Templates
 * - Complete "How to Use" Step-by-Step Guides + Pro Closing Tips
 * - Pre-fill from CRM Clients with 1 click
 * - Auto-branding with user's uploaded logo & agency credentials
 * - Copy Markdown, Download, and High-Resolution PDF Print engine
 */

import React, { useEffect, useState } from "react";
import {
  DOCUMENT_TEMPLATES,
  type DocumentTemplate,
} from "../lib/templates";
import {
  getCompanyProfile,
  type CompanyProfile,
} from "../lib/companyStore";
import type { Client } from "../lib/api";
import BrandSettingsModal from "../components/BrandSettingsModal";

export default function DocumentsPage() {
  const [templates] = useState<DocumentTemplate[]>(DOCUMENT_TEMPLATES);
  const [selectedTemplate, setSelectedTemplate] = useState<DocumentTemplate | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [company, setCompany] = useState<CompanyProfile>(getCompanyProfile());
  const [showBrandModal, setShowBrandModal] = useState(false);
  const [filterCategory, setFilterCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [formValues, setFormValues] = useState<Record<string, any>>({});
  const [generatedDoc, setGeneratedDoc] = useState<string>("");
  const [copiedToast, setCopiedToast] = useState(false);
  const [showTipsModal, setShowTipsModal] = useState<DocumentTemplate | null>(null);

  useEffect(() => {
    loadClientsData();
  }, []);

  const loadClientsData = async () => {
    try {
      const { listClients } = await import("../lib/api");
      const data = await listClients();
      setClients(data);
    } catch (err) {
      console.error("Failed to load clients for documents:", err);
    }
  };

  // When a template is selected, initialize form values
  const handleSelectTemplate = (tmpl: DocumentTemplate) => {
    setSelectedTemplate(tmpl);
    const initialValues: Record<string, any> = {};
    tmpl.fields.forEach((f) => {
      initialValues[f.id] = f.defaultValue;
    });
    setFormValues(initialValues);

    const client = clients.find((c) => c.id === selectedClientId) || null;
    setGeneratedDoc(tmpl.generate(initialValues, company, client));
  };

  // When form values or selected client change, re-generate document
  const handleFieldChange = (fieldId: string, value: any) => {
    const updated = { ...formValues, [fieldId]: value };
    setFormValues(updated);
    if (selectedTemplate) {
      const client = clients.find((c) => c.id === selectedClientId) || null;
      setGeneratedDoc(selectedTemplate.generate(updated, company, client));
    }
  };

  const handleClientSelect = (clientId: string) => {
    setSelectedClientId(clientId);
    if (selectedTemplate) {
      const client = clients.find((c) => c.id === clientId) || null;
      setGeneratedDoc(selectedTemplate.generate(formValues, company, client));
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(generatedDoc);
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    const blob = new Blob([generatedDoc], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${selectedTemplate?.id || "document"}_${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const categories = ["All", "Contracts & Legal", "Proposals & Quotes", "Invoicing & Tax", "Operations & Onboarding"];

  const filteredTemplates = templates.filter((t) => {
    const matchesCat = filterCategory === "All" || t.category === filterCategory;
    const matchesQuery = !searchQuery ||
      t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.badge.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesQuery;
  });

  return (
    <>
      {/* Header */}
      <div className="main-header no-print">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h1>Smart Document & Template Engine</h1>
          <span
            style={{
              fontSize: "0.75rem",
              background: "rgba(36, 107, 255, 0.15)",
              color: "var(--accent-orbit-blue)",
              padding: "4px 10px",
              borderRadius: "var(--radius-md)",
              border: "1px solid rgba(36, 107, 255, 0.3)",
              fontWeight: 600,
            }}
          >
            {templates.length} Battle-Tested Templates
          </span>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <button className="btn btn-secondary" onClick={() => setShowBrandModal(true)}>
            🏢 Agency Brand Kit ({company.agencyName.slice(0, 18)}...)
          </button>
        </div>
      </div>

      <div className="main-body">
        {/* TEMPLATE GALLERY VIEW */}
        {!selectedTemplate ? (
          <div className="animate-fade-in no-print">
            {/* Filter & Search Bar */}
            <div style={{ display: "flex", gap: 12, marginBottom: 24, flexWrap: "wrap", alignItems: "center" }}>
              <div style={{ flex: 1, minWidth: 240 }}>
                <input
                  className="form-input"
                  placeholder="🔍 Search templates (e.g. Contract, LUT, Quotation, Onboarding)..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ background: "var(--bg-card)" }}
                />
              </div>

              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    className={`btn ${filterCategory === cat ? "btn-primary" : "btn-secondary"}`}
                    onClick={() => setFilterCategory(cat)}
                    style={{ fontSize: "0.8rem", padding: "8px 14px" }}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Template Cards Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: 20 }}>
              {filteredTemplates.map((tmpl) => (
                <div
                  className="card"
                  key={tmpl.id}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    padding: 24,
                    position: "relative",
                  }}
                >
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                      <span
                        style={{
                          fontSize: "0.7rem",
                          fontWeight: 600,
                          padding: "3px 8px",
                          borderRadius: 6,
                          background: "rgba(118, 43, 255, 0.15)",
                          color: "var(--accent-neon-magenta)",
                          border: "1px solid rgba(118, 43, 255, 0.25)",
                        }}
                      >
                        {tmpl.badge}
                      </span>
                      <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                        {tmpl.category}
                      </span>
                    </div>

                    <h3 style={{ fontSize: "1.1rem", marginBottom: 8, color: "var(--text-primary)" }}>
                      {tmpl.title}
                    </h3>
                    <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", lineHeight: 1.5, marginBottom: 16 }}>
                      {tmpl.description}
                    </p>
                  </div>

                  <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 16, display: "flex", gap: 8 }}>
                    <button
                      className="btn btn-primary"
                      onClick={() => handleSelectTemplate(tmpl)}
                      style={{ flex: 1, justifyContent: "center", fontSize: "0.85rem" }}
                    >
                      ⚡ Use Template
                    </button>
                    <button
                      className="btn btn-secondary"
                      onClick={() => setShowTipsModal(tmpl)}
                      style={{ fontSize: "0.8rem", padding: "8px 12px" }}
                      title="View Guide & Closing Tips"
                    >
                      💡 Tips
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* TEMPLATE GENERATOR & PREVIEW SPLIT VIEW */
          <div className="animate-fade-in">
            {/* Top Back & Action Bar */}
            <div
              className="no-print"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 20,
                paddingBottom: 16,
                borderBottom: "1px solid var(--border-subtle)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <button
                  className="btn btn-secondary"
                  onClick={() => setSelectedTemplate(null)}
                  style={{ fontSize: "0.85rem" }}
                >
                  ← Back to Library
                </button>
                <div>
                  <h2 style={{ fontSize: "1.25rem", margin: 0 }}>
                    {selectedTemplate.title}
                  </h2>
                  <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    Branded for: <strong>{company.agencyName}</strong>
                  </span>
                </div>
              </div>

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  className="btn btn-secondary"
                  onClick={() => setShowTipsModal(selectedTemplate)}
                  style={{ fontSize: "0.85rem" }}
                >
                  💡 How to Use & Tips
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={handleCopy}
                  style={{ fontSize: "0.85rem" }}
                >
                  {copiedToast ? "✓ Copied!" : "📋 Copy Text"}
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={handleDownload}
                  style={{ fontSize: "0.85rem" }}
                >
                  💾 Download .txt
                </button>
                <button
                  className="btn btn-primary"
                  onClick={handlePrint}
                  style={{ fontSize: "0.85rem" }}
                >
                  🖨️ Print / Save PDF
                </button>
              </div>
            </div>

            {/* Split Screen Grid */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "400px 1fr",
                gap: 24,
                alignItems: "start",
              }}
            >
              {/* LEFT COLUMN: Input Form */}
              <div
                className="card no-print"
                style={{
                  maxHeight: "calc(100vh - 160px)",
                  overflowY: "auto",
                  padding: 24,
                }}
              >
                <h4 style={{ fontSize: "0.95rem", marginBottom: 14, color: "var(--accent-orbit-blue)" }}>
                  1. Link Client Record (Auto-Fill)
                </h4>
                <div className="form-group">
                  <label className="form-label">Select Client from CRM</label>
                  <select
                    className="form-select"
                    value={selectedClientId}
                    onChange={(e) => handleClientSelect(e.target.value)}
                  >
                    <option value="">-- Manual Entry / No Client Linked --</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.company ? `(${c.company})` : ""} [{c.client_type}]
                      </option>
                    ))}
                  </select>
                  {selectedClientId && (
                    <div style={{ marginTop: 6, fontSize: "0.75rem", color: "var(--success)" }}>
                      ✓ Pre-filled name, email, company, address & tax IDs from CRM!
                    </div>
                  )}
                </div>

                <h4
                  style={{
                    fontSize: "0.95rem",
                    marginTop: 20,
                    marginBottom: 14,
                    color: "var(--accent-neon-magenta)",
                  }}
                >
                  2. Document Variables
                </h4>

                {selectedTemplate.fields.map((f) => (
                  <div className="form-group" key={f.id}>
                    <label className="form-label">{f.label}</label>
                    {f.type === "textarea" ? (
                      <textarea
                        className="form-textarea"
                        rows={3}
                        value={formValues[f.id] || ""}
                        placeholder={f.placeholder}
                        onChange={(e) => handleFieldChange(f.id, e.target.value)}
                      />
                    ) : f.type === "select" ? (
                      <select
                        className="form-select"
                        value={formValues[f.id] || f.defaultValue}
                        onChange={(e) => handleFieldChange(f.id, e.target.value)}
                      >
                        {f.options?.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        className="form-input"
                        type={f.type}
                        value={formValues[f.id] || ""}
                        placeholder={f.placeholder}
                        onChange={(e) =>
                          handleFieldChange(
                            f.id,
                            f.type === "number" ? parseFloat(e.target.value) || 0 : e.target.value
                          )
                        }
                      />
                    )}
                    {f.hint && (
                      <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                        {f.hint}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {/* RIGHT COLUMN: Live Document Output (Clean Print Sheet) */}
              <div
                className="print-paper card"
                style={{
                  background: "#0c0a1a",
                  borderColor: "rgba(118, 43, 255, 0.3)",
                  padding: 36,
                  fontFamily: "var(--font-body)",
                  lineHeight: 1.6,
                  color: "#F5F4FF",
                  minHeight: "750px",
                  maxHeight: "calc(100vh - 160px)",
                  overflowY: "auto",
                  boxShadow: "0 10px 40px rgba(0,0,0,0.5)",
                }}
              >
                {/* Visual Letterhead Header */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    borderBottom: "2px solid rgba(118, 43, 255, 0.3)",
                    paddingBottom: 18,
                    marginBottom: 24,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    {company.logoUrl && (
                      <img
                        src={company.logoUrl}
                        alt="Company Logo"
                        style={{
                          width: 52,
                          height: 52,
                          objectFit: "contain",
                          borderRadius: 8,
                        }}
                      />
                    )}
                    <div>
                      <div
                        style={{
                          fontSize: "1.2rem",
                          fontWeight: 700,
                          fontFamily: "var(--font-heading)",
                          color: "var(--text-primary)",
                        }}
                      >
                        {company.agencyName}
                      </div>
                      <div style={{ fontSize: "0.8rem", color: "var(--accent-cyan-glow)" }}>
                        {company.tagline}
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: "right", fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    <div>{company.email}</div>
                    <div>{company.phone}</div>
                    <div>{company.city}, {company.country}</div>
                  </div>
                </div>

                {/* Preformatted Document Body */}
                <pre
                  style={{
                    whiteSpace: "pre-wrap",
                    fontFamily: "Consolas, 'Courier New', monospace",
                    fontSize: "0.85rem",
                    lineHeight: 1.65,
                    color: "var(--text-primary)",
                    margin: 0,
                  }}
                >
                  {generatedDoc}
                </pre>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* HOW TO USE & TIPS MODAL */}
      {showTipsModal && (
        <div className="modal-overlay" onClick={() => setShowTipsModal(null)}>
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 600 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
              <div>
                <span
                  style={{
                    fontSize: "0.7rem",
                    padding: "2px 8px",
                    borderRadius: 6,
                    background: "rgba(118, 43, 255, 0.2)",
                    color: "var(--accent-neon-magenta)",
                  }}
                >
                  {showTipsModal.badge}
                </span>
                <h3 className="modal-title" style={{ marginTop: 8, marginBottom: 0 }}>
                  {showTipsModal.title}
                </h3>
              </div>
              <button className="btn btn-ghost" onClick={() => setShowTipsModal(null)} style={{ fontSize: "1.2rem" }}>
                ✕
              </button>
            </div>

            <div style={{ marginBottom: 20 }}>
              <h4 style={{ fontSize: "0.9rem", color: "var(--accent-orbit-blue)", marginBottom: 10 }}>
                📖 How to Use This Template:
              </h4>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {showTipsModal.howToUse.map((step, idx) => (
                  <div key={idx} style={{ display: "flex", gap: 10, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                    <span
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: "50%",
                        background: "var(--gradient-primary)",
                        color: "white",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      {idx + 1}
                    </span>
                    <span style={{ lineHeight: 1.5 }}>{step}</span>
                  </div>
                ))}
              </div>
            </div>

            <div
              style={{
                background: "rgba(245, 158, 11, 0.08)",
                border: "1px solid rgba(245, 158, 11, 0.25)",
                borderRadius: "var(--radius-md)",
                padding: 16,
                marginBottom: 20,
              }}
            >
              <h4 style={{ fontSize: "0.9rem", color: "var(--warning)", marginBottom: 8 }}>
                🔥 Pro Agency Closing Tips:
              </h4>
              <ul style={{ paddingLeft: 18, margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                {showTipsModal.tips.map((tip, idx) => (
                  <li key={idx} style={{ marginBottom: 6, lineHeight: 1.5 }}>
                    {tip}
                  </li>
                ))}
              </ul>
            </div>

            <div className="modal-actions">
              <button
                className="btn btn-primary"
                onClick={() => {
                  handleSelectTemplate(showTipsModal);
                  setShowTipsModal(null);
                }}
              >
                Use This Template Now →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BRAND & AGENCY SETTINGS MODAL */}
      <BrandSettingsModal
        isOpen={showBrandModal}
        onClose={() => setShowBrandModal(false)}
        onSaved={(updated) => {
          setCompany(updated);
          setShowBrandModal(false);
          if (selectedTemplate) {
            const client = clients.find((c) => c.id === selectedClientId) || null;
            setGeneratedDoc(selectedTemplate.generate(formValues, updated, client));
          }
        }}
      />
    </>
  );
}
