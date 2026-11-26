/**
 * AutoXcloser — Multi-Company Profile & Brand Store (TallyPrime Style)
 *
 * Allows users to create, switch, edit, and sync multiple companies
 * with full TallyPrime-grade identity, financial year, currency, tax
 * registration (GSTIN/PAN/LUT), and banking details across CRM, Invoices,
 * Accounting, and AI Agents.
 */

export interface CompanyProfile {
  id: string;
  agencyName: string; // TallyPrime: Company Name
  mailingName: string; // TallyPrime: Mailing Name
  tagline: string;
  founderName: string;
  founderTitle: string;
  email: string;
  phone: string; // Telephone
  mobile: string; // Mobile (+91 / International)
  fax: string;
  website: string;
  address: string;
  city: string;
  state: string;
  stateCode: string;
  country: string;
  postalCode: string; // Pincode
  financialYearFrom: string; // e.g. "2026-04-01"
  booksBeginningFrom: string; // e.g. "2026-04-01"
  baseCurrencySymbol: string; // e.g. "₹" or "$"
  formalCurrencyName: string; // e.g. "INR" or "USD"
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
  id: "company-default",
  agencyName: "AutoXcloser AI Technologies",
  mailingName: "AutoXcloser AI Technologies Pvt Ltd",
  tagline: "Smart AI. Bigger Closers.",
  founderName: "Managing Director",
  founderTitle: "Founder & Principal",
  email: "billing@example.com",
  phone: "",
  mobile: "+91 ",
  fax: "",
  website: "https://example.com",
  address: "Tech Park, Business District",
  city: "Hyderabad",
  state: "Telangana",
  stateCode: "36",
  country: "India",
  postalCode: "500081",
  financialYearFrom: "2026-04-01",
  booksBeginningFrom: "2026-04-01",
  baseCurrencySymbol: "₹",
  formalCurrencyName: "INR",
  gstin: "",
  pan: "",
  lutArn: "",
  lutValidFy: "2026-27",
  sacCode: "998314",
  upiId: "",
  bankName: "",
  bankAccountNumber: "",
  bankIfsc: "",
  wiseDetails: "",
  paypalEmail: "",
  stripePaymentLink: "",
  logoUrl: "/logo.png",
  authorizedSignatory: "Authorized Signatory",
};

const STORAGE_KEY = "axc_company_profile";
const COMPANIES_LIST_KEY = "axc_companies_registry";
const ACTIVE_COMPANY_KEY = "axc_active_company_id";

export function sanitizeLogoUrl(raw?: string): string {
  if (!raw || typeof raw !== "string") return "/logo.png";
  const trimmed = raw.trim();
  if (trimmed === "/logo.png" || trimmed === "/favicon.png") return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return "/logo.png";
}

function normalizeCompany(raw: Partial<CompanyProfile>, fallbackId?: string): CompanyProfile {
  const merged: CompanyProfile = {
    ...DEFAULT_COMPANY_PROFILE,
    ...raw,
    id: raw.id || fallbackId || `company-${Date.now()}`,
  };
  if (!merged.mailingName) {
    merged.mailingName = merged.agencyName;
  }
  if (!merged.mobile && merged.phone) {
    merged.mobile = merged.phone;
  }
  merged.logoUrl = sanitizeLogoUrl(merged.logoUrl);
  return merged;
}

function emitCompanyChanged(company: CompanyProfile) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("axc:company-changed", { detail: company }));
  }
}

export function listCompanies(): CompanyProfile[] {
  try {
    const rawList = localStorage.getItem(COMPANIES_LIST_KEY);
    if (rawList) {
      const parsed = JSON.parse(rawList);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((c, idx) => normalizeCompany(c, `company-${idx + 1}`));
      }
    }
    // Seed from legacy single profile if present
    const legacyRaw = localStorage.getItem(STORAGE_KEY);
    const seed = legacyRaw
      ? normalizeCompany(JSON.parse(legacyRaw), "company-default")
      : DEFAULT_COMPANY_PROFILE;
    localStorage.setItem(COMPANIES_LIST_KEY, JSON.stringify([seed]));
    localStorage.setItem(ACTIVE_COMPANY_KEY, seed.id);
    return [seed];
  } catch {
    return [DEFAULT_COMPANY_PROFILE];
  }
}

export function getActiveCompanyId(): string {
  const companies = listCompanies();
  const savedId = localStorage.getItem(ACTIVE_COMPANY_KEY);
  if (savedId && companies.some((c) => c.id === savedId)) {
    return savedId;
  }
  return companies[0].id;
}

export function getCompanyProfile(): CompanyProfile {
  try {
    const companies = listCompanies();
    const activeId = getActiveCompanyId();
    const found = companies.find((c) => c.id === activeId) || companies[0];
    return found;
  } catch {
    return DEFAULT_COMPANY_PROFILE;
  }
}

export function setActiveCompany(companyId: string): CompanyProfile | null {
  const companies = listCompanies();
  const target = companies.find((c) => c.id === companyId);
  if (!target) return null;
  localStorage.setItem(ACTIVE_COMPANY_KEY, target.id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(target));
  emitCompanyChanged(target);
  return target;
}

export function saveCompanyProfile(profile: Partial<CompanyProfile> & { agencyName: string }): boolean {
  try {
    const companies = listCompanies();
    const activeId = profile.id || getActiveCompanyId();
    const existingIdx = companies.findIndex((c) => c.id === activeId);
    const safeProfile = normalizeCompany(profile, activeId);

    const nextCompanies = [...companies];
    if (existingIdx >= 0) {
      nextCompanies[existingIdx] = safeProfile;
    } else {
      nextCompanies.push(safeProfile);
    }

    localStorage.setItem(COMPANIES_LIST_KEY, JSON.stringify(nextCompanies));
    localStorage.setItem(ACTIVE_COMPANY_KEY, safeProfile.id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(safeProfile));
    emitCompanyChanged(safeProfile);
    return true;
  } catch (err) {
    console.error("Failed to save company profile:", err);
    return false;
  }
}

export function createCompany(profile: Partial<CompanyProfile> & { agencyName: string }): CompanyProfile {
  const companies = listCompanies();
  const newCompany = normalizeCompany(
    {
      ...profile,
      id: `company-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    },
  );
  const next = [...companies, newCompany];
  localStorage.setItem(COMPANIES_LIST_KEY, JSON.stringify(next));
  localStorage.setItem(ACTIVE_COMPANY_KEY, newCompany.id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(newCompany));
  emitCompanyChanged(newCompany);
  return newCompany;
}

export function deleteCompany(companyId: string): boolean {
  const companies = listCompanies();
  if (companies.length <= 1) return false;
  const filtered = companies.filter((c) => c.id !== companyId);
  localStorage.setItem(COMPANIES_LIST_KEY, JSON.stringify(filtered));
  const activeId = getActiveCompanyId();
  const nextActive = filtered.find((c) => c.id === activeId) || filtered[0];
  localStorage.setItem(ACTIVE_COMPANY_KEY, nextActive.id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(nextActive));
  emitCompanyChanged(nextActive);
  return true;
}

export function formatCompanyMoney(amount: number, company?: CompanyProfile): string {
  const active = company || getCompanyProfile();
  const symbol = active.baseCurrencySymbol || "₹";
  const code = active.formalCurrencyName || "INR";
  const locale = code === "INR" ? "en-IN" : "en-US";
  return `${symbol}${Number(amount || 0).toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
