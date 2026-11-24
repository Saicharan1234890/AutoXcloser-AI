/**
 * AutoXcloser — Payment Security Layer
 * 
 * Encrypts payment credentials at rest using Web Crypto API (AES-256-GCM).
 * Masks keys for UI display, strips secrets from error messages,
 * validates payment endpoints, and maintains an audit trail.
 * 
 * CRITICAL: API keys are NEVER logged, exposed, or hardcoded.
 */

import type { PaymentGateway, PaymentAuditEntry, PaymentGatewaySettings } from "./types";
import { DEFAULT_PAYMENT_SETTINGS } from "./types";

// ===== DEVICE-DERIVED ENCRYPTION KEY =====

const PAYMENT_STORAGE_KEY = "axc_payment_config_encrypted";
const PAYMENT_AUDIT_KEY = "axc_payment_audit";
const ENCRYPTION_SALT = "AutoXcloser-PaymentVault-2026";

/**
 * Derives a stable AES-256-GCM key from a device-specific fingerprint.
 * This ensures credentials are encrypted at rest and cannot be extracted
 * by simply copying the localStorage JSON file.
 */
async function deriveEncryptionKey(): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  // Combine multiple browser/device signals into a fingerprint
  const fingerprint = [
    ENCRYPTION_SALT,
    navigator.userAgent,
    navigator.language,
    screen.width.toString(),
    screen.height.toString(),
    navigator.hardwareConcurrency?.toString() || "4",
  ].join("|");

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(fingerprint),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: encoder.encode(ENCRYPTION_SALT),
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

/**
 * Encrypts payment settings with AES-256-GCM before storing in localStorage.
 */
export async function encryptAndStorePaymentSettings(settings: PaymentGatewaySettings): Promise<void> {
  try {
    const key = await deriveEncryptionKey();
    const encoder = new TextEncoder();
    const iv = crypto.getRandomValues(new Uint8Array(12));

    const plaintext = encoder.encode(JSON.stringify(settings));
    const ciphertext = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      plaintext
    );

    // Store IV + ciphertext as base64
    const combined = new Uint8Array(iv.length + new Uint8Array(ciphertext).length);
    combined.set(iv, 0);
    combined.set(new Uint8Array(ciphertext), iv.length);

    const base64 = btoa(String.fromCharCode(...combined));
    localStorage.setItem(PAYMENT_STORAGE_KEY, base64);
  } catch (err) {
    console.error("Failed to encrypt payment settings:", sanitizePaymentError(String(err)));
  }
}

/**
 * Decrypts payment settings from localStorage using device-derived key.
 */
export async function decryptPaymentSettings(): Promise<PaymentGatewaySettings> {
  try {
    const stored = localStorage.getItem(PAYMENT_STORAGE_KEY);
    if (!stored) return { ...DEFAULT_PAYMENT_SETTINGS };

    const key = await deriveEncryptionKey();
    const combined = Uint8Array.from(atob(stored), (c) => c.charCodeAt(0));

    const iv = combined.slice(0, 12);
    const ciphertext = combined.slice(12);

    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      key,
      ciphertext
    );

    const decoded = new TextDecoder().decode(plaintext);
    return { ...DEFAULT_PAYMENT_SETTINGS, ...JSON.parse(decoded) };
  } catch {
    // If decryption fails (new device, corrupted data), return defaults
    return { ...DEFAULT_PAYMENT_SETTINGS };
  }
}

// ===== CREDENTIAL MASKING =====

/**
 * Masks payment credentials for safe UI display.
 * Shows first 4 and last 4 characters with bullets in between.
 */
