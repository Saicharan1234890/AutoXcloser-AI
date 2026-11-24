/**
 * AutoXcloser — Payment Gateway Adapters & Store
 *
 * Universal payment engine supporting 4 gateways:
 *   1. Razorpay (India — Payment Links API)
 *   2. PayPal   (Global — Checkout Orders API)
 *   3. Cashfree (India — Payment Links + Orders API)
 *   4. YouPI-PG (Experimental — Self-hosted 0% fee UPI gateway)
 *
 * Security & correctness guarantees:
 * - Routed through Rust SSRF-safe HTTP bridge in Desktop EXE (no CORS blockers).
 * - Credentials stored in Rust OS Vault (AES-256-GCM + OsRng key).
 * - Amount/currency binding checked on verification before marking paid.
 * - UTF-8 safe Basic Auth encoding + URL-encoded resource IDs.
 */

import type {
  PaymentGateway,
  PaymentGatewaySettings,
  PaymentLinkRequest,
  PaymentLinkResponse,
  PaymentVerificationResult,
  PaymentRecord,
} from "./types";
import {
  encryptAndStorePaymentSettings,
  decryptPaymentSettings,
  sanitizePaymentError,
  maskPaymentKey,
  logPaymentAudit,
  getGatewayApiBase,
  areCredentialsComplete,
  validatePaymentEndpoint,
} from "./paymentSecurity";
import { secureHttpFetch } from "../secureBridge";

const PAYMENT_RECORDS_KEY = "axc_payment_records";
const PAYMENT_LINKS_KEY = "axc_payment_links";

function utf8Base64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

// ===== SETTINGS MANAGEMENT =====

let cachedSettings: PaymentGatewaySettings | null = null;

export async function getPaymentSettings(): Promise<PaymentGatewaySettings> {
  if (cachedSettings) return cachedSettings;
  cachedSettings = await decryptPaymentSettings();
  return cachedSettings;
}

export async function savePaymentSettings(settings: PaymentGatewaySettings): Promise<void> {
  for (const gw of ["razorpay", "paypal", "cashfree", "youpi"] as PaymentGateway[]) {
    settings.gateways[gw].isConfigured = areCredentialsComplete(gw, settings);
  }
  cachedSettings = settings;
  await encryptAndStorePaymentSettings(settings);
  logPaymentAudit({
    action: "config_changed",
    gateway: settings.activeGateway || "razorpay",
    status: "success",
    details: "Payment gateway configuration updated.",
  });
}

// ===== PAYMENT RECORDS =====

