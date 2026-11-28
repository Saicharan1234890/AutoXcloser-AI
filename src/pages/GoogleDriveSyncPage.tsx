/**
 * AutoXcloser — Google Drive Sync & Encrypted Backup Vault Page
 *
 * Lets every user connect THEIR OWN Google Drive account to safely
 * back up and restore all CRM records, GST invoices, Tally ledger entries,
 * projects, and agency branding.
 *
 * Zero hardcoded credentials · AES-256-GCM encrypted at rest · Secrets excluded.
 */

import React, { useEffect, useRef, useState } from "react";
import {
  buildFullBackupPayload,
  serializeBackup,
  deserializeBackup,
  applyBackupRestore,
} from "../lib/sync/backupEngine";
import {
  connectGoogleDriveWithOAuth,
  loadGoogleDriveCredentials,
  saveGoogleDriveCredentials,
  clearGoogleDriveCredentials,
  getGoogleDriveMeta,
  saveGoogleDriveMeta,
  syncBackupToGoogleDrive,
  listGoogleDriveBackups,
  restoreFromGoogleDrive,
  deleteGoogleDriveBackup,
  testGoogleDriveConnection,
  DEFAULT_DRIVE_CREDENTIALS,
  type GoogleDriveCredentials,
  type GoogleDriveSyncMeta,
  type DriveBackupFile,
} from "../lib/sync/googleDriveSync";
import { openExternalHttpsUrl } from "../lib/secureBridge";

