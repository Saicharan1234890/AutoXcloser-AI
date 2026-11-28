/**
 * AutoXcloser — Full Data Backup & Zero-Knowledge Encryption Engine
 *
 * Collects all CRM, Accounting Prime Double-Entry Ledger, Invoices, Projects,
 * Brand Kit, and Non-Secret Preferences into a portable snapshot.
 *
 * Security guarantees:
 * - API keys (Gemini, OpenRouter, OpenAI, Claude, Razorpay, PayPal, Cashfree, YouPI)
 *   are NEVER exported in backups — they stay strictly on the local device.
 * - Optional AES-256-GCM client-side encryption (PBKDF2 250,000 iterations)
 *   before uploading to Google Drive or exporting locally.
 * - Prototype-pollution-safe JSON parsing & strict restore schema validation.
 * - Plaintext downgrade rejection when an encrypted backup or passphrase is expected.
 */

import {
  exportFullBackup,
  restoreFullBackup,
  type BackupDatabaseSnapshot,
  type RestoreSummary,
} from "../api";
import {
  getCompanyProfile,
  saveCompanyProfile,
  sanitizeLogoUrl,
  type CompanyProfile,
} from "../companyStore";
import { listPaymentRecords, listPaymentLinks } from "../payments/paymentStore";
import type { PaymentRecord, PaymentLinkResponse } from "../payments/types";

export interface FullBackupPayload {
  schemaVersion: "autoxcloser-backup-v1";
  createdAt: string;
  appVersion: string;
  database: BackupDatabaseSnapshot;
  companyProfile: CompanyProfile;
  paymentRecords: PaymentRecord[];
  paymentLinks: PaymentLinkResponse[];
  aiNonSecretPreferences: {
    activeProvider: string;
    lmstudioEndpoint: string;
    lmstudioModel: string;
    ollamaEndpoint: string;
    ollamaModel: string;
  };
  integritySha256?: string;
}

export interface EncryptedBackupEnvelope {
  format: "axc-encrypted-v1";
  createdAt: string;
  kdf: "PBKDF2-SHA256-250000";
  cipher: "AES-256-GCM";
  saltBase64: string;
  ivBase64: string;
  ciphertextBase64: string;
  recordSummary: {
    clients: number;
    invoices: number;
    ledgerEntries: number;
    projects: number;
  };
}

function safeJsonParse(rawText: string): any {
  return JSON.parse(rawText, (key, value) => {
    if (key === "__proto__" || key === "constructor" || key === "prototype") {
      return undefined;
    }
    return value;
  });
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function computeSha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function deriveBackupKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(passphrase),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt as BufferSource,
      iterations: 250000,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function buildFullBackupPayload(): Promise<FullBackupPayload> {
  const database = await exportFullBackup();
  const companyProfile = getCompanyProfile();
  const paymentRecords = listPaymentRecords();
  const paymentLinks = listPaymentLinks();

  let aiPrefs = {
    activeProvider: "lmstudio",
    lmstudioEndpoint: "http://localhost:1235/v1",
    lmstudioModel: "",
    ollamaEndpoint: "http://127.0.0.1:11434",
    ollamaModel: "",
  };
  try {
    const rawAi = localStorage.getItem("axc_ai_settings");
    if (rawAi) {
      const parsed = safeJsonParse(rawAi);
      aiPrefs = {
        activeProvider: String(parsed?.activeProvider || "lmstudio"),
        lmstudioEndpoint: String(parsed?.lmstudio?.endpoint || "http://localhost:1235/v1"),
        lmstudioModel: String(parsed?.lmstudio?.activeModel || ""),
        ollamaEndpoint: String(parsed?.ollama?.endpoint || "http://127.0.0.1:11434"),
        ollamaModel: String(parsed?.ollama?.activeModel || ""),
      };
    }
  } catch {
    // Ignore malformed preferences
  }

  const basePayload: FullBackupPayload = {
    schemaVersion: "autoxcloser-backup-v1",
    createdAt: new Date().toISOString(),
    appVersion: "0.5.0",
    database,
    companyProfile,
    paymentRecords,
    paymentLinks,
    aiNonSecretPreferences: aiPrefs,
  };

  basePayload.integritySha256 = await computeSha256Hex(JSON.stringify(basePayload));
  return basePayload;
}

export async function serializeBackup(
  passphrase?: string
): Promise<{ content: string; encrypted: boolean; payload: FullBackupPayload }> {
  const payload = await buildFullBackupPayload();

  if (passphrase && passphrase.trim().length > 0) {
    if (passphrase.trim().length < 8) {
      throw new Error("Backup encryption passphrase must be at least 8 characters.");
    }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveBackupKey(passphrase.trim(), salt);
    const encoded = new TextEncoder().encode(JSON.stringify(payload));
    const cipherBuf = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);

    const envelope: EncryptedBackupEnvelope = {
      format: "axc-encrypted-v1",
      createdAt: payload.createdAt,
      kdf: "PBKDF2-SHA256-250000",
      cipher: "AES-256-GCM",
      saltBase64: uint8ToBase64(salt),
      ivBase64: uint8ToBase64(iv),
      ciphertextBase64: uint8ToBase64(new Uint8Array(cipherBuf)),
      recordSummary: {
        clients: payload.database.clients.length,
        invoices: payload.database.invoices.length,
        ledgerEntries: payload.database.ledger_entries.length,
        projects: payload.database.projects.length,
      },
    };
    return { content: JSON.stringify(envelope, null, 2), encrypted: true, payload };
  }

  return { content: JSON.stringify(payload, null, 2), encrypted: false, payload };
}

