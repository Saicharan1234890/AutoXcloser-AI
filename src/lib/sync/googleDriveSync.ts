/**
 * AutoXcloser — Google Drive Backup & Sync Client
 *
 * Connects directly from the user's machine to THEIR OWN Google Drive account
 * using OAuth 2.0 PKCE (scope: drive.file — least privilege, only AutoXcloser Backups folder).
 *
 * Security guarantees:
 * - Zero hardcoded Google OAuth Client IDs, secrets, or tokens.
 * - OAuth tokens stored in Rust OS-CSPRNG AES-256-GCM Vault on Desktop (.exe).
 * - Routed through Rust SSRF-safe HTTP bridge (`secureHttpFetch`).
 * - Folder IDs strictly validated before Drive API query interpolation.
 * - Token refresh serialized via in-flight lock; rotated refresh tokens persisted.
 */

import { invoke } from "@tauri-apps/api/core";
import { sanitizePaymentError } from "../payments/paymentSecurity";
import {
  desktopVaultDelete,
  desktopVaultGet,
  desktopVaultSet,
  isTauriDesktop,
  secureHttpFetch,
} from "../secureBridge";
import {
  serializeBackup,
  deserializeBackup,
  applyBackupRestore,
} from "./backupEngine";
import type { RestoreSummary } from "../api";

const DRIVE_LOCAL_STORAGE_KEY = "axc_gdrive_vault_encrypted";
const DRIVE_OS_VAULT_KEY = "axc_gdrive_credentials_vault";
const DRIVE_META_KEY = "axc_gdrive_meta";
const BACKUP_FOLDER_NAME = "AutoXcloser Backups";
const VAULT_SALT = "AutoXcloser-GoogleDriveVault-2026";
const VALID_DRIVE_ID_RE = /^[a-zA-Z0-9_-]{4,128}$/;

export interface GoogleDriveCredentials {
  clientId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  connectedEmail?: string;
}

export interface GoogleDriveSyncMeta {
  autoSyncIntervalMinutes: number;
  lastSyncAt: string | null;
  lastBackupFileId: string | null;
  lastBackupFileName: string | null;
  encryptBackups: boolean;
  folderId: string | null;
}

export interface DriveBackupFile {
  id: string;
  name: string;
  size: string;
  modifiedTime: string;
  encrypted: boolean;
}

export const DEFAULT_DRIVE_CREDENTIALS: GoogleDriveCredentials = {
  clientId: "",
  accessToken: "",
  refreshToken: "",
  expiresAt: 0,
  connectedEmail: "",
};

export const DEFAULT_DRIVE_META: GoogleDriveSyncMeta = {
  autoSyncIntervalMinutes: 0,
  lastSyncAt: null,
  lastBackupFileId: null,
  lastBackupFileName: null,
  encryptBackups: true,
  folderId: null,
};

// ===== ENCRYPTED TOKEN VAULT =====

async function deriveBrowserFallbackKey(): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const fp = [
    VAULT_SALT,
    navigator.userAgent,
    navigator.language,
    String(screen.width),
    String(screen.height),
    String(navigator.hardwareConcurrency || 4),
  ].join("|");

  const keyMat = await crypto.subtle.importKey(
    "raw",
    encoder.encode(fp),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: encoder.encode(VAULT_SALT), iterations: 100000, hash: "SHA-256" },
    keyMat,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function saveGoogleDriveCredentials(creds: GoogleDriveCredentials): Promise<void> {
  const json = JSON.stringify(creds);
  if (isTauriDesktop()) {
    await desktopVaultSet(DRIVE_OS_VAULT_KEY, json);
    localStorage.removeItem(DRIVE_LOCAL_STORAGE_KEY);
    return;
  }

  const key = await deriveBrowserFallbackKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(json);
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data);
  const combined = new Uint8Array(iv.length + new Uint8Array(cipher).length);
  combined.set(iv, 0);
  combined.set(new Uint8Array(cipher), iv.length);
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < combined.length; i += chunk) {
    bin += String.fromCharCode(...combined.subarray(i, i + chunk));
  }
  localStorage.setItem(DRIVE_LOCAL_STORAGE_KEY, btoa(bin));
}