export default function GoogleDriveSyncPage() {
  const [creds, setCreds] = useState<GoogleDriveCredentials>(DEFAULT_DRIVE_CREDENTIALS);
  const [meta, setMeta] = useState<GoogleDriveSyncMeta>(getGoogleDriveMeta());
  const [passphrase, setPassphrase] = useState("");
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [manualToken, setManualToken] = useState("");
  const [showGuide, setShowGuide] = useState(false);

  // Snapshot counts
  const [counts, setCounts] = useState({
    clients: 0,
    invoices: 0,
    ledgerEntries: 0,
    projects: 0,
  });

  // Drive files & status
  const [backups, setBackups] = useState<DriveBackupFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);
  const [replaceOnRestore, setReplaceOnRestore] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    initPage();
  }, []);

  const initPage = async () => {
    setLoading(true);
    try {
      const [loadedCreds, payload] = await Promise.all([
        loadGoogleDriveCredentials(),
        buildFullBackupPayload(),
      ]);
      setCreds(loadedCreds);
      setMeta(getGoogleDriveMeta());
      setCounts({
        clients: payload.database.clients.length,
        invoices: payload.database.invoices.length,
        ledgerEntries: payload.database.ledger_entries.length,
        projects: payload.database.projects.length,
      });

      if (loadedCreds.accessToken) {
        await refreshDriveList();
      }
    } catch (err) {
      console.error("Failed to initialize Google Drive sync:", err);
    } finally {
      setLoading(false);
    }
  };

  const refreshCounts = async () => {
    const payload = await buildFullBackupPayload();
    setCounts({
      clients: payload.database.clients.length,
      invoices: payload.database.invoices.length,
      ledgerEntries: payload.database.ledger_entries.length,
      projects: payload.database.projects.length,
    });
  };

  const refreshDriveList = async () => {
    try {
      const files = await listGoogleDriveBackups();
      setBackups(files);
    } catch (err) {
      setStatusMsg({ type: "error", text: String(err) });
    }
  };

  const handleOAuthConnect = async () => {
    if (!creds.clientId.trim()) {
      setStatusMsg({ type: "error", text: "Enter your Google OAuth Desktop Client ID first." });
      return;
    }
    setBusyAction("oauth");
    setStatusMsg({ type: "info", text: "Opening Google Sign-In in your browser... Approve access and return here." });
    try {
      const connected = await connectGoogleDriveWithOAuth(creds.clientId);
      setCreds(connected);
      setStatusMsg({
        type: "success",
        text: `Connected to Google Drive${connected.connectedEmail ? ` (${connected.connectedEmail})` : ""}!`,
      });
      await refreshDriveList();
    } catch (err) {
      setStatusMsg({ type: "error", text: String(err) });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveManualToken = async () => {
    if (!manualToken.trim()) {
      setStatusMsg({ type: "error", text: "Paste a valid Google OAuth access token first." });
      return;
    }
    setBusyAction("token");
    try {
      const updated: GoogleDriveCredentials = {
        ...creds,
        accessToken: manualToken.trim(),
        expiresAt: 0,
      };
      await saveGoogleDriveCredentials(updated);
      const test = await testGoogleDriveConnection();
      if (!test.ok) {
        clearGoogleDriveCredentials();
        setCreds(DEFAULT_DRIVE_CREDENTIALS);
        setStatusMsg({ type: "error", text: test.error || "Invalid token." });
        return;
      }
      const reloaded = await loadGoogleDriveCredentials();
      setCreds(reloaded);
      setManualToken("");
      setStatusMsg({ type: "success", text: `Connected to Google Drive (${test.email})!` });
      await refreshDriveList();
    } catch (err) {
      setStatusMsg({ type: "error", text: String(err) });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDisconnect = async () => {
    await clearGoogleDriveCredentials();
    setCreds(DEFAULT_DRIVE_CREDENTIALS);
    setBackups([]);
    const nextMeta = { ...meta, folderId: null };
    saveGoogleDriveMeta(nextMeta);
    setMeta(nextMeta);
    setStatusMsg({ type: "info", text: "Disconnected Google Drive and revoked session token. Your Drive files remain untouched." });
  };

  const handleSyncNow = async () => {
    if (meta.encryptBackups && passphrase.trim().length < 8) {
      setStatusMsg({
        type: "error",
        text: "Encryption is enabled: please enter a backup passphrase (at least 8 characters) before syncing.",
      });
      return;
    }
    setBusyAction("sync");
    setStatusMsg(null);
    try {
      const file = await syncBackupToGoogleDrive(meta.encryptBackups ? passphrase : undefined);
      setMeta(getGoogleDriveMeta());
      await refreshDriveList();
      setStatusMsg({
        type: "success",
        text: `Synced "${file.name}" to your Google Drive folder "AutoXcloser Backups"!`,
      });
    } catch (err) {
      setStatusMsg({ type: "error", text: String(err) });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreCloudBackup = async (file: DriveBackupFile) => {
    if (file.encrypted && !passphrase.trim()) {
      setStatusMsg({
        type: "error",
        text: `Backup "${file.name}" is AES-256 encrypted. Enter your decryption passphrase in the Encryption box first.`,
      });
      return;
    }
    setBusyAction(`restore_${file.id}`);
    setStatusMsg(null);
    try {
      const summary = await restoreFromGoogleDrive(
        file.id,
        file.encrypted ? passphrase : undefined,
        replaceOnRestore,
        file.encrypted
      );
      await refreshCounts();
      setStatusMsg({
        type: "success",
        text: `Restored ${summary.clients_restored} clients, ${summary.invoices_restored} invoices, ${summary.ledger_entries_restored} ledger entries, and ${summary.projects_restored} projects!`,
      });
    } catch (err) {
      setStatusMsg({ type: "error", text: String(err) });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteCloudBackup = async (file: DriveBackupFile) => {
    setBusyAction(`del_${file.id}`);
    try {
      await deleteGoogleDriveBackup(file.id);
      await refreshDriveList();
      setStatusMsg({ type: "info", text: `Deleted "${file.name}" from Google Drive.` });
    } catch (err) {
      setStatusMsg({ type: "error", text: String(err) });
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportLocalFile = async () => {
    if (meta.encryptBackups && passphrase.trim().length < 8) {
      setStatusMsg({
        type: "error",
        text: "Encryption is enabled: enter a backup passphrase (8+ characters) or disable encryption to export.",
      });
      return;
    }
    setBusyAction("export_local");
    try {
      const { content, encrypted } = await serializeBackup(meta.encryptBackups ? passphrase : undefined);
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const ext = encrypted ? "axcbackup" : "json";
      const blob = new Blob([content], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `autoxcloser-backup-${stamp}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg({
        type: "success",
        text: `Downloaded ${encrypted ? "AES-256 encrypted" : "JSON"} local backup file!`,
      });
    } catch (err) {
      setStatusMsg({ type: "error", text: String(err) });
    } finally {
      setBusyAction(null);
    }
  };

  const handleLocalFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyAction("import_local");
    setStatusMsg(null);
    try {
      const text = await file.text();
      const payload = await deserializeBackup(text, passphrase || undefined);
      const summary = await applyBackupRestore(payload, replaceOnRestore);
      await refreshCounts();
      setStatusMsg({
        type: "success",
        text: `Restored from "${file.name}": ${summary.clients_restored} clients, ${summary.invoices_restored} invoices, ${summary.ledger_entries_restored} ledger entries, ${summary.projects_restored} projects.`,
      });
    } catch (err) {
      setStatusMsg({ type: "error", text: String(err) });
    } finally {
      setBusyAction(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const updateMetaField = <K extends keyof GoogleDriveSyncMeta>(key: K, value: GoogleDriveSyncMeta[K]) => {
    const updated = { ...meta, [key]: value };
    setMeta(updated);
    saveGoogleDriveMeta(updated);
  };

  const isConnected = Boolean(creds.accessToken);

  if (loading) {
    return (
      <div className="main-body" style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "70vh" }}>
        <div style={{ textAlign: "center", color: "var(--text-secondary)" }}>
          <div style={{ fontSize: "2rem", marginBottom: 8 }}>☁️</div>
          <div>Loading Google Drive Sync Vault...</div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="main-header no-print">
        <div>
            <h1>Google Drive Sync &amp; Encrypted Backups</h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: "4px 0 0 0" }}>
            Back up your CRM, Invoices, Accounting Prime Ledger, and Projects directly to YOUR OWN Google Drive
          </p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button
            className="btn btn-secondary"
            onClick={handleExportLocalFile}
            disabled={busyAction !== null}
          >
            📥 Export Local Backup
          </button>
          <button
            className="btn btn-primary"
            onClick={handleSyncNow}
            disabled={!isConnected || busyAction !== null}
          >
            {busyAction === "sync" ? "⏳ Syncing..." : "☁️ Sync to Google Drive Now"}
          </button>
        </div>
      </div>

      <div className="main-body animate-fade-in">
        {/* Status Banner */}
        {statusMsg && (
          <div
            style={{
              padding: "12px 16px",
              borderRadius: 10,
              marginBottom: 20,
              fontSize: "0.85rem",
              background:
                statusMsg.type === "success"
                  ? "rgba(34, 197, 94, 0.12)"
                  : statusMsg.type === "error"
                  ? "rgba(239, 68, 68, 0.12)"
                  : "rgba(57, 217, 255, 0.12)",
              border: `1px solid ${
                statusMsg.type === "success"
                  ? "rgba(34, 197, 94, 0.35)"
                  : statusMsg.type === "error"
                  ? "rgba(239, 68, 68, 0.35)"
                  : "rgba(57, 217, 255, 0.35)"
              }`,
              color:
                statusMsg.type === "success"
                  ? "var(--success)"
                  : statusMsg.type === "error"
                  ? "var(--error)"
                  : "var(--accent-cyan-glow)",
            }}
          >
            {statusMsg.text}
          </div>
        )}

        {/* Snapshot Summary Grid */}
        <div className="dashboard-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)", marginBottom: 24 }}>
          <div className="metric-card">
            <div className="metric-label">CRM Clients</div>
            <div className="metric-value">{counts.clients}</div>
            <div className="metric-subtext">Included in backup</div>
          </div>
          <div className="metric-card">
            <div className="metric-label">Invoices &amp; Tax</div>
            <div className="metric-value">{counts.invoices}</div>
            <div className="metric-subtext">GST &amp; LUT records</div>
          </div>
          <div className="metric-card">
            <div className="metric-label">Accounting Ledger Entries</div>
            <div className="metric-value" style={{ color: "var(--accent-cyan-glow)" }}>
              {counts.ledgerEntries}
            </div>
            <div className="metric-subtext">Double-entry vouchers</div>
          </div>
          <div className="metric-card">
            <div className="metric-label">Last Cloud Sync</div>
            <div className="metric-value" style={{ fontSize: "1.15rem" }}>
              {meta.lastSyncAt ? new Date(meta.lastSyncAt).toLocaleDateString() : "Never"}
            </div>
            <div className="metric-subtext">
              {meta.lastSyncAt ? new Date(meta.lastSyncAt).toLocaleTimeString() : "Connect Drive to start"}
            </div>
          </div>
        </div>

        {/* Two-column layout: Encryption & Google Drive Connection */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginBottom: 24 }}>
          {/* Card 1: Google Drive Account Connection */}
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>1. Connect Your Google Drive</h3>
              <span
                className={`badge ${isConnected ? "badge-paid" : "badge-draft"}`}
                style={{ fontSize: "0.72rem" }}
              >
                {isConnected ? "● Connected" : "○ Not Connected"}
              </span>
            </div>

            {isConnected ? (
              <div style={{ marginBottom: 16 }}>
                <div
                  style={{
                    padding: 14,
                    borderRadius: 10,
                    background: "rgba(34, 197, 94, 0.08)",
                    border: "1px solid rgba(34, 197, 94, 0.25)",
                    marginBottom: 14,
                  }}
                >
                  <div style={{ fontWeight: 600, color: "var(--success)", fontSize: "0.9rem" }}>
                    ✅ Google Drive Linked ({creds.connectedEmail || "Authenticated"})
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)", marginTop: 4 }}>
                    Backups are saved exclusively inside your private folder: <strong>AutoXcloser Backups</strong>{" "}
                    (least-privilege <code>drive.file</code> scope — AutoXcloser cannot read your other Drive files).
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Auto-Sync Schedule</label>
                  <select
                    className="form-select"
                    value={meta.autoSyncIntervalMinutes}
                    onChange={(e) => updateMetaField("autoSyncIntervalMinutes", Number(e.target.value))}
                  >
                    <option value={0}>Manual Sync Only</option>
                    <option value={30}>Every 30 Minutes (when app is open)</option>
                    <option value={360}>Every 6 Hours</option>
                    <option value={1440}>Once Daily</option>
                  </select>
                </div>

                <div style={{ display: "flex", gap: 10 }}>
                  <button className="btn btn-secondary" onClick={refreshDriveList} disabled={busyAction !== null}>
                    🔄 Refresh Backups
                  </button>
                  <button
                    className="btn btn-secondary"
                    style={{ color: "var(--error)", borderColor: "rgba(239,68,68,0.35)" }}
                    onClick={handleDisconnect}
                  >
                    🔌 Disconnect Account
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <p style={{ fontSize: "0.82rem", marginBottom: 14 }}>
                  Connect directly through your browser — <strong>zero Google Cloud Console project setup needed</strong>.
                  Your backups save exclusively to your own Drive folder (<code>AutoXcloser Backups</code>).
                </p>

                {/* Primary Direct Browser Sign-In Token Flow (No Console Setup) */}
                <div
                  style={{
                    padding: 14,
                    borderRadius: 10,
                    background: "rgba(36, 107, 255, 0.08)",
                    border: "1px solid rgba(36, 107, 255, 0.25)",
                    marginBottom: 14,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: "0.86rem", color: "var(--text-primary)", marginBottom: 6 }}>
                    Quick Direct Browser Connect (Recommended — No Google Console Required)
                  </div>
                  <ol style={{ paddingLeft: 18, margin: "0 0 12px 0", fontSize: "0.78rem", color: "var(--text-secondary)", lineHeight: 1.6 }}>
                    <li>Click the button below to open Google OAuth Playground with Drive backup permission pre-selected.</li>
                    <li>Click <strong>Authorize APIs</strong>, sign in to your Google account, then click <strong>Exchange authorization code for tokens</strong>.</li>
                    <li>Copy the <strong>Access token</strong> (starts with <code>ya29...</code>), paste it below, and click <strong>Connect Google Drive</strong>.</li>
                  </ol>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ width: "100%", justifyContent: "center" }}
                    onClick={() =>
                      openExternalHttpsUrl(
                        "https://developers.google.com/oauthplayground/#step1&apisSelect=https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fdrive.file"
                      )
                    }
                  >
                    Open Google Drive Sign-In Page in Browser →
                  </button>
                </div>

                <div className="form-group">
                  <label className="form-label">Paste Your Google Drive Access Token</label>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      className="form-input"
                      type="password"
                      placeholder="Paste ya29.a0... token here"
                      value={manualToken}
                      onChange={(e) => setManualToken(e.target.value)}
                      autoComplete="off"
                    />
                    <button
                      className="btn btn-primary"
                      onClick={handleSaveManualToken}
                      disabled={busyAction !== null || !manualToken.trim()}
                      style={{ whiteSpace: "nowrap" }}
                    >
                      {busyAction === "token" ? "Connecting..." : "Connect Drive"}
                    </button>
                  </div>
                </div>

                {/* Collapsible Advanced PKCE Option */}
                <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 12, marginTop: 14 }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ fontSize: "0.78rem", padding: "4px 0" }}
                    onClick={() => setShowGuide(!showGuide)}
                  >
                    {showGuide ? "▾ Hide Advanced Auto-Refresh OAuth Client ID Setup" : "▸ Advanced: Use Your Own OAuth Client ID (Auto-Refresh)"}
                  </button>

                  {showGuide && (
                    <div style={{ marginTop: 12 }}>
                      <div className="form-group">
                        <label className="form-label">Optional Google OAuth Desktop Client ID</label>
                        <input
                          className="form-input"
                          type="text"
                          placeholder="xxxxxxxxxxxx-xxxxxxxxxxxxxxxx.apps.googleusercontent.com"
                          value={creds.clientId}
                          onChange={(e) => setCreds({ ...creds, clientId: e.target.value })}
                        />
                      </div>
                      <button
                        className="btn btn-secondary"
                        onClick={handleOAuthConnect}
                        disabled={busyAction !== null}
                        style={{ width: "100%", justifyContent: "center" }}
                      >
                        {busyAction === "oauth" ? "Waiting for Browser Sign-In..." : "Sign In with Desktop Client ID (PKCE)"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Card 2: Zero-Knowledge Encryption & Local Restore */}
          <div className="card">
            <h3 style={{ margin: "0 0 12px" }}>2. Zero-Knowledge Backup Security</h3>
            <p style={{ fontSize: "0.82rem", marginBottom: 14 }}>
              Encrypt your backup with a secret passphrase on your PC <strong>before</strong> it ever leaves for Google
              Drive. Your AI &amp; Payment Gateway API keys are automatically stripped and never uploaded.
            </p>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "10px 14px",
                borderRadius: 8,
                background: "rgba(118, 43, 255, 0.1)",
                border: "1px solid rgba(118, 43, 255, 0.3)",
                marginBottom: 14,
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: "0.85rem" }}>🔐 Encrypt Backups (AES-256-GCM)</div>
                <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                  PBKDF2 250,000 rounds · Zero-knowledge privacy
                </div>
              </div>
              <input
                type="checkbox"
                checked={meta.encryptBackups}
                onChange={(e) => updateMetaField("encryptBackups", e.target.checked)}
                style={{ width: 18, height: 18, cursor: "pointer" }}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Backup Encryption / Decryption Passphrase</label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  className="form-input"
                  type={showPassphrase ? "text" : "password"}
                  placeholder="Enter strong passphrase (min 8 chars)..."
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowPassphrase(!showPassphrase)}
                  style={{ whiteSpace: "nowrap" }}
                >
                  {showPassphrase ? "🙈 Hide" : "👁 Show"}
                </button>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: "0.78rem",
                color: "var(--text-secondary)",
                marginBottom: 14,
              }}
            >
              <input
                id="replaceToggle"
                type="checkbox"
                checked={replaceOnRestore}
                onChange={(e) => setReplaceOnRestore(e.target.checked)}
              />
              <label htmlFor="replaceToggle" style={{ cursor: "pointer" }}>
                Clean Replace on Restore (unchecked = safe merge without deleting newer local records)
              </label>
            </div>

            <div style={{ display: "flex", gap: 10 }}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".axcbackup,.json"
                onChange={handleLocalFileSelected}
                style={{ display: "none" }}
              />
              <button
                className="btn btn-secondary"
                onClick={() => fileInputRef.current?.click()}
                disabled={busyAction !== null}
                style={{ flex: 1 }}
              >
                📂 Restore from Local Backup File
              </button>
            </div>
          </div>
        </div>

        {/* Cloud Backup History Table */}
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <h3 style={{ margin: 0 }}>3. Google Drive Backup Snapshots</h3>
            <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
              Folder: <strong>AutoXcloser Backups</strong>
            </span>
          </div>

          {!isConnected ? (
            <div className="empty-state" style={{ padding: "36px 20px" }}>
              <div className="empty-state-icon">☁️</div>
              <h3>Connect Google Drive to View Cloud Snapshots</h3>
              <p>Sign in with your Google Drive account above or use Export/Restore Local Backup anytime offline.</p>
            </div>
          ) : backups.length === 0 ? (
            <div className="empty-state" style={{ padding: "36px 20px" }}>
              <div className="empty-state-icon">📦</div>
              <h3>No Backups in Google Drive Yet</h3>
              <p>Click "Sync to Google Drive Now" above to create your first encrypted cloud backup.</p>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Backup Filename</th>
                  <th>Security</th>
                  <th>Size</th>
                  <th>Saved At</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {backups.map((file) => (
                  <tr key={file.id}>
                    <td style={{ fontFamily: "monospace", fontSize: "0.82rem", color: "var(--text-primary)" }}>
                      {file.name}
                    </td>
                    <td>
                      <span className={`badge ${file.encrypted ? "badge-paid" : "badge-sent"}`}>
                        {file.encrypted ? "🔐 AES-256 Encrypted" : "📄 Standard JSON"}
                      </span>
                    </td>
                    <td style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                      {(Number(file.size || 0) / 1024).toFixed(1)} KB
                    </td>
                    <td style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                      {file.modifiedTime ? new Date(file.modifiedTime).toLocaleString() : "—"}
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                        <button
                          className="btn btn-secondary"
                          style={{ padding: "5px 12px", fontSize: "0.75rem", color: "var(--accent-cyan-glow)" }}
                          onClick={() => handleRestoreCloudBackup(file)}
                          disabled={busyAction !== null}
                        >
                          {busyAction === `restore_${file.id}` ? "⏳ Restoring..." : "♻️ Restore"}
                        </button>
                        <button
                          className="btn btn-secondary"
                          style={{ padding: "5px 10px", fontSize: "0.75rem", color: "var(--error)" }}
                          onClick={() => handleDeleteCloudBackup(file)}
                          disabled={busyAction !== null}
                        >
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}
