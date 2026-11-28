// AutoXcloser — Tauri Application Entry Point
// Secure, offline-first Agentic AI CRM + Accounting Prime
// "Smart AI. Bigger Closers."

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod database;
mod vault;

use database::*;
use vault::*;
use std::io::{Read, Write};
use std::net::TcpListener;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_shell::ShellExt;
use url::Url;

// ===== TAURI COMMANDS =====
// These are the bridge between the React frontend and the Rust backend.
// The frontend calls these using Tauri's invoke() function.

// ----- CLIENT COMMANDS -----

#[tauri::command]
fn create_client(db: State<Database>, request: CreateClientRequest) -> Result<Client, String> {
    db.create_client(request).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_client(db: State<Database>, id: String) -> Result<Client, String> {
    db.get_client(&id).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_clients(db: State<Database>) -> Result<Vec<Client>, String> {
    db.list_clients().map_err(|e| e.to_string())
}

#[tauri::command]
fn update_client_stage(db: State<Database>, id: String, stage: String) -> Result<Client, String> {
    db.update_client_stage(&id, &stage).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_client(db: State<Database>, id: String) -> Result<(), String> {
    db.delete_client(&id).map_err(|e| e.to_string())
}

#[tauri::command]
fn update_client(db: State<Database>, id: String, request: CreateClientRequest) -> Result<Client, String> {
    db.update_client(&id, request).map_err(|e| e.to_string())
}

#[tauri::command]
fn search_clients(db: State<Database>, query: String) -> Result<Vec<Client>, String> {
    db.search_clients(&query).map_err(|e| e.to_string())
}

// ----- INVOICE COMMANDS -----

#[tauri::command]
fn create_invoice(db: State<Database>, request: CreateInvoiceRequest) -> Result<Invoice, String> {
    db.create_invoice(request).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_invoice(db: State<Database>, id: String) -> Result<Invoice, String> {
    db.get_invoice(&id).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_invoices(db: State<Database>) -> Result<Vec<Invoice>, String> {
    db.list_invoices().map_err(|e| e.to_string())
}

#[tauri::command]
fn get_invoice_items(db: State<Database>, invoice_id: String) -> Result<Vec<InvoiceItem>, String> {
    db.get_invoice_items(&invoice_id).map_err(|e| e.to_string())
}

#[tauri::command]
fn update_invoice_status(db: State<Database>, id: String, status: String, payment_method: Option<String>) -> Result<Invoice, String> {
    db.update_invoice_status(&id, &status, payment_method).map_err(|e| e.to_string())
}

#[tauri::command]
fn update_invoice(db: State<Database>, id: String, request: CreateInvoiceRequest) -> Result<Invoice, String> {
    db.update_invoice(&id, request).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_invoice(db: State<Database>, id: String) -> Result<(), String> {
    db.delete_invoice(&id).map_err(|e| e.to_string())
}

#[derive(serde::Serialize)]
struct McpRuntimeInfo {
    script_path: String,
    db_path: String,
}

#[tauri::command]
fn get_mcp_runtime_info(app: AppHandle) -> McpRuntimeInfo {
    let mut script_path = String::new();
    if let Ok(res_dir) = app.path().resource_dir() {
        let candidate = res_dir.join("mcp-server").join("index.js");
        script_path = candidate.to_string_lossy().to_string();
    }
    if script_path.is_empty() {
        script_path = "mcp-server/index.js".to_string();
    }
    let db_path = database::get_db_path().to_string_lossy().to_string();
    McpRuntimeInfo { script_path, db_path }
}

// ----- ACCOUNTING & LEDGER COMMANDS -----

#[tauri::command]
fn list_ledger_entries(db: State<Database>, account_name: Option<String>) -> Result<Vec<LedgerEntry>, String> {
    db.list_ledger_entries(account_name).map_err(|e| e.to_string())
}

#[tauri::command]
fn create_journal_entry(db: State<Database>, request: CreateJournalEntryRequest) -> Result<Vec<LedgerEntry>, String> {
    db.create_journal_entry(request).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_financial_reports(db: State<Database>) -> Result<FinancialReports, String> {
    db.get_financial_reports().map_err(|e| e.to_string())
}

// ----- PROJECT COMMANDS -----

#[tauri::command]
fn create_project(db: State<Database>, request: CreateProjectRequest) -> Result<Project, String> {
    db.create_project(request).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_project(db: State<Database>, id: String) -> Result<Project, String> {
    db.get_project(&id).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_projects(db: State<Database>) -> Result<Vec<Project>, String> {
    db.list_projects().map_err(|e| e.to_string())
}

#[tauri::command]
fn update_project_status(db: State<Database>, id: String, status: String) -> Result<Project, String> {
    db.update_project_status(&id, &status).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_project(db: State<Database>, id: String) -> Result<(), String> {
    db.delete_project(&id).map_err(|e| e.to_string())
}

// ----- DASHBOARD COMMANDS -----

#[tauri::command]
fn get_dashboard_stats(db: State<Database>) -> Result<DashboardStats, String> {
    db.get_dashboard_stats().map_err(|e| e.to_string())
}

// ----- FULL BACKUP & GOOGLE DRIVE OAUTH COMMANDS -----

#[tauri::command]
fn export_full_backup(db: State<Database>) -> Result<BackupDatabaseSnapshot, String> {
    db.export_full_backup().map_err(|e| e.to_string())
}

#[tauri::command]
fn restore_full_backup(
    db: State<Database>,
    snapshot: BackupDatabaseSnapshot,
    replace_existing: bool,
) -> Result<RestoreSummary, String> {
    db.restore_full_backup(snapshot, replace_existing)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn vault_set_secret(vault: State<SecretVault>, key: String, value: String) -> Result<(), String> {
    vault.set_secret(&key, &value)
}

#[tauri::command]
fn vault_get_secret(vault: State<SecretVault>, key: String) -> Result<Option<String>, String> {
    vault.get_secret(&key)
}

#[tauri::command]
fn vault_delete_secret(vault: State<SecretVault>, key: String) -> Result<(), String> {
    vault.delete_secret(&key)
}

#[tauri::command]
async fn secure_http_request(request: SecureHttpRequest) -> Result<SecureHttpResponse, String> {
    execute_secure_http(request).await
}

#[tauri::command]
fn open_external_https_url(app: AppHandle, url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if trimmed.chars().any(|c| c.is_control()) {
        return Err("Security violation: Control characters are not permitted in URLs.".to_string());
    }
    let parsed = Url::parse(trimmed).map_err(|_| "Invalid URL format.".to_string())?;
    if parsed.scheme() != "https" || parsed.host_str().is_none() || !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("Security violation: Only clean HTTPS external URLs may be opened.".to_string());
    }
    app.shell().open(parsed.as_str(), None).map_err(|e| e.to_string())
}

#[derive(serde::Serialize)]
struct OAuthLoopbackResult {
    code: String,
    redirect_uri: String,
}

fn extract_query_param(query: &str, target: &str) -> Option<String> {
    for pair in query.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if percent_decode(k) == target {
                return Some(percent_decode(v));
            }
        }
    }
    None
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(hex) = std::str::from_utf8(&bytes[i + 1..i + 3]) {
                if let Ok(val) = u8::from_str_radix(hex, 16) {
                    out.push(val);
                    i += 3;
                    continue;
                }
            }
        } else if bytes[i] == b'+' {
            out.push(b' ');
            i += 1;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn read_http_headers_bounded(stream: &mut std::net::TcpStream) -> String {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let mut data = Vec::with_capacity(2048);
    let mut chunk = [0u8; 2048];
    while data.len() < 16384 {
        match stream.read(&mut chunk) {
            Ok(0) => break,
            Ok(n) => {
                data.extend_from_slice(&chunk[..n]);
                if data.windows(4).any(|w| w == b"\r\n\r\n") {
                    break;
                }
            }
            Err(_) => break,
        }
    }
    String::from_utf8_lossy(&data).to_string()
}

#[tauri::command]
async fn start_google_oauth_loopback(
    app: AppHandle,
    client_id: String,
    code_challenge: String,
    expected_state: String,
) -> Result<OAuthLoopbackResult, String> {
    let clean_client_id = client_id.trim().to_string();
    let clean_challenge = code_challenge.trim().to_string();
    let clean_state = expected_state.trim().to_string();
    let is_safe_token = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.');
    if !is_safe_token(&clean_client_id) {
        return Err("Invalid Google OAuth Client ID format.".to_string());
    }
    if !is_safe_token(&clean_challenge) || !is_safe_token(&clean_state) || clean_state.len() < 16 {
        return Err("Invalid OAuth PKCE challenge or state entropy.".to_string());
    }

    let listener = TcpListener::bind("127.0.0.1:0")
        .map_err(|e| format!("Failed to bind local OAuth callback port: {}", e))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Failed to read bound port: {}", e))?
        .port();
    listener
        .set_nonblocking(true)
        .map_err(|e| format!("Failed to configure listener: {}", e))?;

    let redirect_uri = format!("http://127.0.0.1:{}/oauth/callback", port);
    let auth_url = format!(
        "https://accounts.google.com/o/oauth2/v2/auth?client_id={}&redirect_uri={}&response_type=code&scope=https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fdrive.file&access_type=offline&prompt=consent&code_challenge={}&code_challenge_method=S256&state={}",
        clean_client_id,
        redirect_uri.replace(':', "%3A").replace('/', "%2F"),
        clean_challenge,
        clean_state
    );

    app.shell()
        .open(&auth_url, None)
        .map_err(|e| format!("Failed to open browser for Google Sign-In: {}", e))?;

    tauri::async_runtime::spawn_blocking(move || {
        let deadline = Instant::now() + Duration::from_secs(180);
        loop {
            if Instant::now() >= deadline {
                return Err("Google Sign-In timed out after 180 seconds.".to_string());
            }

            match listener.accept() {
                Ok((mut stream, _addr)) => {
                    let req = read_http_headers_bounded(&mut stream);
                    let first_line = req.lines().next().unwrap_or("");
                    let path_part = first_line.split_whitespace().nth(1).unwrap_or("");
                    if !path_part.starts_with("/oauth/callback") {
                        let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                        continue;
                    }

                    let query = path_part.split_once('?').map(|(_, q)| q).unwrap_or("");
                    let returned_state = extract_query_param(query, "state").unwrap_or_default();
                    if returned_state != clean_state {
                        let html = "<!DOCTYPE html><html><body style='background:#070511;color:#EF4444;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center'><div><h2>Security Check Failed</h2><p>Invalid OAuth state parameter.</p></div></body></html>";
                        let resp = format!("HTTP/1.1 400 Bad Request\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", html.len(), html);
                        let _ = stream.write_all(resp.as_bytes());
                        continue;
                    }

                    if let Some(err_param) = extract_query_param(query, "error") {
                        let html = "<!DOCTYPE html><html><body style='background:#070511;color:#F5F4FF;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center'><div><h2>Authorization Cancelled</h2><p>You can close this browser tab and return to AutoXcloser.</p></div></body></html>";
                        let resp = format!("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", html.len(), html);
                        let _ = stream.write_all(resp.as_bytes());
                        return Err(format!("Google Sign-In declined: {}", err_param));
                    }

                    let code = match extract_query_param(query, "code") {
                        Some(c) if !c.is_empty() => c,
                        _ => {
                            let html = "<!DOCTYPE html><html><body style='background:#070511;color:#EF4444;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center'><div><h2>Missing Authorization Code</h2><p>Please retry from AutoXcloser.</p></div></body></html>";
                            let resp = format!("HTTP/1.1 400 Bad Request\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", html.len(), html);
                            let _ = stream.write_all(resp.as_bytes());
                            return Err("Missing authorization code in Google callback.".to_string());
                        }
                    };

                    let html = "<!DOCTYPE html><html><body style='background:#070511;color:#F5F4FF;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center'><div style='padding:32px;border-radius:16px;background:#17102A;border:1px solid rgba(118,43,255,0.4)'><h2 style='color:#39D9FF;margin-top:0'>AutoXcloser Connected to Google Drive!</h2><p style='color:#A9A2BC'>Encrypted sync is ready. You can close this tab and return to AutoXcloser.</p></div></body></html>";
                    let resp = format!("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", html.len(), html);
                    let _ = stream.write_all(resp.as_bytes());

                    return Ok(OAuthLoopbackResult { code, redirect_uri });
                }
                Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    std::thread::sleep(Duration::from_millis(100));
                }
                Err(e) => {
                    return Err(format!("OAuth listener error: {}", e));
                }
            }
        }
    })
    .await
    .map_err(|e| format!("OAuth task error: {}", e))?
}

// ===== APPLICATION ENTRY POINT =====

fn main() {
    let db = Database::new().expect("Failed to initialize AutoXcloser database");
    let vault = SecretVault::new();

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(db)
        .manage(vault)
        .invoke_handler(tauri::generate_handler![
            // Client operations
            create_client,
            get_client,
            list_clients,
            update_client_stage,
            update_client,
            search_clients,
            delete_client,
            // Invoice operations
            create_invoice,
            get_invoice,
            list_invoices,
            get_invoice_items,
            update_invoice_status,
            update_invoice,
            delete_invoice,
            get_mcp_runtime_info,
            // Accounting & Double-Entry Ledger operations
            list_ledger_entries,
            create_journal_entry,
            get_financial_reports,
            // Project operations
            create_project,
            get_project,
            list_projects,
            update_project_status,
            delete_project,
            // Dashboard
            get_dashboard_stats,
            // Full Backup, Encrypted Vault, SSRF-Safe HTTP & Google Drive OAuth
            export_full_backup,
            restore_full_backup,
            vault_set_secret,
            vault_get_secret,
            vault_delete_secret,
            secure_http_request,
            open_external_https_url,
            start_google_oauth_loopback,
        ])
        .run(tauri::generate_context!())
        .expect("Error running AutoXcloser");
}