export async function loadGoogleDriveCredentials(): Promise<GoogleDriveCredentials> {
  try {
    if (isTauriDesktop()) {
      const vaultRaw = await desktopVaultGet(DRIVE_OS_VAULT_KEY);
      if (vaultRaw) {
        return { ...DEFAULT_DRIVE_CREDENTIALS, ...JSON.parse(vaultRaw) };
      }
    }

    const raw = localStorage.getItem(DRIVE_LOCAL_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DRIVE_CREDENTIALS };
    const bin = atob(raw);
    const combined = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) combined[i] = bin.charCodeAt(i);
    const iv = combined.slice(0, 12);
    const cipher = combined.slice(12);
    const key = await deriveBrowserFallbackKey();
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, cipher);
    const creds = { ...DEFAULT_DRIVE_CREDENTIALS, ...JSON.parse(new TextDecoder().decode(plain)) };

    if (isTauriDesktop()) {
      await desktopVaultSet(DRIVE_OS_VAULT_KEY, JSON.stringify(creds));
      localStorage.removeItem(DRIVE_LOCAL_STORAGE_KEY);
    }
    return creds;
  } catch {
    return { ...DEFAULT_DRIVE_CREDENTIALS };
  }
}

export async function clearGoogleDriveCredentials(): Promise<void> {
  try {
    const creds = await loadGoogleDriveCredentials();
    const tokenToRevoke = creds.refreshToken || creds.accessToken;
    if (tokenToRevoke) {
      // Best-effort revocation at Google OAuth endpoint
      void secureHttpFetch("https://oauth2.googleapis.com/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: tokenToRevoke }).toString(),
      }).catch(() => {});
    }
  } catch {
    // Continue clearing local credentials
  }
  localStorage.removeItem(DRIVE_LOCAL_STORAGE_KEY);
  await desktopVaultDelete(DRIVE_OS_VAULT_KEY);
}

export function getGoogleDriveMeta(): GoogleDriveSyncMeta {
  try {
    const raw = localStorage.getItem(DRIVE_META_KEY);
    return raw ? { ...DEFAULT_DRIVE_META, ...JSON.parse(raw) } : { ...DEFAULT_DRIVE_META };
  } catch {
    return { ...DEFAULT_DRIVE_META };
  }
}

export function saveGoogleDriveMeta(meta: GoogleDriveSyncMeta): void {
  localStorage.setItem(DRIVE_META_KEY, JSON.stringify(meta));
}

// ===== PKCE CRYPTO HELPERS =====

function base64UrlEncode(bytes: Uint8Array): string {
  let str = "";
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function generateRandomUrlSafe(byteLength: number): string {
  return base64UrlEncode(crypto.getRandomValues(new Uint8Array(byteLength)));
}

async function createPkceChallenge(verifier: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64UrlEncode(new Uint8Array(hash));
}

// ===== OAUTH 2.0 PKCE DESKTOP SIGN-IN =====

export async function connectGoogleDriveWithOAuth(clientId: string): Promise<GoogleDriveCredentials> {
  const cleanClientId = clientId.trim();
  if (!cleanClientId) {
    throw new Error("Please enter your Google OAuth Desktop Client ID first.");
  }
  if (!isTauriDesktop()) {
    throw new Error(
      "Browser PKCE Loopback Sign-In requires the AutoXcloser Desktop (.exe) app. In browser preview, paste an OAuth Access Token directly below."
    );
  }

  const codeVerifier = generateRandomUrlSafe(48);
  const codeChallenge = await createPkceChallenge(codeVerifier);
  const expectedState = generateRandomUrlSafe(24);

  const callback = await invoke<{ code: string; redirect_uri: string }>(
    "start_google_oauth_loopback",
    {
      clientId: cleanClientId,
      codeChallenge,
      expectedState,
    }
  );

  const params = new URLSearchParams({
    client_id: cleanClientId,
    code: callback.code,
    code_verifier: codeVerifier,
    grant_type: "authorization_code",
    redirect_uri: callback.redirect_uri,
  });

  const tokenResp = await secureHttpFetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });

  if (!tokenResp.ok) {
    throw new Error(`Google OAuth Token Exchange Failed (${tokenResp.status}): ${sanitizePaymentError(tokenResp.body)}`);
  }

  const tokenData = JSON.parse(tokenResp.body);
  const creds: GoogleDriveCredentials = {
    clientId: cleanClientId,
    accessToken: tokenData.access_token || "",
    refreshToken: tokenData.refresh_token || "",
    expiresAt: Date.now() + (Number(tokenData.expires_in || 3600) - 60) * 1000,
    connectedEmail: "",
  };

  try {
    const aboutResp = await secureHttpFetch(
      "https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)",
      {
        method: "GET",
        headers: { Authorization: `Bearer ${creds.accessToken}` },
      }
    );
    if (aboutResp.ok) {
      const aboutData = JSON.parse(aboutResp.body);
      creds.connectedEmail = aboutData?.user?.emailAddress || aboutData?.user?.displayName || "";
    }
  } catch {
    // Non-fatal
  }

  await saveGoogleDriveCredentials(creds);
  return creds;
}