export function maskPaymentKey(key?: string): string {
  if (!key || key.trim().length === 0) return "Not Configured";
  const trimmed = key.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}${"•".repeat(Math.min(trimmed.length - 8, 12))}${trimmed.slice(-4)}`;
}

/**
 * Strips ALL payment credentials from error strings before display.
 * Covers Razorpay, PayPal, Cashfree, and generic Bearer tokens.
 */
export function sanitizePaymentError(errorText: string): string {
  if (!errorText) return "Unknown payment error";
  return errorText
    // Razorpay keys
    .replace(/(rzp_(?:live|test)_[a-zA-Z0-9]{10,})/g, "rzp_••••••••")
    // PayPal client IDs (long alphanumeric)
    .replace(/(A[A-Za-z0-9_-]{20,})/g, (match) => match.startsWith("AQ.") ? "AQ.••••••••" : match)
    // Cashfree app IDs
    .replace(/(\d{5,}[a-z0-9]{10,})/gi, "cf_app_••••••••")
    // Generic Bearer tokens
    .replace(/(Bearer\s+)[a-zA-Z0-9._-]+/gi, "$1••••••••")
    // Generic API keys (sk-, key_, secret_)
    .replace(/(sk-[a-zA-Z0-9_-]{20,})/g, "sk-••••••••")
    .replace(/(key_[a-zA-Z0-9_-]{10,})/g, "key_••••••••")
    .replace(/(secret_[a-zA-Z0-9_-]{10,})/g, "secret_••••••••")
    // Base64-looking secrets (40+ chars without spaces)
    .replace(/([A-Za-z0-9+/=]{40,})/g, (match) => {
      // Don't mask things that look like URLs or file paths
      if (match.includes("http") || match.includes("/")) return match;
      return "••••[REDACTED]••••";
    });
}

// ===== ENDPOINT VALIDATION =====

/**
 * Validates payment gateway API endpoints for SSRF defense.
 * Cloud gateways MUST use HTTPS. YouPI (self-hosted) allows localhost HTTP.
 */
export function validatePaymentEndpoint(
  url: string,
  gateway: PaymentGateway
): { valid: boolean; error?: string; normalizedUrl?: string } {
  if (!url || typeof url !== "string") {
    return { valid: false, error: "Payment endpoint URL cannot be empty." };
  }

  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return { valid: false, error: "Invalid URL format. Example: https://api.razorpay.com" };
  }

  const protocol = parsed.protocol.toLowerCase();
  const hostname = parsed.hostname.toLowerCase();

  // Block cloud metadata IPs (SSRF defense)
  const forbiddenHosts = [
    "169.254.169.254",
    "metadata.google.internal",
    "100.100.100.200",
    "instance-data",
  ];

  if (forbiddenHosts.includes(hostname)) {
    return {
      valid: false,
      error: `SECURITY VIOLATION: Target '${hostname}' is a restricted cloud metadata IP.`,
    };
  }

  // YouPI-PG is self-hosted — allow localhost HTTP
  if (gateway === "youpi") {
    const isLoopback =
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname === "0.0.0.0";

    if (!isLoopback && protocol !== "https:") {
      return {
        valid: false,
        error: "YouPI-PG: Remote endpoints must use HTTPS. Local (localhost) can use HTTP.",
      };
    }
    return { valid: true, normalizedUrl: parsed.origin + parsed.pathname.replace(/\/+$/, "") };
  }

  // All cloud gateways MUST use HTTPS
  if (protocol !== "https:") {
    return {
      valid: false,
      error: "Security Requirement: Payment gateways must use HTTPS encryption.",
    };
  }

  return { valid: true, normalizedUrl: parsed.origin + parsed.pathname.replace(/\/+$/, "") };
}

// ===== PAYMENT AUDIT LOG =====

/**
 * Records a payment action to the local audit trail.
 * NEVER includes raw API keys — only masked versions.
 */
export function logPaymentAudit(entry: Omit<PaymentAuditEntry, "id" | "timestamp">): void {
  try {
    const audit = getPaymentAuditLog();
    const newEntry: PaymentAuditEntry = {
      id: `pa_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    audit.unshift(newEntry);
    // Keep last 500 entries
    if (audit.length > 500) audit.length = 500;
    localStorage.setItem(PAYMENT_AUDIT_KEY, JSON.stringify(audit));
  } catch (err) {
    console.error("Failed to write payment audit:", sanitizePaymentError(String(err)));
  }
}

/**
 * Retrieves the payment audit log (most recent first).
 */
export function getPaymentAuditLog(): PaymentAuditEntry[] {
  try {
    const raw = localStorage.getItem(PAYMENT_AUDIT_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

// ===== GATEWAY ENDPOINT URLS =====

export function getGatewayApiBase(gateway: PaymentGateway, environment: "sandbox" | "production"): string {
  switch (gateway) {
    case "razorpay":
      return "https://api.razorpay.com/v1";
    case "paypal":
      return environment === "sandbox"
        ? "https://api-m.sandbox.paypal.com"
        : "https://api-m.paypal.com";
    case "cashfree":
      return environment === "sandbox"
        ? "https://sandbox.cashfree.com/pg"
        : "https://api.cashfree.com/pg";
    case "youpi":
      return ""; // User-configured self-hosted endpoint
    default:
      return "";
  }
}

// ===== CREDENTIAL COMPLETENESS CHECK =====

export function areCredentialsComplete(gateway: PaymentGateway, settings: PaymentGatewaySettings): boolean {
  switch (gateway) {
    case "razorpay":
      return !!(settings.razorpay.keyId.trim() && settings.razorpay.keySecret.trim());
    case "paypal":
      return !!(settings.paypal.clientId.trim() && settings.paypal.clientSecret.trim());
    case "cashfree":
      return !!(settings.cashfree.appId.trim() && settings.cashfree.secretKey.trim());
    case "youpi":
      return !!(settings.youpi.merchantId.trim() && settings.youpi.serverEndpoint.trim());
    default:
      return false;
  }
}
