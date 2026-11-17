// AutoXcloser — Tauri Application Entry Point
// Secure, offline-first Agentic AI CRM + Tally-Style Accounting
// "Smart AI. Bigger Closers."

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod database;

use database::*;
use tauri::State;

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

// ===== APPLICATION ENTRY POINT =====

fn main() {
    // Initialize the database
    let db = Database::new().expect("Failed to initialize AutoXcloser database");

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(db)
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
        ])
        .run(tauri::generate_context!())
        .expect("Error running AutoXcloser");
}