let inFlightRefresh: Promise<string> | null = null;

async function getValidAccessToken(): Promise<string> {
  if (inFlightRefresh) return inFlightRefresh;

  const creds = await loadGoogleDriveCredentials();
  if (!creds.accessToken) {
    throw new Error("Google Drive is not connected. Connect your account first.");
  }

  if (creds.expiresAt > 0 && Date.now() >= creds.expiresAt && creds.refreshToken && creds.clientId) {
    inFlightRefresh = (async () => {
      try {
        const params = new URLSearchParams({
          client_id: creds.clientId,
          refresh_token: creds.refreshToken,
          grant_type: "refresh_token",
        });

        const resp = await secureHttpFetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: params.toString(),
        });

        if (!resp.ok) {
          throw new Error(`Google Drive token refresh failed (${resp.status}): ${sanitizePaymentError(resp.body)}`);
        }

        const data = JSON.parse(resp.body);
        creds.accessToken = data.access_token;
        if (data.refresh_token) creds.refreshToken = data.refresh_token;
        creds.expiresAt = Date.now() + (Number(data.expires_in || 3600) - 60) * 1000;
        await saveGoogleDriveCredentials(creds);
        return creds.accessToken;
      } finally {
        inFlightRefresh = null;
      }
    })();
    return inFlightRefresh;
  }

  return creds.accessToken;
}

// ===== GOOGLE DRIVE FOLDER & FILE OPERATIONS =====

async function ensureBackupFolder(token: string): Promise<string> {
  const meta = getGoogleDriveMeta();

  if (meta.folderId && VALID_DRIVE_ID_RE.test(meta.folderId)) {
    const check = await secureHttpFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(meta.folderId)}?fields=id,trashed`,
      { method: "GET", headers: { Authorization: `Bearer ${token}` } }
    );
    if (check.ok) {
      const info = JSON.parse(check.body);
      if (info?.id && !info.trashed && VALID_DRIVE_ID_RE.test(info.id)) return info.id;
    }
  }

  const q = encodeURIComponent(`name='${BACKUP_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const listResp = await secureHttpFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&spaces=drive`,
    { method: "GET", headers: { Authorization: `Bearer ${token}` } }
  );
  if (listResp.ok) {
    const listData = JSON.parse(listResp.body);
    const foundId = listData?.files?.[0]?.id;
    if (foundId && VALID_DRIVE_ID_RE.test(foundId)) {
      saveGoogleDriveMeta({ ...meta, folderId: foundId });
      return foundId;
    }
  }

  const createResp = await secureHttpFetch("https://www.googleapis.com/drive/v3/files", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: BACKUP_FOLDER_NAME,
      mimeType: "application/vnd.google-apps.folder",
    }),
  });

  if (!createResp.ok) {
    throw new Error(`Failed to create Drive folder (${createResp.status}): ${sanitizePaymentError(createResp.body)}`);
  }

  const created = JSON.parse(createResp.body);
  if (!VALID_DRIVE_ID_RE.test(created?.id || "")) {
    throw new Error("Drive returned an unexpected folder identifier.");
  }
  saveGoogleDriveMeta({ ...meta, folderId: created.id });
  return created.id;
}

