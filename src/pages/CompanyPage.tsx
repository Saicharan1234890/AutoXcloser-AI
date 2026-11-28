/**
 * AutoXcloser — Multi-Company Creation & Profile Management (Accounting Prime Sync)
 *
 * Allows users to create, switch, edit, and delete companies with complete
 * statutory, financial year, currency, tax, and banking fields,
 * plus custom company logo upload that syncs across all software features.
 */

import React, { useState, useEffect } from "react";
import {
  type CompanyProfile,
  listCompanies,
  getCompanyProfile,
  saveCompanyProfile,
  createCompany,
  setActiveCompany,
  deleteCompany,
} from "../lib/companyStore";

const INDIAN_STATES = [
  "Not Applicable",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu & Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

export default function CompanyPage() {
  const [companies, setCompanies] = useState<CompanyProfile[]>(listCompanies());
  const [form, setForm] = useState<CompanyProfile>(getCompanyProfile());
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [activeTab, setActiveTab] = useState<"identity" | "tax" | "banking">("identity");
  const [statusMsg, setStatusMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    const sync = () => {
      setCompanies(listCompanies());
      if (!isCreatingNew) {
        setForm(getCompanyProfile());
      }
    };
    window.addEventListener("axc:company-changed", sync);
    return () => window.removeEventListener("axc:company-changed", sync);
  }, [isCreatingNew]);

  const handleSelectCompany = (companyId: string) => {
    const switched = setActiveCompany(companyId);
    if (switched) {
      setIsCreatingNew(false);
      setForm(switched);
      setCompanies(listCompanies());
      setStatusMsg({ type: "success", text: `Switched active company to "${switched.agencyName}".` });
    }
  };

  const handleStartNewCompany = () => {
    setIsCreatingNew(true);
    setStatusMsg(null);
    setForm({
      ...getCompanyProfile(),
      id: "",
      agencyName: "",
      mailingName: "",
      tagline: "Smart AI. Bigger Closers.",
      address: "",
      postalCode: "",
      phone: "",
      mobile: "+91 ",
      fax: "",
      email: "",
      website: "",
      gstin: "",
      pan: "",
      lutArn: "",
      upiId: "",
      bankName: "",
      bankAccountNumber: "",
      bankIfsc: "",
      wiseDetails: "",
      paypalEmail: "",
      stripePaymentLink: "",
      logoUrl: "/logo.png",
      financialYearFrom: "2026-04-01",
      booksBeginningFrom: "2026-04-01",
      baseCurrencySymbol: "₹",
      formalCurrencyName: "INR",
    });
    setActiveTab("identity");
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setStatusMsg(null);
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setStatusMsg({ type: "error", text: "Only PNG, JPEG, or WebP images are permitted." });
      return;
    }
    if (file.size > 512 * 1024) {
      setStatusMsg({ type: "error", text: "Logo must be under 512 KB." });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setForm((prev) => ({ ...prev, logoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.agencyName.trim()) {
      setStatusMsg({ type: "error", text: "Company Name is required." });
      return;
    }
    if (isCreatingNew) {
      const created = createCompany(form);
      setIsCreatingNew(false);
      setForm(created);
      setCompanies(listCompanies());
      setStatusMsg({
        type: "success",
        text: `Company "${created.agencyName}" created & synced across CRM, Accounting, Invoices, and AI Agents!`,
      });
    } else {
      const ok = saveCompanyProfile(form);
      if (ok) {
        const updated = getCompanyProfile();
        setForm(updated);
        setCompanies(listCompanies());
        setStatusMsg({
          type: "success",
          text: `Saved "${updated.agencyName}" & synced across all features.`,
        });
      } else {
        setStatusMsg({ type: "error", text: "Failed to save company (check storage space)." });
      }
    }
  };

  const handleDelete = (id: string) => {
    if (companies.length <= 1) {
      setStatusMsg({ type: "error", text: "At least one active company must remain." });
      return;
    }
    const ok = deleteCompany(id);
    if (ok) {
      setIsCreatingNew(false);
      setCompanies(listCompanies());
      setForm(getCompanyProfile());
      setStatusMsg({ type: "success", text: "Company deleted and active company updated." });
    }
  };

  return (
    <>
      <div className="main-header">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h1>Company Creation &amp; Details</h1>
          <span className="badge badge-proposal">Accounting Prime Synced</span>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <button type="button" className="btn btn-primary" onClick={handleStartNewCompany}>
            + Create New Company
          </button>
        </div>
      </div>

      <div className="main-body">
        {statusMsg && (
          <div
            style={{
              padding: "12px 16px",
              borderRadius: "var(--radius-md)",
              marginBottom: 18,
              background: statusMsg.type === "success" ? "var(--success-bg)" : "var(--error-bg)",
              border: `1px solid ${statusMsg.type === "success" ? "rgba(34, 197, 94, 0.35)" : "rgba(239, 68, 68, 0.35)"}`,
              color: statusMsg.type === "success" ? "var(--success)" : "var(--error)",
              fontWeight: 600,
              fontSize: "0.85rem",
            }}
          >
            {statusMsg.text}
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "300px 1fr", gap: 24, alignItems: "start" }}>
          {/* LEFT: Company Directory Switcher */}
          <div className="card" style={{ padding: 18 }}>
            <div style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)", marginBottom: 12 }}>
              Your Companies ({companies.length})
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {companies.map((c) => {
                const isSelected = !isCreatingNew && form.id === c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => handleSelectCompany(c.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "10px 12px",
                      borderRadius: "var(--radius-md)",
                      cursor: "pointer",
                      border: `1px solid ${isSelected ? "var(--accent-electric-violet)" : "var(--border-subtle)"}`,
                      background: isSelected ? "rgba(118, 43, 255, 0.12)" : "var(--bg-input)",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <img
                      src={c.logoUrl}
                      alt={c.agencyName}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 8,
                        objectFit: "contain",
                        background: "var(--bg-card)",
                        padding: 2,
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: "0.85rem", color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {c.agencyName}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
                        FY {c.financialYearFrom?.slice(0, 4) || "2026"} · {c.formalCurrencyName || "INR"} ({c.baseCurrencySymbol || "₹"})
                      </div>
                    </div>
                    {companies.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: "4px 6px", fontSize: "0.75rem", color: "var(--error)" }}
                        title="Delete company"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          handleDelete(c.id);
                        }}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: 16, padding: 12, borderRadius: "var(--radius-md)", background: "rgba(36, 107, 255, 0.08)", border: "1px solid rgba(36, 107, 255, 0.2)", fontSize: "0.75rem", color: "var(--text-secondary)" }}>
              <strong>Live Sync:</strong> Switching or saving a company updates your Sidebar identity, Invoices, Accounting Prime Reports, and Autonomous AI Agents automatically.
            </div>
          </div>

          {/* RIGHT: Accounting Prime Company Creation / Alter Form */}
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, paddingBottom: 12, borderBottom: "1px solid var(--border-subtle)" }}>
              <div>
                <h2 style={{ fontSize: "1.15rem", marginBottom: 2 }}>
                  {isCreatingNew ? "Create New Company (Accounting Profile)" : `Company Alteration — ${form.agencyName}`}
                </h2>
                <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                  Company Data Path: Local Encrypted Storage · FY {form.financialYearFrom || "2026-04-01"}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className={`btn ${activeTab === "identity" ? "btn-primary" : "btn-secondary"}`} style={{ padding: "7px 14px", fontSize: "0.8rem" }} onClick={() => setActiveTab("identity")}>
                  Company & FY
                </button>
                <button type="button" className={`btn ${activeTab === "tax" ? "btn-primary" : "btn-secondary"}`} style={{ padding: "7px 14px", fontSize: "0.8rem" }} onClick={() => setActiveTab("tax")}>
                  Tax & Statutory
                </button>
                <button type="button" className={`btn ${activeTab === "banking" ? "btn-primary" : "btn-secondary"}`} style={{ padding: "7px 14px", fontSize: "0.8rem" }} onClick={() => setActiveTab("banking")}>
                  Banking & UPI
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit}>
              {activeTab === "identity" && (
                <div className="animate-fade-in">
                  {/* Company Logo Upload */}
                  <div style={{ display: "flex", alignItems: "center", gap: 18, padding: 14, borderRadius: "var(--radius-md)", border: "1px solid var(--border-subtle)", background: "var(--bg-input)", marginBottom: 18 }}>
                    <img
                      src={form.logoUrl}
                      alt="Company Logo"
                      style={{ width: 64, height: 64, borderRadius: 12, objectFit: "contain", background: "var(--bg-card)", padding: 4, border: "1px solid var(--border-subtle)" }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: "0.88rem", marginBottom: 4 }}>Company Brand Logo</div>
                      <label className="btn btn-secondary" style={{ fontSize: "0.75rem", padding: "6px 12px", cursor: "pointer" }}>
                        Upload Logo (PNG / JPG / WebP)
                        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoUpload} style={{ display: "none" }} />
                      </label>
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                    <div className="form-group">
                      <label className="form-label">Company Name *</label>
                      <input
                        className="form-input"
                        required
                        placeholder="e.g. Acme AI Solutions Pvt Ltd"
                        value={form.agencyName}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            agencyName: e.target.value,
                            mailingName: form.mailingName === form.agencyName || !form.mailingName ? e.target.value : form.mailingName,
                          })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Mailing Name (Legal Display)</label>
                      <input className="form-input" value={form.mailingName} onChange={(e) => setForm({ ...form, mailingName: e.target.value })} />
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Address</label>
                    <textarea className="form-textarea" style={{ minHeight: 62 }} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
                    <div className="form-group">
                      <label className="form-label">State</label>
                      <select className="form-select" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })}>
                        {INDIAN_STATES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Country</label>
                      <input className="form-input" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Pincode / ZIP</label>
                      <input className="form-input" value={form.postalCode} onChange={(e) => setForm({ ...form, postalCode: e.target.value })} />
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
                    <div className="form-group">
                      <label className="form-label">Telephone</label>
                      <input className="form-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Mobile</label>
                      <input className="form-input" placeholder="+91 98765 43210" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Fax</label>
                      <input className="form-input" value={form.fax} onChange={(e) => setForm({ ...form, fax: e.target.value })} />
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                    <div className="form-group">
                      <label className="form-label">E-mail</label>
                      <input className="form-input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Website</label>
                      <input className="form-input" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 14, paddingTop: 12, borderTop: "1px solid var(--border-subtle)" }}>
                    <div className="form-group">
                      <label className="form-label">Financial year beginning from</label>
                      <input className="form-input" type="date" value={form.financialYearFrom} onChange={(e) => setForm({ ...form, financialYearFrom: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Books beginning from</label>
                      <input className="form-input" type="date" value={form.booksBeginningFrom} onChange={(e) => setForm({ ...form, booksBeginningFrom: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Base Currency symbol</label>
                      <select
                        className="form-select"
                        value={form.baseCurrencySymbol}
                        onChange={(e) => {
                          const sym = e.target.value;
                          const map: Record<string, string> = { "₹": "INR", "$": "USD", "€": "EUR", "£": "GBP", "AED ": "AED" };
                          setForm({ ...form, baseCurrencySymbol: sym, formalCurrencyName: map[sym] || form.formalCurrencyName });
                        }}
                      >
                        <option value="₹">₹ (Indian Rupee)</option>
                        <option value="$">$ (US Dollar)</option>
                        <option value="€">€ (Euro)</option>
                        <option value="£">£ (British Pound)</option>
                        <option value="AED ">AED (UAE Dirham)</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Formal name</label>
                      <input className="form-input" value={form.formalCurrencyName} onChange={(e) => setForm({ ...form, formalCurrencyName: e.target.value.toUpperCase() })} />
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "tax" && (
                <div className="animate-fade-in">
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                    <div className="form-group">
                      <label className="form-label">GSTIN</label>
                      <input className="form-input" placeholder="36ABCDE1234F1Z5" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">PAN / Tax ID</label>
                      <input className="form-input" placeholder="ABCDE1234F" value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value })} />
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                    <div className="form-group">
                      <label className="form-label">Export LUT ARN</label>
                      <input className="form-input" value={form.lutArn} onChange={(e) => setForm({ ...form, lutArn: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">LUT Valid FY</label>
                      <input className="form-input" value={form.lutValidFy} onChange={(e) => setForm({ ...form, lutValidFy: e.target.value })} />
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
                    <div className="form-group">
                      <label className="form-label">Default SAC / HSN</label>
                      <input className="form-input" value={form.sacCode} onChange={(e) => setForm({ ...form, sacCode: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">GST State Code</label>
                      <input className="form-input" value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Authorized Signatory</label>
                      <input className="form-input" value={form.authorizedSignatory} onChange={(e) => setForm({ ...form, authorizedSignatory: e.target.value })} />
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "banking" && (
                <div className="animate-fade-in">
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                    <div className="form-group">
                      <label className="form-label">Primary UPI ID</label>
                      <input className="form-input" placeholder="company@okaxis" value={form.upiId} onChange={(e) => setForm({ ...form, upiId: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Bank Name</label>
                      <input className="form-input" value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} />
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                    <div className="form-group">
                      <label className="form-label">Account Number</label>
                      <input className="form-input" value={form.bankAccountNumber} onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">IFSC / SWIFT Code</label>
                      <input className="form-input" value={form.bankIfsc} onChange={(e) => setForm({ ...form, bankIfsc: e.target.value })} />
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                    <div className="form-group">
                      <label className="form-label">Wise / International Wire</label>
                      <input className="form-input" value={form.wiseDetails} onChange={(e) => setForm({ ...form, wiseDetails: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">PayPal Email</label>
                      <input className="form-input" value={form.paypalEmail} onChange={(e) => setForm({ ...form, paypalEmail: e.target.value })} />
                    </div>
                  </div>
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 22, paddingTop: 14, borderTop: "1px solid var(--border-subtle)" }}>
                {isCreatingNew && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setIsCreatingNew(false);
                      setForm(getCompanyProfile());
                    }}
                  >
                    Cancel New Company
                  </button>
                )}
                <button type="submit" className="btn btn-primary">
                  {isCreatingNew ? "Accept & Create Company (Ctrl+A)" : "Save Company & Sync All Features"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </>
  );
}
