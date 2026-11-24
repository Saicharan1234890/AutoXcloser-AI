/**
 * AutoXcloser — Agency Brand Kit & Company Settings Modal
 * 
 * Allows users to upload their custom logo, specify agency name,
 * tax IDs (GSTIN/PAN/LUT ARN), and payment rails (UPI, Bank, Wise, PayPal).
 * Automatically brand-stamps all generated documents.
 */

import React, { useState } from "react";
import {
  type CompanyProfile,
  getCompanyProfile,
  saveCompanyProfile,
} from "../lib/companyStore";

interface BrandSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (updated: CompanyProfile) => void;
}

export default function BrandSettingsModal({
  isOpen,
  onClose,
  onSaved,
}: BrandSettingsModalProps) {
  const [profile, setProfile] = useState<CompanyProfile>(getCompanyProfile());
  const [activeTab, setActiveTab] = useState<"general" | "tax" | "banking">("general");
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setErrorMsg(null);
    if (file) {
      const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
      if (!allowedTypes.includes(file.type)) {
        setErrorMsg("Only PNG, JPEG, or WebP raster logos are allowed (SVG blocked for security).");
        return;
      }
      if (file.size > 512 * 1024) {
        setErrorMsg("Logo file is too large (max 512 KB). Please compress or resize first.");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setProfile((prev) => ({ ...prev, logoUrl: reader.result as string }));
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const ok = saveCompanyProfile(profile);
    if (!ok) {
      setErrorMsg("Failed to save brand settings (storage quota exceeded). Try a smaller logo image.");
      return;
    }
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
    onSaved(getCompanyProfile());
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 680, width: "95%" }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <div>
            <h3 className="modal-title" style={{ marginBottom: 4 }}>
              🏢 Agency Brand Kit & Settings
            </h3>
            <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
              Customize your agency branding, legal registration, and payment rails.
            </p>
          </div>
          <button className="btn btn-ghost" onClick={onClose} style={{ fontSize: "1.2rem", padding: 8 }}>
            ✕
          </button>
        </div>

        {/* Tab Navigation */}
        <div style={{ display: "flex", gap: 8, marginBottom: 20, borderBottom: "1px solid var(--border-subtle)", paddingBottom: 10 }}>
          <button
            type="button"
            className={`btn ${activeTab === "general" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setActiveTab("general")}
            style={{ fontSize: "0.8rem", padding: "8px 14px" }}
          >
            Brand & Details
          </button>
          <button
            type="button"
            className={`btn ${activeTab === "tax" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setActiveTab("tax")}
            style={{ fontSize: "0.8rem", padding: "8px 14px" }}
          >
            GST, PAN & Export LUT
          </button>
          <button
            type="button"
            className={`btn ${activeTab === "banking" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setActiveTab("banking")}
            style={{ fontSize: "0.8rem", padding: "8px 14px" }}
          >
            Payment Rails (UPI / Bank / Wise)
          </button>
        </div>

        <form onSubmit={handleSave}>
          {/* TAB 1: GENERAL & BRAND LOGO */}
          {activeTab === "general" && (
            <div className="animate-fade-in">
              {/* Logo Upload Section */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 20,
                  padding: 16,
                  borderRadius: "var(--radius-md)",
                  background: "rgba(255, 255, 255, 0.02)",
                  border: "1px solid var(--border-subtle)",
                  marginBottom: 18,
                }}
              >
                <img
                  src={profile.logoUrl}
                  alt="Agency Logo"
                  style={{
                    width: 64,
                    height: 64,
                    objectFit: "contain",
                    borderRadius: "var(--radius-md)",
                    background: "var(--bg-main)",
                    padding: 4,
                    border: "1px solid var(--border-subtle)",
                  }}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: "0.9rem", marginBottom: 4 }}>
                    Custom Agency Logo
                  </div>
                  <label
                    className="btn btn-secondary"
                    style={{ fontSize: "0.75rem", padding: "6px 12px", cursor: "pointer", display: "inline-block" }}
                  >
                    📁 Upload Brand Logo
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleLogoUpload}
                      style={{ display: "none" }}
                    />
                  </label>
                  <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginLeft: 8 }}>
                    PNG, JPG, or WebP (Max 512 KB)
                  </span>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Agency / Business Name *</label>
                  <input
                    className="form-input"
                    required
                    value={profile.agencyName}
                    onChange={(e) => setProfile({ ...profile, agencyName: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Brand Tagline</label>
                  <input
                    className="form-input"
                    value={profile.tagline}
                    onChange={(e) => setProfile({ ...profile, tagline: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Founder / Principal Name</label>
                  <input
                    className="form-input"
                    value={profile.founderName}
                    onChange={(e) => setProfile({ ...profile, founderName: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Professional Title</label>
                  <input
                    className="form-input"
                    value={profile.founderTitle}
                    onChange={(e) => setProfile({ ...profile, founderTitle: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Official Email</label>
                  <input
                    className="form-input"
                    type="email"
                    value={profile.email}
                    onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Contact Phone</label>
                  <input
                    className="form-input"
                    value={profile.phone}
                    onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Street Address</label>
                <input
                  className="form-input"
                  value={profile.address}
                  onChange={(e) => setProfile({ ...profile, address: e.target.value })}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">City</label>
                  <input
                    className="form-input"
                    value={profile.city}
                    onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">State</label>
                  <input
                    className="form-input"
                    value={profile.state}
                    onChange={(e) => setProfile({ ...profile, state: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Country</label>
                  <input
                    className="form-input"
                    value={profile.country}
                    onChange={(e) => setProfile({ ...profile, country: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: GST, PAN & EXPORT LUT */}
          {activeTab === "tax" && (
            <div className="animate-fade-in">
              <div
                style={{
                  padding: "12px 16px",
                  borderRadius: "var(--radius-md)",
                  background: "rgba(36, 107, 255, 0.08)",
                  border: "1px solid rgba(36, 107, 255, 0.2)",
                  fontSize: "0.8rem",
                  color: "var(--text-secondary)",
                  marginBottom: 16,
                }}
              >
                💡 <strong>Indian Tax Compliance:</strong> Filing an annual LUT (Form RFD-11)
                allows you to invoice international clients at <strong>0% IGST</strong> legally.
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Agency GSTIN</label>
                  <input
                    className="form-input"
                    placeholder="36ABCDE1234F1Z5"
                    value={profile.gstin}
                    onChange={(e) => setProfile({ ...profile, gstin: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Permanent Account Number (PAN)</label>
                  <input
                    className="form-input"
                    placeholder="ABCDE1234F"
                    value={profile.pan}
                    onChange={(e) => setProfile({ ...profile, pan: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Export Letter of Undertaking (LUT) ARN</label>
                  <input
                    className="form-input"
                    placeholder="AD3604260012345"
                    value={profile.lutArn}
                    onChange={(e) => setProfile({ ...profile, lutArn: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">LUT Valid FY</label>
                  <input
                    className="form-input"
                    placeholder="2026-27"
                    value={profile.lutValidFy}
                    onChange={(e) => setProfile({ ...profile, lutValidFy: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Default SAC Code (IT & AI Services)</label>
                  <input
                    className="form-input"
                    placeholder="998314"
                    value={profile.sacCode}
                    onChange={(e) => setProfile({ ...profile, sacCode: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">State Code (GST 2-Digit)</label>
                  <input
                    className="form-input"
                    placeholder="36 (e.g. 36 for Telangana, 27 for MH)"
                    value={profile.stateCode}
                    onChange={(e) => setProfile({ ...profile, stateCode: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PAYMENT RAILS (DOMESTIC & GLOBAL) */}
          {activeTab === "banking" && (
            <div className="animate-fade-in">
              <h4 style={{ fontSize: "0.9rem", color: "var(--accent-cyan-glow)", marginBottom: 12 }}>
                🇮🇳 Domestic Indian Payment Rails
              </h4>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Primary UPI ID</label>
                  <input
                    className="form-input"
                    placeholder="agency@okhdfcbank"
                    value={profile.upiId}
                    onChange={(e) => setProfile({ ...profile, upiId: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Bank Name</label>
                  <input
                    className="form-input"
                    placeholder="HDFC Bank"
                    value={profile.bankName}
                    onChange={(e) => setProfile({ ...profile, bankName: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Bank Account Number</label>
                  <input
                    className="form-input"
                    placeholder="50200089123456"
                    value={profile.bankAccountNumber}
                    onChange={(e) => setProfile({ ...profile, bankAccountNumber: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Bank IFSC Code</label>
                  <input
                    className="form-input"
                    placeholder="HDFC0000123"
                    value={profile.bankIfsc}
                    onChange={(e) => setProfile({ ...profile, bankIfsc: e.target.value })}
                  />
                </div>
              </div>

              <h4 style={{ fontSize: "0.9rem", color: "var(--accent-orbit-blue)", marginTop: 16, marginBottom: 12 }}>
                🌍 International Remittance Rails (Wise / PayPal / Cards)
              </h4>
              <div className="form-group">
                <label className="form-label">Wise USD/EUR Receiving Details</label>
                <input
                  className="form-input"
                  placeholder="Routing: 026073150 | Account: 8492019482 (ACH / Fedwire)"
                  value={profile.wiseDetails}
                  onChange={(e) => setProfile({ ...profile, wiseDetails: e.target.value })}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">PayPal Email / Me Link</label>
                  <input
                    className="form-input"
                    placeholder="payments@agency.ai"
                    value={profile.paypalEmail}
                    onChange={(e) => setProfile({ ...profile, paypalEmail: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Razorpay / Stripe Payment Link</label>
                  <input
                    className="form-input"
                    placeholder="https://buy.stripe.com/..."
                    value={profile.stripePaymentLink}
                    onChange={(e) => setProfile({ ...profile, stripePaymentLink: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Modal Actions */}
          <div className="modal-actions" style={{ marginTop: 24 }}>
            {errorMsg && (
              <span style={{ color: "var(--error)", fontSize: "0.82rem", marginRight: "auto" }}>
                ⚠ {errorMsg}
              </span>
            )}
            {savedSuccess && !errorMsg && (
              <span style={{ color: "var(--success)", fontSize: "0.85rem", marginRight: "auto" }}>
                ✓ Agency Profile & Brand Saved!
              </span>
            )}
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Close
            </button>
            <button type="submit" className="btn btn-primary">
              💾 Save Brand Kit
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