export async function deserializeBackup(
  rawText: string,
  passphrase?: string,
  requireEncrypted: boolean = false
): Promise<FullBackupPayload> {
  let parsed: any;
  try {
    parsed = safeJsonParse(rawText);
  } catch {
    throw new Error("Invalid backup file: not valid JSON.");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Malformed backup structure.");
  }

  let payload: FullBackupPayload;

  if (parsed.format === "axc-encrypted-v1") {
    if (!passphrase || passphrase.trim().length === 0) {
      throw new Error("PASS_REQUIRED: This backup is encrypted. Enter your backup passphrase to decrypt.");
    }
    try {
      const salt = base64ToUint8(String(parsed.saltBase64 || ""));
      const iv = base64ToUint8(String(parsed.ivBase64 || ""));
      const ciphertext = base64ToUint8(String(parsed.ciphertextBase64 || ""));
      const key = await deriveBackupKey(passphrase.trim(), salt);
      const plainBuf = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: iv as BufferSource },
        key,
        ciphertext as BufferSource
      );
      payload = safeJsonParse(new TextDecoder().decode(plainBuf));
    } catch {
      throw new Error("Decryption failed: incorrect passphrase or corrupted encrypted backup.");
    }
  } else {
    if (requireEncrypted || (passphrase && passphrase.trim().length > 0)) {
      throw new Error("Security Error: Expected an AES-256 encrypted backup (.axcbackup), refusing plaintext payload.");
    }
    payload = parsed;
  }

  if (
    payload?.schemaVersion !== "autoxcloser-backup-v1" ||
    !payload?.database ||
    !Array.isArray(payload.database.clients) ||
    !Array.isArray(payload.database.invoices) ||
    !Array.isArray(payload.database.invoice_items) ||
    !Array.isArray(payload.database.ledger_entries) ||
    !Array.isArray(payload.database.projects)
  ) {
    throw new Error("Unsupported or malformed AutoXcloser backup schema.");
  }

  if (payload.integritySha256) {
    const expected = payload.integritySha256;
    const withoutHash = { ...payload };
    delete withoutHash.integritySha256;
    const actual = await computeSha256Hex(JSON.stringify(withoutHash));
    if (actual !== expected) {
      throw new Error("Backup integrity check failed (SHA-256 mismatch). Refusing to restore.");
    }
  }

  return payload;
}

function isSafeHttpUrl(raw?: string): boolean {
  if (!raw || typeof raw !== "string") return false;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || (u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1"));
  } catch {
    return false;
  }
}

export async function applyBackupRestore(
  payload: FullBackupPayload,
  replaceExisting: boolean = false
): Promise<RestoreSummary> {
  const summary = await restoreFullBackup(payload.database, replaceExisting);

  if (payload.companyProfile && typeof payload.companyProfile === "object") {
    const cleanProfile: CompanyProfile = {
      ...getCompanyProfile(),
      ...payload.companyProfile,
      logoUrl: sanitizeLogoUrl(payload.companyProfile.logoUrl),
      stripePaymentLink: isSafeHttpUrl(payload.companyProfile.stripePaymentLink)
        ? payload.companyProfile.stripePaymentLink
        : "",
      website: isSafeHttpUrl(payload.companyProfile.website)
        ? payload.companyProfile.website
        : "",
    };
    saveCompanyProfile(cleanProfile);
  }

  if (Array.isArray(payload.paymentRecords)) {
    const cleanRecords = payload.paymentRecords.filter(
      (r) => r && typeof r === "object" && typeof r.id === "string" && Number.isFinite(Number(r.amount))
    );
    localStorage.setItem("axc_payment_records", JSON.stringify(cleanRecords));
  }

  if (Array.isArray(payload.paymentLinks)) {
    const cleanLinks = payload.paymentLinks.filter(
      (l) => l && typeof l === "object" && typeof l.linkId === "string" && isSafeHttpUrl(l.linkUrl)
    );
    localStorage.setItem("axc_payment_links", JSON.stringify(cleanLinks));
  }

  return summary;
}
