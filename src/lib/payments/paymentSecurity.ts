/**
 * AutoXcloser — Payment Security Layer
 *
 * Desktop Mode (.exe): Stores payment gateway credentials in the Rust OS-CSPRNG
 * AES-256-GCM Vault (%LOCALAPPDATA%\AutoXcloser\secrets_vault.enc), isolated outside WebView storage.
 * Browser Preview Mode: Fallback WebCrypto AES-256-GCM storage.
 *
 * Masks keys for UI display, strips ALL secrets from error messages,
 * validates payment endpoints against SSRF, and maintains an audit trail.
 */

import type { PaymentGateway, PaymentAuditEntry, PaymentGatewaySettings } from "./types";
import { DEFAULT_PAYMENT_SETTINGS } from "./types";
import { desktopVaultGet, desktopVaultSet, isTauriDesktop } from "../secureBridge";

const PAYMENT_STORAGE_KEY = "axc_payment_config_encrypted";
const PAYMENT_VAULT_KEY = "axc_payment_credentials_vault";
const PAYMENT_AUDIT_KEY = "axc_payment_audit";
const ENCRYPTION_SALT = "AutoXcloser-PaymentVault-2026";

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function deriveBrowserFallbackKey(): Promise<CryptoKey> {
  const encoder = new TextEncoder();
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
 * Encrypts payment settings into Rust OS Vault (Desktop) or WebCrypto fallback (Browser).
 */
export async function encryptAndStorePaymentSettings(settings: PaymentGatewaySettings): Promise<void> {
  try {
    const plaintextJson = JSON.stringify(settings);

    if (isTauriDesktop()) {
      await desktopVaultSet(PAYMENT_VAULT_KEY, plaintextJson);
      localStorage.removeItem(PAYMENT_STORAGE_KEY);
      return;
    }

    const key = await deriveBrowserFallbackKey();
    const encoder = new TextEncoder();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      encoder.encode(plaintextJson)
    );

    const combined = new Uint8Array(iv.length + new Uint8Array(ciphertext).length);
    combined.set(iv, 0);
    combined.set(new Uint8Array(ciphertext), iv.length);
    localStorage.setItem(PAYMENT_STORAGE_KEY, bytesToBase64(combined));
  } catch (err) {
    console.error("Failed to store payment settings:", sanitizePaymentError(String(err)));
    throw new Error("Failed to securely save payment settings.");
  }
}

/**
 * Loads decrypted payment settings from Rust OS Vault (Desktop) or WebCrypto fallback (Browser).
 */
export async function decryptPaymentSettings(): Promise<PaymentGatewaySettings> {
  try {
    if (isTauriDesktop()) {
      const vaultJson = await desktopVaultGet(PAYMENT_VAULT_KEY);
      if (vaultJson) {
        const parsed = JSON.parse(vaultJson);
        return mergePaymentSettings(parsed);
      }
    }

    const stored = localStorage.getItem(PAYMENT_STORAGE_KEY);
    if (!stored) return mergePaymentSettings({});

    const key = await deriveBrowserFallbackKey();
    const bin = atob(stored);
    const combined = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) combined[i] = bin.charCodeAt(i);

    const iv = combined.slice(0, 12);
    const ciphertext = combined.slice(12);

    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      key,
      ciphertext
    );

    const decoded = new TextDecoder().decode(plaintext);
    const parsed = mergePaymentSettings(JSON.parse(decoded));

    // Migrate legacy localStorage entry into OS Vault on desktop
    if (isTauriDesktop()) {
      await desktopVaultSet(PAYMENT_VAULT_KEY, JSON.stringify(parsed));
      localStorage.removeItem(PAYMENT_STORAGE_KEY);
    }
    return parsed;
  } catch {
    return mergePaymentSettings({});
  }
}

function mergePaymentSettings(parsed: any): PaymentGatewaySettings {
  return {
    activeGateway: parsed?.activeGateway ?? null,
    razorpay: { ...DEFAULT_PAYMENT_SETTINGS.razorpay, ...(parsed?.razorpay || {}) },
    paypal: { ...DEFAULT_PAYMENT_SETTINGS.paypal, ...(parsed?.paypal || {}) },
    cashfree: { ...DEFAULT_PAYMENT_SETTINGS.cashfree, ...(parsed?.cashfree || {}) },
    youpi: { ...DEFAULT_PAYMENT_SETTINGS.youpi, ...(parsed?.youpi || {}) },
    gateways: {
      razorpay: { ...DEFAULT_PAYMENT_SETTINGS.gateways.razorpay, ...(parsed?.gateways?.razorpay || {}) },
      paypal: { ...DEFAULT_PAYMENT_SETTINGS.gateways.paypal, ...(parsed?.gateways?.paypal || {}) },
      cashfree: { ...DEFAULT_PAYMENT_SETTINGS.gateways.cashfree, ...(parsed?.gateways?.cashfree || {}) },
      youpi: { ...DEFAULT_PAYMENT_SETTINGS.gateways.youpi, ...(parsed?.gateways?.youpi || {}) },
    },
  };
}

// ===== CREDENTIAL MASKING =====

