// AutoXcloser Database Module
// Handles SQLite initialization, schema creation, and CRUD operations
// Data stays LOCAL — DPDP Act 2023 compliant by design

use rusqlite::{Connection, Result as SqliteResult, params};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};
use uuid::Uuid;

fn validate_money(val: f64) -> SqliteResult<f64> {
    if val.is_finite() && val >= 0.0 {
        Ok(val)
    } else {
        Err(rusqlite::Error::InvalidQuery)
    }
}

/// Get the database path in the user's app data directory
pub fn get_db_path() -> PathBuf {
    let mut path = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from("."));
    path.push("AutoXcloser");
    std::fs::create_dir_all(&path).ok();
    path.push("autoxcloser.db");
    path
}

/// Database wrapper with thread-safe mutex
pub struct Database {
    pub conn: Mutex<Connection>,
}

impl Database {
    fn lock_conn(&self) -> SqliteResult<MutexGuard<'_, Connection>> {
        self.conn.lock().map_err(|_| rusqlite::Error::InvalidQuery)
    }

    /// Create a new database connection and initialize schema
    pub fn new() -> SqliteResult<Self> {
        let db_path = get_db_path();
        let conn = Connection::open(&db_path)?;

        // Enable WAL mode for better concurrent read performance
        conn.execute_batch("PRAGMA journal_mode=WAL;")?;
        // Enable foreign keys
        conn.execute_batch("PRAGMA foreign_keys=ON;")?;

        let db = Database {
            conn: Mutex::new(conn),
        };
        db.initialize_schema()?;
        Ok(db)
    }

    /// Create all tables if they don't exist
    fn initialize_schema(&self) -> SqliteResult<()> {
        let conn = self.lock_conn()?;

        conn.execute_batch(
            "
            -- ===== CLIENTS TABLE =====
            -- Stores all client/prospect information for CRM pipeline
            CREATE TABLE IF NOT EXISTS clients (
                id              TEXT PRIMARY KEY NOT NULL,
                name            TEXT NOT NULL,
                email           TEXT,
                phone           TEXT,
                company         TEXT,
                address         TEXT,
                city            TEXT,
                state           TEXT,
                country         TEXT DEFAULT 'India',
                gst_number      TEXT,
                pan_number      TEXT,
                client_type     TEXT NOT NULL DEFAULT 'domestic'
                                    CHECK(client_type IN ('domestic', 'international')),
                pipeline_stage  TEXT NOT NULL DEFAULT 'lead'
                                    CHECK(pipeline_stage IN (
                                        'lead', 'contacted', 'proposal_sent',
                                        'negotiation', 'won', 'lost'
                                    )),
                source          TEXT,
                notes           TEXT,
                created_at      DATETIME NOT NULL DEFAULT (datetime('now')),
                updated_at      DATETIME NOT NULL DEFAULT (datetime('now'))
            );

            -- ===== INVOICES TABLE =====
            -- Double-entry ready: tracks all financial documents
            -- GST compliant for India domestic (18%) and LUT exports (0%)
            CREATE TABLE IF NOT EXISTS invoices (
                id              TEXT PRIMARY KEY NOT NULL,
                client_id       TEXT NOT NULL,
                invoice_number  TEXT NOT NULL UNIQUE,
                issue_date      DATE NOT NULL DEFAULT (date('now')),
                due_date        DATE,
                subtotal        REAL NOT NULL DEFAULT 0.0,
                gst_rate        REAL NOT NULL DEFAULT 18.0,
                gst_amount      REAL NOT NULL DEFAULT 0.0,
                total           REAL NOT NULL DEFAULT 0.0,
                currency        TEXT NOT NULL DEFAULT 'INR'
                                    CHECK(currency IN ('INR', 'USD', 'EUR', 'GBP', 'AED')),
                status          TEXT NOT NULL DEFAULT 'draft'
                                    CHECK(status IN (
                                        'draft', 'sent', 'paid', 'overdue', 'cancelled'
                                    )),
                payment_method  TEXT,
                lut_declaration TEXT DEFAULT 'false'
                                    CHECK(lut_declaration IN ('true', 'false')),
                lut_text        TEXT DEFAULT '',
                sac_code        TEXT DEFAULT '998314',
                notes           TEXT,
                created_at      DATETIME NOT NULL DEFAULT (datetime('now')),
                updated_at      DATETIME NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE RESTRICT
            );

            -- ===== INVOICE LINE ITEMS =====
            -- Individual items on each invoice
            CREATE TABLE IF NOT EXISTS invoice_items (
                id              TEXT PRIMARY KEY NOT NULL,
                invoice_id      TEXT NOT NULL,
                description     TEXT NOT NULL,
                quantity        REAL NOT NULL DEFAULT 1.0,
                unit_price      REAL NOT NULL DEFAULT 0.0,
                amount          REAL NOT NULL DEFAULT 0.0,
                created_at      DATETIME NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
            );

            -- ===== LEDGER ENTRIES =====
            -- Double-entry bookkeeping: every transaction has debit + credit
            CREATE TABLE IF NOT EXISTS ledger_entries (
                id              TEXT PRIMARY KEY NOT NULL,
                invoice_id      TEXT,
                entry_date      DATE NOT NULL DEFAULT (date('now')),
                account_name    TEXT NOT NULL,
                debit           REAL NOT NULL DEFAULT 0.0,
                credit          REAL NOT NULL DEFAULT 0.0,
                narration       TEXT,
                created_at      DATETIME NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE SET NULL
            );

            -- ===== PROJECTS TABLE =====
            -- Kanban project tracking with budget, deadlines, and client linkage
            CREATE TABLE IF NOT EXISTS projects (
                id              TEXT PRIMARY KEY NOT NULL,
                client_id       TEXT NOT NULL,
                title           TEXT NOT NULL,
                description     TEXT,
                status          TEXT NOT NULL DEFAULT 'planning'
                                    CHECK(status IN ('planning', 'in_progress', 'review', 'completed', 'on_hold')),
                budget          REAL NOT NULL DEFAULT 0.0,
                currency        TEXT NOT NULL DEFAULT 'INR',
                start_date      DATE,
                deadline        DATE,
                created_at      DATETIME NOT NULL DEFAULT (datetime('now')),
                updated_at      DATETIME NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
            );

            -- ===== INDEXES for performance =====
            CREATE INDEX IF NOT EXISTS idx_clients_pipeline ON clients(pipeline_stage);
            CREATE INDEX IF NOT EXISTS idx_clients_type ON clients(client_type);
            CREATE INDEX IF NOT EXISTS idx_invoices_client ON invoices(client_id);
            CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
            CREATE INDEX IF NOT EXISTS idx_invoices_date ON invoices(issue_date);
            CREATE INDEX IF NOT EXISTS idx_ledger_date ON ledger_entries(entry_date);
            CREATE INDEX IF NOT EXISTS idx_ledger_account ON ledger_entries(account_name);
            CREATE INDEX IF NOT EXISTS idx_projects_client ON projects(client_id);
            CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
            "
        )?;

        Ok(())
    }
}