function getPaymentRecords(): PaymentRecord[] {
  try {
    const raw = localStorage.getItem(PAYMENT_RECORDS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function savePaymentRecord(record: PaymentRecord): void {
  const records = getPaymentRecords();
  records.unshift(record);
  if (records.length > 1000) records.length = 1000;
  localStorage.setItem(PAYMENT_RECORDS_KEY, JSON.stringify(records));
}

export function listPaymentRecords(invoiceId?: string): PaymentRecord[] {
  const records = getPaymentRecords();
  if (invoiceId) return records.filter((r) => r.invoiceId === invoiceId);
  return records;
}

// ===== PAYMENT LINKS STORAGE =====

function getStoredPaymentLinks(): PaymentLinkResponse[] {
  try {
    const raw = localStorage.getItem(PAYMENT_LINKS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function savePaymentLink(link: PaymentLinkResponse): void {
  const links = getStoredPaymentLinks();
  links.unshift(link);
  if (links.length > 500) links.length = 500;
  localStorage.setItem(PAYMENT_LINKS_KEY, JSON.stringify(links));
}

export function listPaymentLinks(): PaymentLinkResponse[] {
  return getStoredPaymentLinks();
}

function parseOptionalDueUnix(dueDate?: string): number | undefined {
  if (!dueDate) return undefined;
  const ts = Date.parse(dueDate);
  if (!Number.isFinite(ts)) return undefined;
  const secs = Math.floor(ts / 1000) + 86400;
  return secs > Math.floor(Date.now() / 1000) ? secs : undefined;
}

function parseOptionalDueIso(dueDate?: string): string | undefined {
  if (!dueDate) return undefined;
  const d = new Date(`${dueDate}T23:59:59Z`);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString();
}

// ===== GATEWAY ADAPTER: RAZORPAY =====

async function razorpayCreatePaymentLink(
  request: PaymentLinkRequest,
  settings: PaymentGatewaySettings
): Promise<PaymentLinkResponse> {
  const baseUrl = getGatewayApiBase("razorpay", settings.razorpay.environment);
  const auth = utf8Base64(`${settings.razorpay.keyId}:${settings.razorpay.keySecret}`);

  const body = {
    amount: Math.round(request.amount * 100),
    currency: request.currency,
    description: request.description,
    customer: {
      name: request.clientName,
      email: request.clientEmail || undefined,
    },
    notify: { sms: false, email: Boolean(request.clientEmail) },
    reminder_enable: true,
    notes: {
      invoice_id: request.invoiceId,
      source: "AutoXcloser CRM",
    },
    expire_by: parseOptionalDueUnix(request.dueDate),
  };

  const response = await secureHttpFetch(`${baseUrl}/payment_links`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Basic ${auth}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Razorpay Error (${response.status}): ${sanitizePaymentError(response.body)}`);
  }

  const data = JSON.parse(response.body);
  return {
    gateway: "razorpay",
    linkId: data.id,
    linkUrl: data.short_url || data.url || "",
    shortUrl: data.short_url,
    amount: request.amount,
    currency: request.currency,
    status: "created",
    createdAt: new Date().toISOString(),
    expiresAt: data.expire_by ? new Date(data.expire_by * 1000).toISOString() : undefined,
  };
}

async function razorpayCheckPaymentStatus(
  linkId: string,
  settings: PaymentGatewaySettings
): Promise<PaymentVerificationResult | null> {
  const baseUrl = getGatewayApiBase("razorpay", settings.razorpay.environment);
  const auth = utf8Base64(`${settings.razorpay.keyId}:${settings.razorpay.keySecret}`);

  const response = await secureHttpFetch(
    `${baseUrl}/payment_links/${encodeURIComponent(linkId)}`,
    {
      method: "GET",
      headers: { Authorization: `Basic ${auth}` },
    }
  );

  if (!response.ok) return null;
  const data = JSON.parse(response.body);

  if (data.status !== "paid") return null;

  const payment = data.payments?.items?.[0];
  return {
    verified: true,
    gateway: "razorpay",
    transactionId: payment?.id || data.id,
    orderId: data.id,
    amount: Number(data.amount_paid ?? data.amount ?? 0) / 100,
    currency: data.currency || "INR",
    status: "captured",
    method: payment?.method || "razorpay",
    paidAt: payment?.created_at
      ? new Date(payment.created_at * 1000).toISOString()
      : new Date().toISOString(),
  };
}

// ===== GATEWAY ADAPTER: PAYPAL =====

async function paypalGetAccessToken(settings: PaymentGatewaySettings): Promise<string> {
  const baseUrl = getGatewayApiBase("paypal", settings.paypal.environment);
  const auth = utf8Base64(`${settings.paypal.clientId}:${settings.paypal.clientSecret}`);

  const response = await secureHttpFetch(`${baseUrl}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });

  if (!response.ok) {
    throw new Error(`PayPal Auth Error (${response.status}): ${sanitizePaymentError(response.body)}`);
  }

  const data = JSON.parse(response.body);
  return data.access_token;
}

async function paypalCreatePaymentLink(
  request: PaymentLinkRequest,
  settings: PaymentGatewaySettings
): Promise<PaymentLinkResponse> {
  const baseUrl = getGatewayApiBase("paypal", settings.paypal.environment);
  const accessToken = await paypalGetAccessToken(settings);

  // NOTE: Do NOT set purchase_units[0].payee to clientEmail (payee is the merchant recipient!)
  const body = {
    intent: "CAPTURE",
    purchase_units: [
      {
        reference_id: request.invoiceId,
        description: request.description,
        amount: {
          currency_code: request.currency,
          value: request.amount.toFixed(2),
        },
      },
    ],
    ...(request.clientEmail
      ? { payer: { email_address: request.clientEmail } }
      : {}),
    application_context: {
      brand_name: "AutoXcloser CRM",
    },
  };

  const response = await secureHttpFetch(`${baseUrl}/v2/checkout/orders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`PayPal Error (${response.status}): ${sanitizePaymentError(response.body)}`);
  }

  const data = JSON.parse(response.body);
  const approvalLink = data.links?.find((l: any) => l.rel === "approve")?.href || "";

  return {
    gateway: "paypal",
    linkId: data.id,
    linkUrl: approvalLink,
    amount: request.amount,
    currency: request.currency,
    status: "created",
    createdAt: new Date().toISOString(),
  };
}

async function paypalCheckPaymentStatus(
  orderId: string,
  settings: PaymentGatewaySettings
): Promise<PaymentVerificationResult | null> {
  const baseUrl = getGatewayApiBase("paypal", settings.paypal.environment);
  const accessToken = await paypalGetAccessToken(settings);

  const response = await secureHttpFetch(
    `${baseUrl}/v2/checkout/orders/${encodeURIComponent(orderId)}`,
    {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!response.ok) return null;
  const data = JSON.parse(response.body);

  if (data.status !== "COMPLETED") return null;

  const capture = data.purchase_units?.[0]?.payments?.captures?.[0];
  return {
    verified: true,
    gateway: "paypal",
    transactionId: capture?.id || data.id,
    orderId: data.id,
    amount: parseFloat(capture?.amount?.value || "0"),
    currency: capture?.amount?.currency_code || data.purchase_units?.[0]?.amount?.currency_code || "USD",
    status: "captured",
    method: "paypal",
    paidAt: capture?.create_time || new Date().toISOString(),
  };
}

// ===== GATEWAY ADAPTER: CASHFREE =====

async function cashfreeCreatePaymentLink(
  request: PaymentLinkRequest,
  settings: PaymentGatewaySettings
): Promise<PaymentLinkResponse> {
  const baseUrl = getGatewayApiBase("cashfree", settings.cashfree.environment);
  const apiVersion = "2023-08-01";

  const body = {
    link_id: `axc_${Date.now()}`,
    link_amount: request.amount,
    link_currency: request.currency,
    link_purpose: request.description,
    customer_details: {
      customer_name: request.clientName,
      customer_email: request.clientEmail || undefined,
    },
    link_notify: { send_email: Boolean(request.clientEmail) },
    link_meta: {
      invoice_id: request.invoiceId,
    },
    link_expiry_time: parseOptionalDueIso(request.dueDate),
  };

  const response = await secureHttpFetch(`${baseUrl}/links`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-client-id": settings.cashfree.appId,
      "x-client-secret": settings.cashfree.secretKey,
      "x-api-version": apiVersion,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Cashfree Error (${response.status}): ${sanitizePaymentError(response.body)}`);
  }

  const data = JSON.parse(response.body);
  return {
    gateway: "cashfree",
    linkId: data.link_id || body.link_id,
    linkUrl: data.link_url || "",
    amount: request.amount,
    currency: request.currency,
    status: "created",
    createdAt: new Date().toISOString(),
    expiresAt: data.link_expiry_time,
  };
}

async function cashfreeCheckPaymentStatus(
  linkId: string,
  settings: PaymentGatewaySettings
): Promise<PaymentVerificationResult | null> {
  const baseUrl = getGatewayApiBase("cashfree", settings.cashfree.environment);
  const apiVersion = "2023-08-01";

  const response = await secureHttpFetch(
    `${baseUrl}/links/${encodeURIComponent(linkId)}`,
    {
      method: "GET",
      headers: {
        "x-client-id": settings.cashfree.appId,
        "x-client-secret": settings.cashfree.secretKey,
        "x-api-version": apiVersion,
      },
    }
  );

  if (!response.ok) return null;
  const data = JSON.parse(response.body);

  if (data.link_status !== "PAID") return null;

  return {
    verified: true,
    gateway: "cashfree",
    transactionId: data.link_id,
    orderId: data.link_id,
    amount: Number(data.link_amount_paid || 0),
    currency: data.link_currency || "INR",
    status: "captured",
    method: "cashfree",
    paidAt: new Date().toISOString(),
  };
}

// ===== GATEWAY ADAPTER: YOUPI-PG (Experimental 0% Fee UPI) =====

async function youpiCreatePaymentLink(
  request: PaymentLinkRequest,
  settings: PaymentGatewaySettings
): Promise<PaymentLinkResponse> {
  const check = validatePaymentEndpoint(settings.youpi.serverEndpoint, "youpi");
  if (!check.valid || !check.normalizedUrl) {
    throw new Error(check.error || "Invalid YouPI-PG endpoint URL.");
  }
  const endpoint = check.normalizedUrl;

  const body = {
    merchant_id: settings.youpi.merchantId,
    amount: request.amount,
    currency: request.currency || "INR",
    description: request.description,
    customer_name: request.clientName,
    customer_email: request.clientEmail,
    reference_id: request.invoiceId,
    metadata: { source: "AutoXcloser CRM" },
  };

  const response = await secureHttpFetch(`${endpoint}/api/v1/payment-sessions`, {
    method: "POST",
    allowLoopbackHttp: true,
    headers: {
      "Content-Type": "application/json",
      "X-Merchant-Id": settings.youpi.merchantId,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`YouPI-PG Error (${response.status}): ${sanitizePaymentError(response.body)}`);
  }

  const data = JSON.parse(response.body);
  return {
    gateway: "youpi",
    linkId: data.session_id || data.id || `youpi_${Date.now()}`,
    linkUrl: data.payment_url || data.qr_url || `${endpoint}/pay/${encodeURIComponent(data.session_id || "")}`,
    amount: request.amount,
    currency: request.currency || "INR",
    status: "created",
    createdAt: new Date().toISOString(),
  };
}

async function youpiCheckPaymentStatus(
  sessionId: string,
  settings: PaymentGatewaySettings
): Promise<PaymentVerificationResult | null> {
  const check = validatePaymentEndpoint(settings.youpi.serverEndpoint, "youpi");
  if (!check.valid || !check.normalizedUrl) return null;
  const endpoint = check.normalizedUrl;

  const response = await secureHttpFetch(
    `${endpoint}/api/v1/payment-sessions/${encodeURIComponent(sessionId)}`,
    {
      method: "GET",
      allowLoopbackHttp: true,
      headers: {
        "X-Merchant-Id": settings.youpi.merchantId,
      },
    }
  );

  if (!response.ok) return null;
  const data = JSON.parse(response.body);

  if (data.status !== "PAID" && data.status !== "captured") return null;

  return {
    verified: true,
    gateway: "youpi",
    transactionId: data.utr || data.transaction_id || sessionId,
    orderId: sessionId,
    amount: Number(data.amount || 0),
    currency: data.currency || "INR",
    status: "captured",
    method: "upi",
    paidAt: data.paid_at || new Date().toISOString(),
    gatewayFee: 0,
    settlementAmount: Number(data.amount || 0),
  };
}

// ===== UNIVERSAL PAYMENT ENGINE =====

export async function createPaymentLink(
  request: PaymentLinkRequest,
  gateway?: PaymentGateway
): Promise<PaymentLinkResponse> {
  if (!Number.isFinite(request.amount) || request.amount <= 0) {
    throw new Error("Payment amount must be a positive finite number.");
  }

  const settings = await getPaymentSettings();
  const gw = gateway || settings.activeGateway;

  if (!gw) {
    throw new Error("No payment gateway configured. Go to Payment Gateways to set up.");
  }

  if (!areCredentialsComplete(gw, settings)) {
    throw new Error(`${gw} credentials are incomplete. Please configure your API keys first.`);
  }

  let result: PaymentLinkResponse;

  switch (gw) {
    case "razorpay":
      result = await razorpayCreatePaymentLink(request, settings);
      break;
    case "paypal":
      result = await paypalCreatePaymentLink(request, settings);
      break;
    case "cashfree":
      result = await cashfreeCreatePaymentLink(request, settings);
      break;
    case "youpi":
      result = await youpiCreatePaymentLink(request, settings);
      break;
    default:
      throw new Error(`Unsupported payment gateway: ${gw}`);
  }

  savePaymentLink(result);

  logPaymentAudit({
    action: "link_created",
    gateway: gw,
    invoiceId: request.invoiceId,
    amount: request.amount,
    currency: request.currency,
    status: "success",
    details: `Payment link created: ${result.linkId}`,
    maskedCredential: maskPaymentKey(
      gw === "razorpay" ? settings.razorpay.keyId :
      gw === "paypal" ? settings.paypal.clientId :
      gw === "cashfree" ? settings.cashfree.appId :
      settings.youpi.merchantId
    ),
  });

  return result;
}

export async function checkPaymentStatus(
  linkId: string,
  gateway: PaymentGateway,
  expected?: { invoiceId: string; amount: number; currency: string }
): Promise<PaymentVerificationResult | null> {
  const settings = await getPaymentSettings();

  let result: PaymentVerificationResult | null = null;

  switch (gateway) {
    case "razorpay":
      result = await razorpayCheckPaymentStatus(linkId, settings);
      break;
    case "paypal":
      result = await paypalCheckPaymentStatus(linkId, settings);
      break;
    case "cashfree":
      result = await cashfreeCheckPaymentStatus(linkId, settings);
      break;
    case "youpi":
      result = await youpiCheckPaymentStatus(linkId, settings);
      break;
  }

  if (result && expected) {
    const amountMatches = Number.isFinite(result.amount) && result.amount >= expected.amount - 0.01;
    const currencyMatches = result.currency.toUpperCase() === expected.currency.toUpperCase();
    if (!amountMatches || !currencyMatches) {
      logPaymentAudit({
        action: "payment_verified",
        gateway,
        invoiceId: expected.invoiceId,
        amount: result.amount,
        currency: result.currency,
        status: "failed",
        details: `Payment mismatch rejected: paid ${result.currency} ${result.amount} vs expected ${expected.currency} ${expected.amount}`,
      });
      return null;
    }
  }

  if (result) {
    savePaymentRecord({
      id: `pr_${Date.now()}`,
      invoiceId: expected?.invoiceId || "",
      gateway,
      transactionId: result.transactionId,
      linkId,
      amount: result.amount,
      currency: result.currency,
      status: "captured",
      method: result.method,
      gatewayFee: result.gatewayFee || 0,
      netAmount: result.settlementAmount || result.amount,
      paidAt: result.paidAt,
      createdAt: new Date().toISOString(),
    });

    logPaymentAudit({
      action: "payment_verified",
      gateway,
      invoiceId: expected?.invoiceId,
      amount: result.amount,
      currency: result.currency,
      status: "success",
      details: `Payment verified: ${result.transactionId} via ${result.method}`,
    });
  }

  return result;
}

export async function testGatewayConnection(gateway: PaymentGateway): Promise<{
  success: boolean;
  message: string;
  latencyMs: number;
}> {
  const settings = await getPaymentSettings();
  const start = Date.now();

  try {
    if (!areCredentialsComplete(gateway, settings)) {
      return { success: false, message: "Credentials incomplete — please fill all required fields.", latencyMs: 0 };
    }

    switch (gateway) {
      case "razorpay": {
        const baseUrl = getGatewayApiBase("razorpay", settings.razorpay.environment);
        const auth = utf8Base64(`${settings.razorpay.keyId}:${settings.razorpay.keySecret}`);
        const res = await secureHttpFetch(`${baseUrl}/payments?count=1`, {
          method: "GET",
          headers: { Authorization: `Basic ${auth}` },
        });
        const latencyMs = Date.now() - start;
        if (res.ok) {
          return { success: true, message: "Razorpay connected successfully!", latencyMs };
        }
        return { success: false, message: `Razorpay returned HTTP ${res.status}. Check your credentials.`, latencyMs };
      }

      case "paypal": {
        const accessToken = await paypalGetAccessToken(settings);
        const latencyMs = Date.now() - start;
        if (accessToken) {
          return { success: true, message: "PayPal OAuth2 token obtained. Connected!", latencyMs };
        }
        return { success: false, message: "PayPal auth failed.", latencyMs };
      }

      case "cashfree": {
        const baseUrl = getGatewayApiBase("cashfree", settings.cashfree.environment);
        const res = await secureHttpFetch(`${baseUrl}/orders?count=1`, {
          method: "GET",
          headers: {
            "x-client-id": settings.cashfree.appId,
            "x-client-secret": settings.cashfree.secretKey,
            "x-api-version": "2023-08-01",
          },
        });
        const latencyMs = Date.now() - start;
        if (res.ok) {
          return { success: true, message: "Cashfree connected successfully!", latencyMs };
        }
        return { success: false, message: `Cashfree returned HTTP ${res.status}. Verify your App ID and Secret.`, latencyMs };
      }

      case "youpi": {
        const check = validatePaymentEndpoint(settings.youpi.serverEndpoint, "youpi");
        if (!check.valid || !check.normalizedUrl) {
          return { success: false, message: check.error || "Invalid YouPI-PG URL.", latencyMs: 0 };
        }
        const res = await secureHttpFetch(`${check.normalizedUrl}/api/v1/health`, {
          method: "GET",
          allowLoopbackHttp: true,
          headers: { "X-Merchant-Id": settings.youpi.merchantId },
        });
        const latencyMs = Date.now() - start;
        if (res.ok) {
          return { success: true, message: "YouPI-PG server is healthy! 0% fee UPI active.", latencyMs };
        }
        return { success: false, message: `YouPI-PG server returned HTTP ${res.status}. Is it running?`, latencyMs };
      }
    }

    return { success: false, message: "Unknown gateway.", latencyMs: Date.now() - start };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const msg = sanitizePaymentError(String(err));

    logPaymentAudit({
      action: "test_connection",
      gateway,
      status: "failed",
      details: `Connection test failed: ${msg}`,
    });

    return { success: false, message: `Connection failed: ${msg}`, latencyMs };
  }
}
