/**
 * AutoXcloser — Company Profile & Brand Kit Store
 * 
 * Stores the user's agency branding, logo, tax registration (GSTIN/PAN/LUT),
 * and domestic + international payment details.
 * Pre-fills all contracts, proposals, and invoices automatically.
 */

export interface CompanyProfile {
  agencyName: string;
  tagline: string;
  founderName: string;
  founderTitle: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  city: string;
  state: string;
  stateCode: string;
  country: string;
  postalCode: string;
  gstin: string;
  pan: string;
  lutArn: string;
  lutValidFy: string;
  sacCode: string;
  upiId: string;
  bankName: string;
  bankAccountNumber: string;
  bankIfsc: string;
  wiseDetails: string;
  paypalEmail: string;
  stripePaymentLink: string;
  logoUrl: string;
  authorizedSignatory: string;
}

export const DEFAULT_COMPANY_PROFILE: CompanyProfile = {
  agencyName: "AutoXcloser AI Technologies",
  tagline: "Smart AI. Bigger Closers.",
  founderName: "Sai Charan Varma",
  founderTitle: "Founder & Principal AI Architect",
  email: "billing@autoxcloser.ai",
  phone: "+91 98765 43210",
  website: "https://autoxcloser.ai",
  address: "Plot 42, AI Tech Corridor, Cyber Towers Road",
  city: "Hyderabad",
  state: "Telangana",
  stateCode: "36",
  country: "India",
  postalCode: "500081",
  gstin: "36ABCDE1234F1Z5",
  pan: "ABCDE1234F",
  lutArn: "AD3604260012345",
  lutValidFy: "2026-27",
  sacCode: "998314",
  upiId: "autoxcloser@okhdfcbank",
  bankName: "HDFC Bank Ltd",
  bankAccountNumber: "50200089123456",
  bankIfsc: "HDFC0000123",
  wiseDetails: "Routing / ABA: 026073150 | Account: 8492019482 (USD Wire)",
  paypalEmail: "payments@autoxcloser.ai",
  stripePaymentLink: "https://buy.stripe.com/autoxcloser-retainer",
  logoUrl: "/logo.png",
  authorizedSignatory: "Sai Charan Varma (Authorized Signatory)",
};

const STORAGE_KEY = "axc_company_profile";

export function sanitizeLogoUrl(raw?: string): string {
  if (!raw || typeof raw !== "string") return "/logo.png";
  const trimmed = raw.trim();
  if (trimmed === "/logo.png" || trimmed === "/favicon.png") return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return "/logo.png";
}

export function getCompanyProfile(): CompanyProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_COMPANY_PROFILE));
      return DEFAULT_COMPANY_PROFILE;
    }
    const parsed = JSON.parse(raw);
    const merged = { ...DEFAULT_COMPANY_PROFILE, ...parsed };
    merged.logoUrl = sanitizeLogoUrl(merged.logoUrl);
    return merged;
  } catch {
    return DEFAULT_COMPANY_PROFILE;
  }
}

export function saveCompanyProfile(profile: CompanyProfile): boolean {
  try {
    const safeProfile = {
      ...DEFAULT_COMPANY_PROFILE,
      ...profile,
      logoUrl: sanitizeLogoUrl(profile.logoUrl),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(safeProfile));
    return true;
  } catch (err) {
    console.error("Failed to save company profile:", err);
    return false;
  }
}