// ===== DATA MODELS =====

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Client {
    pub id: String,
    pub name: String,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub company: Option<String>,
    pub address: Option<String>,
    pub city: Option<String>,
    pub state: Option<String>,
    pub country: Option<String>,
    pub gst_number: Option<String>,
    pub pan_number: Option<String>,
    pub client_type: String,
    pub pipeline_stage: String,
    pub source: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CreateClientRequest {
    pub name: String,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub company: Option<String>,
    pub address: Option<String>,
    pub city: Option<String>,
    pub state: Option<String>,
    pub country: Option<String>,
    pub gst_number: Option<String>,
    pub pan_number: Option<String>,
    pub client_type: Option<String>,
    pub pipeline_stage: Option<String>,
    pub source: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Invoice {
    pub id: String,
    pub client_id: String,
    pub invoice_number: String,
    pub issue_date: String,
    pub due_date: Option<String>,
    pub subtotal: f64,
    pub gst_rate: f64,
    pub gst_amount: f64,
    pub total: f64,
    pub currency: String,
    pub status: String,
    pub payment_method: Option<String>,
    pub lut_declaration: String,
    pub lut_text: Option<String>,
    pub sac_code: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CreateInvoiceRequest {
    pub client_id: String,
    pub issue_date: Option<String>,
    pub due_date: Option<String>,
    pub items: Vec<InvoiceItemRequest>,
    pub currency: Option<String>,
    pub sac_code: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct InvoiceItemRequest {
    pub description: String,
    pub quantity: f64,
    pub unit_price: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct InvoiceItem {
    pub id: String,
    pub invoice_id: String,
    pub description: String,
    pub quantity: f64,
    pub unit_price: f64,
    pub amount: f64,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Project {
    pub id: String,
    pub client_id: String,
    pub title: String,
    pub description: Option<String>,
    pub status: String,
    pub budget: f64,
    pub currency: String,
    pub start_date: Option<String>,
    pub deadline: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CreateProjectRequest {
    pub client_id: String,
    pub title: String,
    pub description: Option<String>,
    pub status: Option<String>,
    pub budget: Option<f64>,
    pub currency: Option<String>,
    pub start_date: Option<String>,
    pub deadline: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LedgerEntry {
    pub id: String,
    pub invoice_id: Option<String>,
    pub entry_date: String,
    pub account_name: String,
    pub debit: f64,
    pub credit: f64,
    pub narration: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CreateJournalEntryRequest {
    pub entry_date: Option<String>,
    pub debit_account: String,
    pub credit_account: String,
    pub amount: f64,
    pub narration: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AccountBalance {
    pub account_name: String,
    pub account_type: String,
    pub total_debit: f64,
    pub total_credit: f64,
    pub net_balance: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FinancialReports {
    pub trial_balance: Vec<AccountBalance>,
    pub total_debits: f64,
    pub total_credits: f64,
    pub is_balanced: bool,
    pub total_revenue: f64,
    pub total_expenses: f64,
    pub net_profit: f64,
    pub total_domestic_taxable: f64,
    pub total_gst_collected: f64,
    pub total_export_turnover: f64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DashboardStats {
    pub total_clients: i64,
    pub total_invoices: i64,
    pub total_revenue: f64,
    pub pending_amount: f64,
    pub clients_by_stage: Vec<StageCount>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StageCount {
    pub stage: String,
    pub count: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BackupDatabaseSnapshot {
    pub clients: Vec<Client>,
    pub invoices: Vec<Invoice>,
    pub invoice_items: Vec<InvoiceItem>,
    pub ledger_entries: Vec<LedgerEntry>,
    pub projects: Vec<Project>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct RestoreSummary {
    pub clients_restored: usize,
    pub invoices_restored: usize,
    pub invoice_items_restored: usize,
    pub ledger_entries_restored: usize,
    pub projects_restored: usize,
}

// ===== CRUD OPERATIONS =====

impl Database {
    // ----- CLIENTS -----

    pub fn create_client(&self, req: CreateClientRequest) -> SqliteResult<Client> {
        let conn = self.lock_conn()?;
        let id = Uuid::new_v4().to_string();
        let client_type = req.client_type.unwrap_or_else(|| "domestic".to_string());
        let pipeline_stage = req.pipeline_stage.unwrap_or_else(|| "lead".to_string());

        conn.execute(
            "INSERT INTO clients (id, name, email, phone, company, address, city, state, country, gst_number, pan_number, client_type, pipeline_stage, source, notes)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
            params![
                id, req.name, req.email, req.phone, req.company,
                req.address, req.city, req.state,
                req.country.unwrap_or_else(|| "India".to_string()),
                req.gst_number, req.pan_number, client_type, pipeline_stage,
                req.source, req.notes
            ],
        )?;

        drop(conn);
        self.get_client(&id)
    }

    pub fn get_client(&self, id: &str) -> SqliteResult<Client> {
        let conn = self.lock_conn()?;
        conn.query_row(
            "SELECT * FROM clients WHERE id = ?1",
            params![id],
            |row| {
                Ok(Client {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    email: row.get(2)?,
                    phone: row.get(3)?,
                    company: row.get(4)?,
                    address: row.get(5)?,
                    city: row.get(6)?,
                    state: row.get(7)?,
                    country: row.get(8)?,
                    gst_number: row.get(9)?,
                    pan_number: row.get(10)?,
                    client_type: row.get(11)?,
                    pipeline_stage: row.get(12)?,
                    source: row.get(13)?,
                    notes: row.get(14)?,
                    created_at: row.get(15)?,
                    updated_at: row.get(16)?,
                })
            },
        )
    }

    pub fn list_clients(&self) -> SqliteResult<Vec<Client>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare("SELECT * FROM clients ORDER BY created_at DESC")?;
        let clients = stmt.query_map([], |row| {
            Ok(Client {
                id: row.get(0)?,
                name: row.get(1)?,
                email: row.get(2)?,
                phone: row.get(3)?,
                company: row.get(4)?,
                address: row.get(5)?,
                city: row.get(6)?,
                state: row.get(7)?,
                country: row.get(8)?,
                gst_number: row.get(9)?,
                pan_number: row.get(10)?,
                client_type: row.get(11)?,
                pipeline_stage: row.get(12)?,
                source: row.get(13)?,
                notes: row.get(14)?,
                created_at: row.get(15)?,
                updated_at: row.get(16)?,
            })
        })?.collect::<SqliteResult<Vec<Client>>>()?;

        Ok(clients)
    }

    pub fn update_client_stage(&self, id: &str, stage: &str) -> SqliteResult<Client> {
        let conn = self.lock_conn()?;
        conn.execute(
            "UPDATE clients SET pipeline_stage = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![stage, id],
        )?;
        drop(conn);
        self.get_client(id)
    }

    pub fn update_client(&self, id: &str, req: CreateClientRequest) -> SqliteResult<Client> {
        let conn = self.lock_conn()?;
        conn.execute(
            "UPDATE clients SET name=?1, email=?2, phone=?3, company=?4, address=?5, city=?6, state=?7, country=?8, gst_number=?9, pan_number=?10, client_type=?11, pipeline_stage=?12, source=?13, notes=?14, updated_at=datetime('now') WHERE id=?15",
            params![
                req.name, req.email, req.phone, req.company,
                req.address, req.city, req.state,
                req.country.unwrap_or_else(|| "India".to_string()),
                req.gst_number, req.pan_number,
                req.client_type.unwrap_or_else(|| "domestic".to_string()),
                req.pipeline_stage.unwrap_or_else(|| "lead".to_string()),
                req.source, req.notes, id
            ],
        )?;
        drop(conn);
        self.get_client(id)
    }

    pub fn search_clients(&self, query: &str) -> SqliteResult<Vec<Client>> {
        let conn = self.lock_conn()?;
        let escaped = query
            .replace('\\', "\\\\")
            .replace('%', "\\%")
            .replace('_', "\\_");
        let pattern = format!("%{}%", escaped);
        let mut stmt = conn.prepare(
            "SELECT * FROM clients WHERE name LIKE ?1 ESCAPE '\\' OR company LIKE ?1 ESCAPE '\\' OR email LIKE ?1 ESCAPE '\\' OR phone LIKE ?1 ESCAPE '\\' ORDER BY created_at DESC"
        )?;
        let clients = stmt.query_map(params![pattern], |row| {
            Ok(Client {
                id: row.get(0)?,
                name: row.get(1)?,
                email: row.get(2)?,
                phone: row.get(3)?,
                company: row.get(4)?,
                address: row.get(5)?,
                city: row.get(6)?,
                state: row.get(7)?,
                country: row.get(8)?,
                gst_number: row.get(9)?,
                pan_number: row.get(10)?,
                client_type: row.get(11)?,
                pipeline_stage: row.get(12)?,
                source: row.get(13)?,
                notes: row.get(14)?,
                created_at: row.get(15)?,
                updated_at: row.get(16)?,
            })
        })?.collect::<SqliteResult<Vec<Client>>>()?;
        Ok(clients)
    }

    pub fn delete_client(&self, id: &str) -> SqliteResult<()> {
        let mut conn = self.lock_conn()?;
        let tx = conn.transaction()?;
        tx.execute(
            "DELETE FROM ledger_entries WHERE invoice_id IN (SELECT id FROM invoices WHERE client_id = ?1)",
            params![id],
        )?;
        tx.execute(
            "DELETE FROM invoice_items WHERE invoice_id IN (SELECT id FROM invoices WHERE client_id = ?1)",
            params![id],
        )?;
        tx.execute("DELETE FROM invoices WHERE client_id = ?1", params![id])?;
        tx.execute("DELETE FROM projects WHERE client_id = ?1", params![id])?;
        tx.execute("DELETE FROM clients WHERE id = ?1", params![id])?;
        tx.commit()?;
        Ok(())
    }

    // ----- INVOICES -----

    pub fn get_next_invoice_number(&self) -> SqliteResult<String> {
        let conn = self.lock_conn()?;
        let year = chrono::Local::now().format("%Y").to_string();
        let prefix = format!("AXC-{}-", year);
        let pattern = format!("{}%", prefix);
        let max_seq: i64 = conn.query_row(
            "SELECT COALESCE(MAX(CAST(SUBSTR(invoice_number, 10) AS INTEGER)), 0) FROM invoices WHERE invoice_number LIKE ?1",
            params![pattern],
            |row| row.get(0),
        )?;
        Ok(format!("{}{:04}", prefix, max_seq + 1))
    }

    pub fn create_invoice(&self, req: CreateInvoiceRequest) -> SqliteResult<Invoice> {
        for item in &req.items {
            validate_money(item.quantity)?;
            validate_money(item.unit_price)?;
        }
        let mut conn = self.lock_conn()?;
        let tx = conn.transaction()?;
        let id = Uuid::new_v4().to_string();

        // Determine GST based on client type
        let client_type: String = tx.query_row(
            "SELECT client_type FROM clients WHERE id = ?1",
            params![req.client_id],
            |row| row.get(0),
        )?;

        let gst_rate = if client_type == "international" { 0.0 } else { 18.0 };
        let currency = req.currency.unwrap_or_else(|| {
            if client_type == "international" { "USD".to_string() } else { "INR".to_string() }
        });
        let lut_declaration = if client_type == "international" { "true" } else { "false" };
        let lut_text = if client_type == "international" {
            "Supply Meant for Export Under LUT Without Payment of IGST".to_string()
        } else {
            String::new()
        };

        // Calculate totals from items
        let subtotal: f64 = req.items.iter().map(|i| i.quantity * i.unit_price).sum();
        let gst_amount = subtotal * (gst_rate / 100.0);
        let total = subtotal + gst_amount;

        // Get monotonic invoice number without collision on deleted invoices
        let year = chrono::Local::now().format("%Y").to_string();
        let prefix = format!("AXC-{}-", year);
        let pattern = format!("{}%", prefix);
        let max_seq: i64 = tx.query_row(
            "SELECT COALESCE(MAX(CAST(SUBSTR(invoice_number, 10) AS INTEGER)), 0) FROM invoices WHERE invoice_number LIKE ?1",
            params![pattern],
            |row| row.get(0),
        )?;
        let invoice_number = format!("{}{:04}", prefix, max_seq + 1);

        let issue_date = req.issue_date.unwrap_or_else(|| {
            chrono::Local::now().format("%Y-%m-%d").to_string()
        });

        let sac_code = req
            .sac_code
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("998314")
            .to_string();

        tx.execute(
            "INSERT INTO invoices (id, client_id, invoice_number, issue_date, due_date, subtotal, gst_rate, gst_amount, total, currency, status, lut_declaration, lut_text, sac_code, notes)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'draft', ?11, ?12, ?13, ?14)",
            params![
                id, req.client_id, invoice_number, issue_date, req.due_date,
                subtotal, gst_rate, gst_amount, total, currency,
                lut_declaration, lut_text, sac_code, req.notes
            ],
        )?;

        // Insert line items
        for item in &req.items {
            let item_id = Uuid::new_v4().to_string();
            let amount = item.quantity * item.unit_price;
            tx.execute(
                "INSERT INTO invoice_items (id, invoice_id, description, quantity, unit_price, amount)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![item_id, id, item.description, item.quantity, item.unit_price, amount],
            )?;
        }

        // Create ledger entries (double-entry)
        let debit_id = Uuid::new_v4().to_string();
        tx.execute(
            "INSERT INTO ledger_entries (id, invoice_id, account_name, debit, credit, narration)
             VALUES (?1, ?2, 'Accounts Receivable', ?3, 0.0, ?4)",
            params![debit_id, id, total, format!("Invoice {} raised", invoice_number)],
        )?;

        let credit_id = Uuid::new_v4().to_string();
        tx.execute(
            "INSERT INTO ledger_entries (id, invoice_id, account_name, debit, credit, narration)
             VALUES (?1, ?2, 'Service Revenue', 0.0, ?3, ?4)",
            params![credit_id, id, subtotal, format!("Revenue for invoice {}", invoice_number)],
        )?;

        if gst_amount > 0.0 {
            let gst_id = Uuid::new_v4().to_string();
            tx.execute(
                "INSERT INTO ledger_entries (id, invoice_id, account_name, debit, credit, narration)
                 VALUES (?1, ?2, 'GST Payable', 0.0, ?3, ?4)",
                params![gst_id, id, gst_amount, format!("GST on invoice {}", invoice_number)],
            )?;
        }

        tx.commit()?;
        drop(conn);
        self.get_invoice(&id)
    }

    pub fn get_invoice(&self, id: &str) -> SqliteResult<Invoice> {
        let conn = self.lock_conn()?;
        conn.query_row(
            "SELECT * FROM invoices WHERE id = ?1",
            params![id],
            |row| {
                Ok(Invoice {
                    id: row.get(0)?,
                    client_id: row.get(1)?,
                    invoice_number: row.get(2)?,
                    issue_date: row.get(3)?,
                    due_date: row.get(4)?,
                    subtotal: row.get(5)?,
                    gst_rate: row.get(6)?,
                    gst_amount: row.get(7)?,
                    total: row.get(8)?,
                    currency: row.get(9)?,
                    status: row.get(10)?,
                    payment_method: row.get(11)?,
                    lut_declaration: row.get(12)?,
                    lut_text: row.get(13)?,
                    sac_code: row.get(14)?,
                    notes: row.get(15)?,
                    created_at: row.get(16)?,
                    updated_at: row.get(17)?,
                })
            },
        )
    }

    pub fn list_invoices(&self) -> SqliteResult<Vec<Invoice>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare("SELECT * FROM invoices ORDER BY created_at DESC")?;
        let invoices = stmt.query_map([], |row| {
            Ok(Invoice {
                id: row.get(0)?,
                client_id: row.get(1)?,
                invoice_number: row.get(2)?,
                issue_date: row.get(3)?,
                due_date: row.get(4)?,
                subtotal: row.get(5)?,
                gst_rate: row.get(6)?,
                gst_amount: row.get(7)?,
                total: row.get(8)?,
                currency: row.get(9)?,
                status: row.get(10)?,
                payment_method: row.get(11)?,
                lut_declaration: row.get(12)?,
                lut_text: row.get(13)?,
                sac_code: row.get(14)?,
                notes: row.get(15)?,
                created_at: row.get(16)?,
                updated_at: row.get(17)?,
            })
        })?.collect::<SqliteResult<Vec<Invoice>>>()?;

        Ok(invoices)
    }

    pub fn get_invoice_items(&self, invoice_id: &str) -> SqliteResult<Vec<InvoiceItem>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT * FROM invoice_items WHERE invoice_id = ?1 ORDER BY created_at"
        )?;
        let items = stmt.query_map(params![invoice_id], |row| {
            Ok(InvoiceItem {
                id: row.get(0)?,
                invoice_id: row.get(1)?,
                description: row.get(2)?,
                quantity: row.get(3)?,
                unit_price: row.get(4)?,
                amount: row.get(5)?,
                created_at: row.get(6)?,
            })
        })?.collect::<SqliteResult<Vec<InvoiceItem>>>()?;

        Ok(items)
    }

    pub fn update_invoice(&self, id: &str, req: CreateInvoiceRequest) -> SqliteResult<Invoice> {
        for item in &req.items {
            validate_money(item.quantity)?;
            validate_money(item.unit_price)?;
        }
        let mut conn = self.lock_conn()?;
        let tx = conn.transaction()?;

        let (invoice_number, current_status): (String, String) = tx.query_row(
            "SELECT invoice_number, status FROM invoices WHERE id = ?1",
            params![id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )?;

        let client_type: String = tx.query_row(
            "SELECT client_type FROM clients WHERE id = ?1",
            params![req.client_id],
            |row| row.get(0),
        )?;

        let gst_rate = if client_type == "international" { 0.0 } else { 18.0 };
        let currency = req.currency.unwrap_or_else(|| {
            if client_type == "international" { "USD".to_string() } else { "INR".to_string() }
        });
        let lut_declaration = if client_type == "international" { "true" } else { "false" };
        let lut_text = if client_type == "international" {
            "Supply Meant for Export Under LUT Without Payment of IGST".to_string()
        } else {
            String::new()
        };
        let sac_code = req
            .sac_code
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("998314")
            .to_string();

        let subtotal: f64 = req.items.iter().map(|i| i.quantity * i.unit_price).sum();
        let gst_amount = subtotal * (gst_rate / 100.0);
        let total = subtotal + gst_amount;
        let issue_date = req
            .issue_date
            .unwrap_or_else(|| chrono::Local::now().format("%Y-%m-%d").to_string());

        tx.execute(
            "UPDATE invoices
             SET client_id = ?1, issue_date = ?2, due_date = ?3, subtotal = ?4, gst_rate = ?5,
                 gst_amount = ?6, total = ?7, currency = ?8, lut_declaration = ?9, lut_text = ?10,
                 sac_code = ?11, notes = ?12, updated_at = datetime('now')
             WHERE id = ?13",
            params![
                req.client_id,
                issue_date,
                req.due_date,
                subtotal,
                gst_rate,
                gst_amount,
                total,
                currency,
                lut_declaration,
                lut_text,
                sac_code,
                req.notes,
                id
            ],
        )?;

        tx.execute("DELETE FROM invoice_items WHERE invoice_id = ?1", params![id])?;
        for item in &req.items {
            let item_id = Uuid::new_v4().to_string();
            let amount = item.quantity * item.unit_price;
            tx.execute(
                "INSERT INTO invoice_items (id, invoice_id, description, quantity, unit_price, amount)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![item_id, id, item.description, item.quantity, item.unit_price, amount],
            )?;
        }

        // Refresh ledger entries for edited invoice
        tx.execute("DELETE FROM ledger_entries WHERE invoice_id = ?1", params![id])?;
        tx.execute(
            "INSERT INTO ledger_entries (id, invoice_id, entry_date, account_name, debit, credit, narration)
             VALUES (?1, ?2, ?3, 'Accounts Receivable', ?4, 0.0, ?5)",
            params![Uuid::new_v4().to_string(), id, issue_date, total, format!("Invoice {} raised", invoice_number)],
        )?;
        tx.execute(
            "INSERT INTO ledger_entries (id, invoice_id, entry_date, account_name, debit, credit, narration)
             VALUES (?1, ?2, ?3, 'Service Revenue', 0.0, ?4, ?5)",
            params![Uuid::new_v4().to_string(), id, issue_date, subtotal, format!("Revenue for invoice {}", invoice_number)],
        )?;
        if gst_amount > 0.0 {
            tx.execute(
                "INSERT INTO ledger_entries (id, invoice_id, entry_date, account_name, debit, credit, narration)
                 VALUES (?1, ?2, ?3, 'GST Payable', 0.0, ?4, ?5)",
                params![Uuid::new_v4().to_string(), id, issue_date, gst_amount, format!("GST on invoice {}", invoice_number)],
            )?;
        }
        if current_status == "paid" {
            let narration = format!("Payment recorded for Invoice {}", invoice_number);
            tx.execute(
                "INSERT INTO ledger_entries (id, invoice_id, entry_date, account_name, debit, credit, narration)
                 VALUES (?1, ?2, ?3, 'Bank & Cash Accounts', ?4, 0.0, ?5)",
                params![Uuid::new_v4().to_string(), id, issue_date, total, narration],
            )?;
            tx.execute(
                "INSERT INTO ledger_entries (id, invoice_id, entry_date, account_name, debit, credit, narration)
                 VALUES (?1, ?2, ?3, 'Accounts Receivable', 0.0, ?4, ?5)",
                params![Uuid::new_v4().to_string(), id, issue_date, total, narration],
            )?;
        }

        tx.commit()?;
        drop(conn);
        self.get_invoice(id)
    }

    pub fn delete_invoice(&self, id: &str) -> SqliteResult<()> {
        let mut conn = self.lock_conn()?;
        let tx = conn.transaction()?;
        tx.execute("DELETE FROM ledger_entries WHERE invoice_id = ?1", params![id])?;
        tx.execute("DELETE FROM invoice_items WHERE invoice_id = ?1", params![id])?;
        tx.execute("DELETE FROM invoices WHERE id = ?1", params![id])?;
        tx.commit()?;
        Ok(())
    }

    // ----- DASHBOARD STATS -----

    pub fn get_dashboard_stats(&self) -> SqliteResult<DashboardStats> {
        let conn = self.lock_conn()?;

        let total_clients: i64 = conn.query_row(
            "SELECT COUNT(*) FROM clients", [], |row| row.get(0),
        )?;

        let total_invoices: i64 = conn.query_row(
            "SELECT COUNT(*) FROM invoices", [], |row| row.get(0),
        )?;

        let total_revenue: f64 = conn.query_row(
            "SELECT COALESCE(SUM(total), 0.0) FROM invoices WHERE status = 'paid'",
            [], |row| row.get(0),
        )?;

        let pending_amount: f64 = conn.query_row(
            "SELECT COALESCE(SUM(total), 0.0) FROM invoices WHERE status IN ('sent', 'overdue')",
            [], |row| row.get(0),
        )?;

        let mut stmt = conn.prepare(
            "SELECT pipeline_stage, COUNT(*) FROM clients GROUP BY pipeline_stage"
        )?;
        let clients_by_stage = stmt.query_map([], |row| {
            Ok(StageCount {
                stage: row.get(0)?,
                count: row.get(1)?,
            })
        })?.collect::<SqliteResult<Vec<StageCount>>>()?;

        Ok(DashboardStats {
            total_clients,
            total_invoices,
            total_revenue,
            pending_amount,
            clients_by_stage,
        })
    }

    // ----- PROJECTS -----

    pub fn create_project(&self, req: CreateProjectRequest) -> SqliteResult<Project> {
        let conn = self.lock_conn()?;
        let id = Uuid::new_v4().to_string();
        let status = req.status.unwrap_or_else(|| "planning".to_string());
        let currency = req.currency.unwrap_or_else(|| "INR".to_string());
        let budget = req.budget.unwrap_or(0.0);

        conn.execute(
            "INSERT INTO projects (id, client_id, title, description, status, budget, currency, start_date, deadline)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                id, req.client_id, req.title, req.description,
                status, budget, currency, req.start_date, req.deadline
            ],
        )?;

        drop(conn);
        self.get_project(&id)
    }

    pub fn get_project(&self, id: &str) -> SqliteResult<Project> {
        let conn = self.lock_conn()?;
        conn.query_row(
            "SELECT id, client_id, title, description, status, budget, currency, start_date, deadline, created_at, updated_at FROM projects WHERE id = ?1",
            params![id],
            |row| {
                Ok(Project {
                    id: row.get(0)?,
                    client_id: row.get(1)?,
                    title: row.get(2)?,
                    description: row.get(3)?,
                    status: row.get(4)?,
                    budget: row.get(5)?,
                    currency: row.get(6)?,
                    start_date: row.get(7)?,
                    deadline: row.get(8)?,
                    created_at: row.get(9)?,
                    updated_at: row.get(10)?,
                })
            },
        )
    }

    pub fn list_projects(&self) -> SqliteResult<Vec<Project>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare("SELECT id, client_id, title, description, status, budget, currency, start_date, deadline, created_at, updated_at FROM projects ORDER BY created_at DESC")?;
        let projects = stmt.query_map([], |row| {
            Ok(Project {
                id: row.get(0)?,
                client_id: row.get(1)?,
                title: row.get(2)?,
                description: row.get(3)?,
                status: row.get(4)?,
                budget: row.get(5)?,
                currency: row.get(6)?,
                start_date: row.get(7)?,
                deadline: row.get(8)?,
                created_at: row.get(9)?,
                updated_at: row.get(10)?,
            })
        })?.collect::<SqliteResult<Vec<Project>>>()?;

        Ok(projects)
    }

    pub fn update_project_status(&self, id: &str, status: &str) -> SqliteResult<Project> {
        let conn = self.lock_conn()?;
        conn.execute(
            "UPDATE projects SET status = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![status, id],
        )?;
        drop(conn);
        self.get_project(id)
    }

    pub fn delete_project(&self, id: &str) -> SqliteResult<()> {
        let conn = self.lock_conn()?;
        conn.execute("DELETE FROM projects WHERE id = ?1", params![id])?;
        Ok(())
    }

    // ----- ACCOUNTING PRIME DOUBLE-ENTRY LEDGER -----

    pub fn list_ledger_entries(&self, account_name: Option<String>) -> SqliteResult<Vec<LedgerEntry>> {
        let conn = self.lock_conn()?;
        let query = match account_name {
            Some(ref acc) if !acc.is_empty() => {
                let mut stmt = conn.prepare(
                    "SELECT id, invoice_id, entry_date, account_name, debit, credit, narration, created_at FROM ledger_entries WHERE account_name = ?1 ORDER BY entry_date DESC, created_at DESC"
                )?;
                let rows = stmt.query_map(params![acc], |row| {
                    Ok(LedgerEntry {
                        id: row.get(0)?,
                        invoice_id: row.get(1)?,
                        entry_date: row.get(2)?,
                        account_name: row.get(3)?,
                        debit: row.get(4)?,
                        credit: row.get(5)?,
                        narration: row.get(6)?,
                        created_at: row.get(7)?,
                    })
                })?.collect::<SqliteResult<Vec<LedgerEntry>>>()?;
                return Ok(rows);
            }
            _ => {
                let mut stmt = conn.prepare(
                    "SELECT id, invoice_id, entry_date, account_name, debit, credit, narration, created_at FROM ledger_entries ORDER BY entry_date DESC, created_at DESC"
                )?;
                let rows = stmt.query_map([], |row| {
                    Ok(LedgerEntry {
                        id: row.get(0)?,
                        invoice_id: row.get(1)?,
                        entry_date: row.get(2)?,
                        account_name: row.get(3)?,
                        debit: row.get(4)?,
                        credit: row.get(5)?,
                        narration: row.get(6)?,
                        created_at: row.get(7)?,
                    })
                })?.collect::<SqliteResult<Vec<LedgerEntry>>>()?;
                rows
            }
        };

        Ok(query)
    }

    pub fn create_journal_entry(&self, req: CreateJournalEntryRequest) -> SqliteResult<Vec<LedgerEntry>> {
        validate_money(req.amount)?;
        let mut conn = self.lock_conn()?;
        let tx = conn.transaction()?;
        let date = req.entry_date.unwrap_or_else(|| chrono::Local::now().format("%Y-%m-%d").to_string());
        let debit_id = Uuid::new_v4().to_string();
        let credit_id = Uuid::new_v4().to_string();

        // 1. Debit Entry
        tx.execute(
            "INSERT INTO ledger_entries (id, invoice_id, entry_date, account_name, debit, credit, narration)
             VALUES (?1, NULL, ?2, ?3, ?4, 0.0, ?5)",
            params![debit_id, date, req.debit_account, req.amount, req.narration],
        )?;

        // 2. Credit Entry (Balanced)
        tx.execute(
            "INSERT INTO ledger_entries (id, invoice_id, entry_date, account_name, debit, credit, narration)
             VALUES (?1, NULL, ?2, ?3, 0.0, ?4, ?5)",
            params![credit_id, date, req.credit_account, req.amount, req.narration],
        )?;

        tx.commit()?;
        drop(conn);
        self.list_ledger_entries(None)
    }

    pub fn update_invoice_status(&self, id: &str, status: &str, payment_method: Option<String>) -> SqliteResult<Invoice> {
        let mut conn = self.lock_conn()?;
        let tx = conn.transaction()?;
        
        // Fetch current invoice details
        let (current_status, invoice_number, total): (String, String, f64) = tx.query_row(
            "SELECT status, invoice_number, total FROM invoices WHERE id = ?1",
            params![id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )?;

        tx.execute(
            "UPDATE invoices SET status = ?1, payment_method = ?2, updated_at = datetime('now') WHERE id = ?3",
            params![status, payment_method, id],
        )?;

        // If newly marked as paid, record the payment in the double-entry ledger!
        if status == "paid" && current_status != "paid" {
            let debit_id = Uuid::new_v4().to_string();
            let credit_id = Uuid::new_v4().to_string();
            let method = payment_method.clone().unwrap_or_else(|| "Bank Transfer".to_string());
            let narration = format!("Payment received for Invoice {} via {}", invoice_number, method);

            // Debit: Bank / Cash Account (Asset increases)
            tx.execute(
                "INSERT INTO ledger_entries (id, invoice_id, entry_date, account_name, debit, credit, narration)
                 VALUES (?1, ?2, date('now'), 'Bank & Cash Accounts', ?3, 0.0, ?4)",
                params![debit_id, id, total, narration],
            )?;

            // Credit: Accounts Receivable (Asset decreases)
            tx.execute(
                "INSERT INTO ledger_entries (id, invoice_id, entry_date, account_name, debit, credit, narration)
                 VALUES (?1, ?2, date('now'), 'Accounts Receivable', 0.0, ?3, ?4)",
                params![credit_id, id, total, narration],
            )?;
        }

        tx.commit()?;
        drop(conn);
        self.get_invoice(id)
    }

    pub fn get_financial_reports(&self) -> SqliteResult<FinancialReports> {
        let conn = self.lock_conn()?;

        // 1. Group all ledger entries by account
        let mut stmt = conn.prepare(
            "SELECT account_name, SUM(debit) as debits, SUM(credit) as credits FROM ledger_entries GROUP BY account_name ORDER BY account_name"
        )?;

        let mut trial_balance = Vec::new();
        let mut total_debits = 0.0;
        let mut total_credits = 0.0;
        let mut total_revenue = 0.0;
        let mut total_expenses = 0.0;

        let rows = stmt.query_map([], |row| {
            let name: String = row.get(0)?;
            let debits: f64 = row.get(1)?;
            let credits: f64 = row.get(2)?;
            Ok((name, debits, credits))
        })?;

        for row in rows {
            let (name, debits, credits) = row?;
            total_debits += debits;
            total_credits += credits;

            let acc_type = match name.as_str() {
                "Accounts Receivable" | "Bank & Cash Accounts" | "Cash on Hand" => "Asset",
                "GST Payable" | "TDS Payable" | "Accounts Payable" => "Liability",
                "Capital & Retained Earnings" => "Equity",
                "Service Revenue" | "Consulting Revenue" | "Retainer Income" => "Revenue",
                _ => "Expense",
            };

            let net = if acc_type == "Asset" || acc_type == "Expense" {
                debits - credits
            } else {
                credits - debits
            };

            if acc_type == "Revenue" {
                total_revenue += credits - debits;
            } else if acc_type == "Expense" {
                total_expenses += debits - credits;
            }

            trial_balance.push(AccountBalance {
                account_name: name,
                account_type: acc_type.to_string(),
                total_debit: debits,
                total_credit: credits,
                net_balance: net,
            });
        }

        let is_balanced = (total_debits - total_credits).abs() < 0.01;
        let net_profit = total_revenue - total_expenses;

        // 2. GST Summary (Domestic 18% vs Export LUT 0%)
        let total_domestic_taxable: f64 = conn.query_row(
            "SELECT COALESCE(SUM(subtotal), 0.0) FROM invoices WHERE lut_declaration != 'true' AND status != 'cancelled'",
            [],
            |r| r.get(0),
        ).unwrap_or(0.0);

        let total_gst_collected: f64 = conn.query_row(
            "SELECT COALESCE(SUM(gst_amount), 0.0) FROM invoices WHERE lut_declaration != 'true' AND status != 'cancelled'",
            [],
            |r| r.get(0),
        ).unwrap_or(0.0);

        let total_export_turnover: f64 = conn.query_row(
            "SELECT COALESCE(SUM(subtotal), 0.0) FROM invoices WHERE lut_declaration = 'true' AND status != 'cancelled'",
            [],
            |r| r.get(0),
        ).unwrap_or(0.0);

        Ok(FinancialReports {
            trial_balance,
            total_debits,
            total_credits,
            is_balanced,
            total_revenue,
            total_expenses,
            net_profit,
            total_domestic_taxable,
            total_gst_collected,
            total_export_turnover,
        })
    }

    // ----- FULL BACKUP & RESTORE (GOOGLE DRIVE / VAULT SYNC) -----

    pub fn export_full_backup(&self) -> SqliteResult<BackupDatabaseSnapshot> {
        let clients = self.list_clients()?;
        let invoices = self.list_invoices()?;
        let ledger_entries = self.list_ledger_entries(None)?;
        let projects = self.list_projects()?;

        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT id, invoice_id, description, quantity, unit_price, amount, created_at FROM invoice_items ORDER BY created_at"
        )?;
        let invoice_items = stmt.query_map([], |row| {
            Ok(InvoiceItem {
                id: row.get(0)?,
                invoice_id: row.get(1)?,
                description: row.get(2)?,
                quantity: row.get(3)?,
                unit_price: row.get(4)?,
                amount: row.get(5)?,
                created_at: row.get(6)?,
            })
        })?.collect::<SqliteResult<Vec<InvoiceItem>>>()?;

        Ok(BackupDatabaseSnapshot {
            clients,
            invoices,
            invoice_items,
            ledger_entries,
            projects,
        })
    }

    pub fn restore_full_backup(
        &self,
        snapshot: BackupDatabaseSnapshot,
        replace_existing: bool,
    ) -> SqliteResult<RestoreSummary> {
        let mut conn = self.lock_conn()?;
        let tx = conn.transaction()?;

        if replace_existing {
            tx.execute("DELETE FROM ledger_entries", [])?;
            tx.execute("DELETE FROM invoice_items", [])?;
            tx.execute("DELETE FROM projects", [])?;
            tx.execute("DELETE FROM invoices", [])?;
            tx.execute("DELETE FROM clients", [])?;
        }

        for c in &snapshot.clients {
            tx.execute(
                "INSERT INTO clients (id, name, email, phone, company, address, city, state, country, gst_number, pan_number, client_type, pipeline_stage, source, notes, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)
                 ON CONFLICT(id) DO UPDATE SET
                   name=excluded.name, email=excluded.email, phone=excluded.phone, company=excluded.company,
                   address=excluded.address, city=excluded.city, state=excluded.state, country=excluded.country,
                   gst_number=excluded.gst_number, pan_number=excluded.pan_number, client_type=excluded.client_type,
                   pipeline_stage=excluded.pipeline_stage, source=excluded.source, notes=excluded.notes,
                   updated_at=excluded.updated_at",
                params![
                    c.id, c.name, c.email, c.phone, c.company,
                    c.address, c.city, c.state, c.country,
                    c.gst_number, c.pan_number, c.client_type,
                    c.pipeline_stage, c.source, c.notes,
                    c.created_at, c.updated_at
                ],
            )?;
        }

        for inv in &snapshot.invoices {
            validate_money(inv.subtotal)?;
            validate_money(inv.gst_rate)?;
            validate_money(inv.gst_amount)?;
            validate_money(inv.total)?;
            tx.execute(
                "INSERT INTO invoices (id, client_id, invoice_number, issue_date, due_date, subtotal, gst_rate, gst_amount, total, currency, status, payment_method, lut_declaration, lut_text, sac_code, notes, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)
                 ON CONFLICT(id) DO UPDATE SET
                   client_id=excluded.client_id, invoice_number=excluded.invoice_number,
                   issue_date=excluded.issue_date, due_date=excluded.due_date,
                   subtotal=excluded.subtotal, gst_rate=excluded.gst_rate, gst_amount=excluded.gst_amount,
                   total=excluded.total, currency=excluded.currency, status=excluded.status,
                   payment_method=excluded.payment_method, lut_declaration=excluded.lut_declaration,
                   lut_text=excluded.lut_text, sac_code=excluded.sac_code, notes=excluded.notes,
                   updated_at=excluded.updated_at",
                params![
                    inv.id, inv.client_id, inv.invoice_number, inv.issue_date, inv.due_date,
                    inv.subtotal, inv.gst_rate, inv.gst_amount, inv.total, inv.currency,
                    inv.status, inv.payment_method, inv.lut_declaration, inv.lut_text,
                    inv.sac_code, inv.notes, inv.created_at, inv.updated_at
                ],
            )?;
        }

        for item in &snapshot.invoice_items {
            validate_money(item.quantity)?;
            validate_money(item.unit_price)?;
            validate_money(item.amount)?;
            tx.execute(
                "INSERT INTO invoice_items (id, invoice_id, description, quantity, unit_price, amount, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
                 ON CONFLICT(id) DO UPDATE SET
                   invoice_id=excluded.invoice_id, description=excluded.description,
                   quantity=excluded.quantity, unit_price=excluded.unit_price, amount=excluded.amount",
                params![
                    item.id, item.invoice_id, item.description,
                    item.quantity, item.unit_price, item.amount, item.created_at
                ],
            )?;
        }

        for entry in &snapshot.ledger_entries {
            validate_money(entry.debit)?;
            validate_money(entry.credit)?;
            tx.execute(
                "INSERT INTO ledger_entries (id, invoice_id, entry_date, account_name, debit, credit, narration, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
                 ON CONFLICT(id) DO UPDATE SET
                   invoice_id=excluded.invoice_id, entry_date=excluded.entry_date,
                   account_name=excluded.account_name, debit=excluded.debit, credit=excluded.credit,
                   narration=excluded.narration",
                params![
                    entry.id, entry.invoice_id, entry.entry_date, entry.account_name,
                    entry.debit, entry.credit, entry.narration, entry.created_at
                ],
            )?;
        }

        for proj in &snapshot.projects {
            validate_money(proj.budget)?;
            tx.execute(
                "INSERT INTO projects (id, client_id, title, description, status, budget, currency, start_date, deadline, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
                 ON CONFLICT(id) DO UPDATE SET
                   client_id=excluded.client_id, title=excluded.title, description=excluded.description,
                   status=excluded.status, budget=excluded.budget, currency=excluded.currency,
                   start_date=excluded.start_date, deadline=excluded.deadline, updated_at=excluded.updated_at",
                params![
                    proj.id, proj.client_id, proj.title, proj.description,
                    proj.status, proj.budget, proj.currency, proj.start_date,
                    proj.deadline, proj.created_at, proj.updated_at
                ],
            )?;
        }

        tx.commit()?;

        Ok(RestoreSummary {
            clients_restored: snapshot.clients.len(),
            invoices_restored: snapshot.invoices.len(),
            invoice_items_restored: snapshot.invoice_items.len(),
            ledger_entries_restored: snapshot.ledger_entries.len(),
            projects_restored: snapshot.projects.len(),
        })
    }
}
