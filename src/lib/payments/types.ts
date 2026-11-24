/**
 * AutoXcloser — Payment Gateway Types & Security Interfaces
 * 
 * Supports: Razorpay, PayPal, Cashfree, YouPI-PG (experimental 0% fee UPI gateway)
 * ALL credential fields initialize EMPTY — users configure their own keys.
 * API keys are NEVER hardcoded, logged, or exposed.
 */

export type PaymentGateway = "razorpay" | "paypal" | "cashfree" | "youpi";

export type PaymentEnvironment = "sandbox" | "production";

export interface RazorpayCredentials {
  keyId: string;        // User's Razorpay Key ID (rzp_live_xxx or rzp_test_xxx)
  keySecret: string;    // User's Razorpay Key Secret
  environment: PaymentEnvironment;
}

export interface PayPalCredentials {
  clientId: string;     // User's PayPal Client ID
  clientSecret: string; // User's PayPal Client Secret
  environment: PaymentEnvironment;
}

export interface CashfreeCredentials {
  appId: string;        // User's Cashfree App ID
  secretKey: string;    // User's Cashfree Secret Key
  environment: PaymentEnvironment;
}

export interface YouPICredentials {
  merchantId: string;       // YouPI merchant identifier
  webhookSecret: string;    // Webhook HMAC verification secret
  serverEndpoint: string;   // Self-hosted YouPI server URL (e.g. http://localhost:4242)
  environment: PaymentEnvironment;
}

export interface PaymentGatewayConfig {
  gateway: PaymentGateway;
  isEnabled: boolean;
  isConfigured: boolean;
  lastTestedAt: string | null;
  testResult: "success" | "failed" | "untested";
}

export interface PaymentGatewaySettings {
  activeGateway: PaymentGateway | null;
  razorpay: RazorpayCredentials;
  paypal: PayPalCredentials;
  cashfree: CashfreeCredentials;
  youpi: YouPICredentials;
  gateways: Record<PaymentGateway, PaymentGatewayConfig>;
}

// === Payment Link & Order Types ===

export interface PaymentLinkRequest {
  invoiceId: string;
  clientName: string;
  clientEmail: string;
  amount: number;
  currency: string;
  description: string;
  notes?: string;
  dueDate?: string;
}

export interface PaymentLinkResponse {
  gateway: PaymentGateway;
  linkId: string;
  linkUrl: string;
  shortUrl?: string;
  amount: number;
  currency: string;
  status: "created" | "active" | "expired" | "paid" | "cancelled";
  createdAt: string;
  expiresAt?: string;
}

export interface PaymentVerificationResult {
  verified: boolean;
  gateway: PaymentGateway;
  transactionId: string;
  orderId: string;
  amount: number;
  currency: string;
  status: "captured" | "authorized" | "failed" | "refunded" | "pending";
  method: string; // "upi", "card", "netbanking", "wallet", etc.
  paidAt: string;
  gatewayFee?: number;
  taxOnFee?: number;
  settlementAmount?: number;
}

export interface PaymentRecord {
  id: string;
  invoiceId: string;
  gateway: PaymentGateway;
  transactionId: string;
  linkId?: string;
  amount: number;
  currency: string;
  status: "pending" | "captured" | "failed" | "refunded";
  method: string;
  gatewayFee: number;
  netAmount: number;
  paidAt: string;
  createdAt: string;
  metadata?: Record<string, string>;
}

// === Audit & Security Types ===

export interface PaymentAuditEntry {
  id: string;
  timestamp: string;
  action: "link_created" | "payment_verified" | "refund_initiated" | "config_changed" | "test_connection";
  gateway: PaymentGateway;
  invoiceId?: string;
  amount?: number;
  currency?: string;
  status: "success" | "failed";
  details: string;
  // NEVER store actual keys — only masked versions
  maskedCredential?: string;
}

// === Default Empty Settings (NEVER pre-filled with real keys) ===

export const DEFAULT_PAYMENT_SETTINGS: PaymentGatewaySettings = {
  activeGateway: null,
  razorpay: {
    keyId: "",
    keySecret: "",
    environment: "sandbox",
  },
  paypal: {
    clientId: "",
    clientSecret: "",
    environment: "sandbox",
  },
  cashfree: {
    appId: "",
    secretKey: "",
    environment: "sandbox",
  },
  youpi: {
    merchantId: "",
    webhookSecret: "",
    serverEndpoint: "",
    environment: "sandbox",
  },
  gateways: {
    razorpay: { gateway: "razorpay", isEnabled: false, isConfigured: false, lastTestedAt: null, testResult: "untested" },
    paypal: { gateway: "paypal", isEnabled: false, isConfigured: false, lastTestedAt: null, testResult: "untested" },
    cashfree: { gateway: "cashfree", isEnabled: false, isConfigured: false, lastTestedAt: null, testResult: "untested" },
    youpi: { gateway: "youpi", isEnabled: false, isConfigured: false, lastTestedAt: null, testResult: "untested" },
  },
};