export function maskPaymentKey(key?: string): string {
  if (!key || key.trim().length === 0) return "Not Configured";
  const trimmed = key.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}${"•".repeat(Math.min(trimmed.length - 8, 12))}${trimmed.slice(-4)}`;
}

/**
 * Strips ALL payment, OAuth, and auth credentials from error strings before display.
 */
export function sanitizePaymentError(errorText: string): string {
  if (!errorText) return "Unknown payment error";
  return errorText
    .replace(/(rzp_(?:live|test)_[a-zA-Z0-9]{8,})/g, "rzp_••••••••")
    .replace(/(cfsk_(?:ma|test)_[a-zA-Z0-9_-]{8,})/gi, "cfsk_••••••••")
    .replace(/(ya29\.[a-zA-Z0-9._-]{10,})/g, "ya29.••••••••")
    .replace(/(1\/\/[a-zA-Z0-9._/-]{10,})/g, "1//••••••••")
    .replace(/(Bearer\s+)[a-zA-Z0-9._-]+/gi, "$1••••••••")
    .replace(/(Basic\s+)[a-zA-Z0-9+/=_-]+/gi, "$1••••••••")
    .replace(/(x-client-secret\s*[:=]\s*)[^\s,;]+/gi, "$1••••••••")
    .replace(/(x-webhook-secret\s*[:=]\s*)[^\s,;]+/gi, "$1••••••••")
    .replace(/(sk-[a-zA-Z0-9_-]{12,})/g, "sk-••••••••")
    .replace(/(key_[a-zA-Z0-9_-]{8,})/g, "key_••••••••")
    .replace(/(secret_[a-zA-Z0-9_-]{8,})/g, "secret_••••••••")
    .replace(/(AQ\.[a-zA-Z0-9._-]{10,})/g, "AQ.••••••••")
    .replace(/([A-Za-z0-9+/_-]{32,}={0,2})/g, (match) => {
      if (match.includes("http") || match.startsWith("/")) return match;
      return "••••[REDACTED]••••";
    });
}

// ===== ENDPOINT VALIDATION =====

function isRestrictedHost(rawHostname: string): boolean {
  const host = rawHostname.trim().replace(/\.+$/, "").toLowerCase();
  const cleanHost = host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;

  if (["localhost", "metadata.google.internal", "instance-data", "0.0.0.0", "::", "::1"].includes(cleanHost)) {
    return true;
  }

  if (cleanHost.includes(":")) {
    if (
      cleanHost.startsWith("fc") ||
      cleanHost.startsWith("fd") ||
      cleanHost.startsWith("fe80:") ||
      cleanHost.startsWith("::ffff:127.") ||
      cleanHost.startsWith("::ffff:10.") ||
      cleanHost.startsWith("::ffff:169.254.") ||
      cleanHost.startsWith("::ffff:192.168.")
    ) {
      return true;
    }
  }

  const ipv4Match = cleanHost.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

/**
 * Validates payment gateway API endpoints for SSRF defense.
 * Cloud gateways MUST use HTTPS and non-internal targets.
 * YouPI (self-hosted) allows localhost HTTP or public HTTPS.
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
    return { valid: false, error: "Invalid URL format. Example: http://localhost:4242" };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: "Security violation: Embedded credentials in URL are prohibited." };
  }

  const protocol = parsed.protocol.toLowerCase();
  const hostname = parsed.hostname.toLowerCase().replace(/\.+$/, "");

  if (gateway === "youpi") {
    const isLoopback =
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname === "[::1]";

    if (isLoopback) {
      if (protocol !== "http:" && protocol !== "https:") {
        return { valid: false, error: "YouPI-PG local endpoint must use HTTP or HTTPS." };
      }
      return { valid: true, normalizedUrl: parsed.origin + parsed.pathname.replace(/\/+$/, "") };
    }

    if (protocol !== "https:" || isRestrictedHost(hostname)) {
      return {
        valid: false,
        error: "YouPI-PG remote endpoints must use HTTPS and cannot target private/metadata IPs.",
      };
    }
    return { valid: true, normalizedUrl: parsed.origin + parsed.pathname.replace(/\/+$/, "") };
  }

  if (protocol !== "https:" || isRestrictedHost(hostname)) {
    return {
      valid: false,
      error: "Security Requirement: Payment gateways must use public HTTPS endpoints.",
    };
  }

  return { valid: true, normalizedUrl: parsed.origin + parsed.pathname.replace(/\/+$/, "") };
}

// ===== PAYMENT AUDIT LOG =====

export function logPaymentAudit(entry: Omit<PaymentAuditEntry, "id" | "timestamp">): void {
  try {
    const audit = getPaymentAuditLog();
    const newEntry: PaymentAuditEntry = {
      id: `pa_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
      ...entry,
      details: sanitizePaymentError(entry.details),
    };
    audit.unshift(newEntry);
    if (audit.length > 500) audit.length = 500;
    localStorage.setItem(PAYMENT_AUDIT_KEY, JSON.stringify(audit));
  } catch (err) {
    console.error("Failed to write payment audit:", sanitizePaymentError(String(err)));
  }
}

export function getPaymentAuditLog(): PaymentAuditEntry[] {
  try {
    const raw = localStorage.getItem(PAYMENT_AUDIT_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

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
      return "";
    default:
      return "";
  }
}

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
