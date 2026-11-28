/**
 * AutoXcloser — Secure Desktop Bridge (Vault + SSRF-Proof HTTP Proxy)
 *
 * Inside Tauri Desktop (.exe):
 * - Secrets are encrypted by Rust (AES-256-GCM + OsRng key) outside WebView localStorage.
 * - HTTP calls to Payment Gateways, Google Drive, and AI providers run through Rust
 *   so WebView CORS never blocks APIs and DNS/IP SSRF validation is enforced on sockets.
 *
 * Inside Browser Preview:
 * - Falls back safely to browser fetch (with redirect: "error") and WebCrypto IndexedDB/localStorage.
 */

import { invoke } from "@tauri-apps/api/core";

export function isTauriDesktop(): boolean {
  return typeof window !== "undefined" && Boolean((window as any).__TAURI_INTERNALS__);
}

export interface SecureHttpResult {
  status: number;
  ok: boolean;
  body: string;
}

export async function secureHttpFetch(
  url: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    allowLoopbackHttp?: boolean;
    timeoutMs?: number;
  } = {}
): Promise<SecureHttpResult> {
  if (isTauriDesktop()) {
    return invoke<SecureHttpResult>("secure_http_request", {
      request: {
        url,
        method: options.method || "GET",
        headers: options.headers || {},
        body: options.body ?? null,
        allow_loopback_http: options.allowLoopbackHttp ?? false,
        timeout_ms: options.timeoutMs ?? 45000,
      },
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 45000);
  try {
    const resp = await fetch(url, {
      method: options.method || "GET",
      headers: options.headers,
      body: options.body,
      redirect: "error",
      signal: controller.signal,
    });
    const text = await resp.text();
    return { status: resp.status, ok: resp.ok, body: text };
  } finally {
    clearTimeout(timer);
  }
}

export async function desktopVaultSet(key: string, value: string): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  await invoke("vault_set_secret", { key, value });
  return true;
}

export async function desktopVaultGet(key: string): Promise<string | null> {
  if (!isTauriDesktop()) return null;
  return invoke<string | null>("vault_get_secret", { key });
}

export async function desktopVaultDelete(key: string): Promise<void> {
  if (!isTauriDesktop()) return;
  await invoke("vault_delete_secret", { key });
}

export async function openExternalHttpsUrl(url: string): Promise<void> {
  if (isTauriDesktop()) {
    await invoke("open_external_https_url", { url });
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}