export async function syncBackupToGoogleDrive(passphrase?: string): Promise<DriveBackupFile> {
  const token = await getValidAccessToken();
  const folderId = await ensureBackupFolder(token);
  const { content, encrypted } = await serializeBackup(passphrase);

  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const ext = encrypted ? "axcbackup" : "json";
  const fileName = `autoxcloser-backup-${stamp}.${ext}`;

  const metadata = {
    name: fileName,
    parents: [folderId],
    mimeType: "application/json",
    description: encrypted
      ? "AutoXcloser Encrypted CRM & Accounting Backup (AES-256-GCM)"
      : "AutoXcloser CRM & Accounting Backup (Secrets Excluded)",
  };

  const boundary = `axc_boundary_${generateRandomUrlSafe(12)}`;
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${content}\r\n` +
    `--${boundary}--`;

  const uploadResp = await secureHttpFetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,modifiedTime",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );

  if (!uploadResp.ok) {
    throw new Error(`Google Drive upload failed (${uploadResp.status}): ${sanitizePaymentError(uploadResp.body)}`);
  }

  const uploaded = JSON.parse(uploadResp.body);
  const meta = getGoogleDriveMeta();
  saveGoogleDriveMeta({
    ...meta,
    folderId,
    lastSyncAt: new Date().toISOString(),
    lastBackupFileId: uploaded.id,
    lastBackupFileName: uploaded.name,
  });

  return {
    id: uploaded.id,
    name: uploaded.name,
    size: uploaded.size || String(content.length),
    modifiedTime: uploaded.modifiedTime || new Date().toISOString(),
    encrypted,
  };
}

export async function listGoogleDriveBackups(): Promise<DriveBackupFile[]> {
  const token = await getValidAccessToken();
  const folderId = await ensureBackupFolder(token);
  if (!VALID_DRIVE_ID_RE.test(folderId)) {
    throw new Error("Invalid Google Drive folder ID.");
  }

  const q = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
  const resp = await secureHttpFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime desc&fields=files(id,name,size,modifiedTime)`,
    { method: "GET", headers: { Authorization: `Bearer ${token}` } }
  );

  if (!resp.ok) {
    throw new Error(`Failed to list Google Drive backups (${resp.status}): ${sanitizePaymentError(resp.body)}`);
  }

  const data = JSON.parse(resp.body);
  return (data.files || []).map((f: any) => ({
    id: f.id,
    name: f.name,
    size: f.size || "0",
    modifiedTime: f.modifiedTime || "",
    encrypted: String(f.name || "").endsWith(".axcbackup"),
  }));
}

export async function restoreFromGoogleDrive(
  fileId: string,
  passphrase?: string,
  replaceExisting: boolean = false,
  expectEncrypted: boolean = false
): Promise<RestoreSummary> {
  if (!VALID_DRIVE_ID_RE.test(fileId)) {
    throw new Error("Invalid backup file ID.");
  }
  const token = await getValidAccessToken();
  const resp = await secureHttpFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    { method: "GET", headers: { Authorization: `Bearer ${token}` } }
  );

  if (!resp.ok) {
    throw new Error(`Failed to download backup (${resp.status}): ${sanitizePaymentError(resp.body)}`);
  }

  const payload = await deserializeBackup(resp.body, passphrase, expectEncrypted);
  return applyBackupRestore(payload, replaceExisting);
}

export async function deleteGoogleDriveBackup(fileId: string): Promise<void> {
  if (!VALID_DRIVE_ID_RE.test(fileId)) {
    throw new Error("Invalid backup file ID.");
  }
  const token = await getValidAccessToken();
  const resp = await secureHttpFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!resp.ok && resp.status !== 204) {
    throw new Error(`Failed to delete Drive backup (${resp.status}): ${sanitizePaymentError(resp.body)}`);
  }
}

export async function testGoogleDriveConnection(): Promise<{ ok: boolean; email?: string; error?: string }> {
  try {
    const token = await getValidAccessToken();
    const resp = await secureHttpFetch(
      "https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)",
      { method: "GET", headers: { Authorization: `Bearer ${token}` } }
    );
    if (!resp.ok) {
      return { ok: false, error: `Google Drive API returned HTTP ${resp.status}.` };
    }
    const data = JSON.parse(resp.body);
    const email = data?.user?.emailAddress || data?.user?.displayName || "Connected Account";
    const creds = await loadGoogleDriveCredentials();
    creds.connectedEmail = email;
    await saveGoogleDriveCredentials(creds);
    return { ok: true, email };
  } catch (err) {
    return { ok: false, error: sanitizePaymentError(String(err)) };
  }
}
