#!/usr/bin/env node
/**
 * AutoXcloser — Model Context Protocol (MCP) Server v2.1
 *
 * Supports BOTH:
 * 1. Stdio JSON-RPC 2.0 (default — Claude Desktop, Claude Code, Cursor, Codex CLI, Gemini CLI, Google Antigravity)
 * 2. Local HTTP + Streamable HTTP / SSE MCP (`--http --port 8765` — for ChatGPT Remote Connector via HTTPS tunnel & HTTP bots)
 *
 * Reads & writes directly to the live AutoXcloser SQLite database (`%LOCALAPPDATA%\AutoXcloser\autoxcloser.db` on Windows)
 * exposing Clients, Sales Pipeline, Projects, Invoices (+ Items & SAC), and Accounting Prime Ledger data.
 */

import readline from "readline";
import http from "http";
import fs from "fs";
import path from "path";
import os from "os";
import crypto from "crypto";
import { DatabaseSync } from "node:sqlite";

const MAX_LINE_BYTES = 2 * 1024 * 1024;

function resolveDesktopDbPath() {
  if (process.env.AUTOXCLOSER_DB_PATH) {
    return path.resolve(process.env.AUTOXCLOSER_DB_PATH);
  }
  const home = os.homedir();
  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
    return path.join(localAppData, "AutoXcloser", "autoxcloser.db");
  }
  if (process.platform === "darwin") {
    return path.join(home, "Library", "Application Support", "AutoXcloser", "autoxcloser.db");
  }
  const xdgData = process.env.XDG_DATA_HOME || path.join(home, ".local", "share");
  return path.join(xdgData, "AutoXcloser", "autoxcloser.db");
}

const DB_PATH = resolveDesktopDbPath();

function openDatabase() {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode=WAL;");
  db.exec("PRAGMA foreign_keys=ON;");
  db.exec("PRAGMA busy_timeout=5000;");

  db.exec(`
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
      client_type     TEXT NOT NULL DEFAULT 'domestic' CHECK(client_type IN ('domestic', 'international')),
      pipeline_stage  TEXT NOT NULL DEFAULT 'lead' CHECK(pipeline_stage IN ('lead', 'contacted', 'proposal_sent', 'negotiation', 'won', 'lost')),
      source          TEXT,
      notes           TEXT,
      created_at      DATETIME NOT NULL DEFAULT (datetime('now')),
      updated_at      DATETIME NOT NULL DEFAULT (datetime('now'))
    );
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
      currency        TEXT NOT NULL DEFAULT 'INR' CHECK(currency IN ('INR', 'USD', 'EUR', 'GBP', 'AED')),
      status          TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'sent', 'paid', 'overdue', 'cancelled')),
      payment_method  TEXT,
      lut_declaration TEXT DEFAULT 'false' CHECK(lut_declaration IN ('true', 'false')),
      lut_text        TEXT DEFAULT '',
      sac_code        TEXT DEFAULT '998314',
      notes           TEXT,
      created_at      DATETIME NOT NULL DEFAULT (datetime('now')),
      updated_at      DATETIME NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE RESTRICT
    );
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
    CREATE TABLE IF NOT EXISTS projects (
      id              TEXT PRIMARY KEY NOT NULL,
      client_id       TEXT NOT NULL,
      title           TEXT NOT NULL,
      description     TEXT,
      status          TEXT NOT NULL DEFAULT 'planning' CHECK(status IN ('planning', 'in_progress', 'review', 'completed', 'on_hold')),
      budget          REAL NOT NULL DEFAULT 0.0,
      currency        TEXT NOT NULL DEFAULT 'INR',
      start_date      DATE,
      deadline        DATE,
      created_at      DATETIME NOT NULL DEFAULT (datetime('now')),
      updated_at      DATETIME NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
    );
  `);
  return db;
}

const VALID_STAGES = new Set(["lead", "contacted", "proposal_sent", "negotiation", "won", "lost"]);

function normalizeStage(stage) {
  if (stage === "proposal") return "proposal_sent";
  return VALID_STAGES.has(stage) ? stage : "lead";
}

const TOOLS = [
  {
    name: "get_dashboard_summary",
    description: "Get a complete live executive summary of AutoXcloser CRM pipeline funnel, active projects, invoices, receivables, and Accounting Prime financials.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_clients",
    description: "Query live clients in AutoXcloser CRM with pipeline stage, company, email, phone, and tax category.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional name, company, or email filter" },
        pipeline_stage: { type: "string", enum: ["lead", "contacted", "proposal_sent", "negotiation", "won", "lost"] },
      },
    },
  },
  {
    name: "create_client",
    description: "Create a new client directly in AutoXcloser CRM.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        company: { type: "string" },
        email: { type: "string" },
        phone: { type: "string" },
        country: { type: "string" },
        client_type: { type: "string", enum: ["domestic", "international"] },
        pipeline_stage: { type: "string", enum: ["lead", "contacted", "proposal_sent", "negotiation", "won", "lost"] },
        gst_number: { type: "string" },
      },
      required: ["name"],
    },
  },
  {
    name: "update_client_stage",
    description: "Move an existing CRM client to another sales pipeline stage.",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        pipeline_stage: { type: "string", enum: ["lead", "contacted", "proposal_sent", "negotiation", "won", "lost"] },
      },
      required: ["client_id", "pipeline_stage"],
    },
  },
  {
    name: "list_projects",
    description: "List all projects with client names, statuses, budgets, and deadlines.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["all", "planning", "in_progress", "review", "completed", "on_hold"] },
      },
    },
  },
  {
    name: "list_invoices",
    description: "List all invoices with GST rates, SAC codes, currency, client name, and payment status.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["all", "draft", "sent", "paid", "overdue", "cancelled"] },
      },
    },
  },
  {
    name: "get_invoice_details",
    description: "Fetch a full invoice including its deliverables line items table and description of services.",
    inputSchema: {
      type: "object",
      properties: {
        invoice_id: { type: "string" },
      },
      required: ["invoice_id"],
    },
  },
  {
    name: "create_invoice",
    description: "Create a new tax or export invoice in AutoXcloser SQLite database.",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        description: { type: "string" },
        amount: { type: "number" },
        currency: { type: "string", enum: ["INR", "USD", "EUR", "GBP", "AED"] },
        sac_code: { type: "string" },
        gst_rate: { type: "number" },
        is_export: { type: "boolean" },
        notes: { type: "string" },
      },
      required: ["client_id", "description", "amount"],
    },
  },
  {
    name: "list_ledger_entries",
    description: "List double-entry postings from Accounting Prime general ledger.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "number" },
      },
    },
  },
  {
    name: "get_financial_reports",
    description: "Retrieve live Trial Balance, Profit & Loss summary, and GST totals from Accounting Prime.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "record_expense_voucher",
    description: "Post a double-entry expense/journal voucher into Accounting Prime general ledger.",
    inputSchema: {
      type: "object",
      properties: {
        amount: { type: "number" },
        debit_account: { type: "string" },
        credit_account: { type: "string" },
        narration: { type: "string" },
      },
      required: ["amount", "debit_account", "narration"],
    },
  },
];

const RESOURCES = [
  {
    uri: "autoxcloser://overview",
    name: "AutoXcloser Complete Workspace Snapshot",
    mimeType: "application/json",
    description: "Combined CRM pipeline, projects, invoices, and Accounting Prime financials.",
  },
  {
    uri: "autoxcloser://crm/clients",
    name: "AutoXcloser Live Clients Directory",
    mimeType: "application/json",
    description: "Live SQLite clients and sales pipeline stages.",
  },
  {
    uri: "autoxcloser://crm/pipeline",
    name: "AutoXcloser Sales Pipeline Breakdown",
    mimeType: "application/json",
    description: "Deals grouped by pipeline stage.",
  },
  {
    uri: "autoxcloser://projects",
    name: "AutoXcloser Live Projects",
    mimeType: "application/json",
    description: "Active and completed client projects.",
  },
  {
    uri: "autoxcloser://accounting/invoices",
    name: "AutoXcloser Live Invoices",
    mimeType: "application/json",
    description: "All invoices with tax, SAC code, and payment status.",
  },
  {
    uri: "autoxcloser://accounting/reports",
    name: "AutoXcloser Accounting Prime Financial Reports",
    mimeType: "application/json",
    description: "Live Trial Balance, P&L, and GST liability metrics.",
  },
];

function rpcError(id, code, message) {
  if (id === undefined) return null;
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function rpcOk(id, result) {
  if (id === undefined) return null;
  return { jsonrpc: "2.0", id, result };
}

function computeOverview(db) {
  const clients = db.prepare("SELECT * FROM clients ORDER BY updated_at DESC").all();
  const projects = db
    .prepare(
      "SELECT p.*, c.name AS client_name FROM projects p LEFT JOIN clients c ON c.id = p.client_id ORDER BY p.updated_at DESC"
    )
    .all();
  const invoices = db
    .prepare(
      "SELECT i.*, c.name AS client_name FROM invoices i LEFT JOIN clients c ON c.id = i.client_id ORDER BY i.created_at DESC"
    )
    .all();
  const debitSumRow = db
    .prepare("SELECT COALESCE(SUM(debit), 0) AS dr, COALESCE(SUM(credit), 0) AS cr FROM ledger_entries")
    .get();
  const ledger = db
    .prepare("SELECT * FROM ledger_entries ORDER BY entry_date DESC, created_at DESC LIMIT 25")
    .all();

  const pipelineByStage = { lead: 0, contacted: 0, proposal_sent: 0, negotiation: 0, won: 0, lost: 0 };
  for (const c of clients) {
    pipelineByStage[c.pipeline_stage] = (pipelineByStage[c.pipeline_stage] || 0) + 1;
  }

  let totalInvoiced = 0;
  let totalPaid = 0;
  let totalPending = 0;
  let totalOverdue = 0;
  for (const inv of invoices) {
    const t = Number(inv.total || 0);
    totalInvoiced += t;
    if (inv.status === "paid") totalPaid += t;
    else if (inv.status === "overdue") totalOverdue += t;
    else if (inv.status !== "cancelled") totalPending += t;
  }

  return {
    databasePath: DB_PATH,
    clientsCount: clients.length,
    pipelineByStage,
    projectsCount: projects.length,
    invoicesCount: invoices.length,
    invoiceTotals: { totalInvoiced, totalPaid, totalPending, totalOverdue },
    doubleEntryBalanced: Math.abs(Number(debitSumRow?.dr || 0) - Number(debitSumRow?.cr || 0)) < 0.01,
    clients,
    projects,
    invoices,
    recentLedgerEntries: ledger,
  };
}

function handleRequest(req) {
  if (!req || typeof req !== "object" || Array.isArray(req) || typeof req.method !== "string") {
    return {
      jsonrpc: "2.0",
      id: req && typeof req === "object" && !Array.isArray(req) && "id" in req ? req.id : null,
      error: { code: -32600, message: "Invalid Request" },
    };
  }

  const { id, method, params } = req;

  if (method === "initialize") {
    return rpcOk(id, {
      protocolVersion: "2024-11-05",
      capabilities: { tools: {}, resources: {} },
      serverInfo: { name: "autoxcloser-mcp-server", version: "2.1.0" },
    });
  }

  if (method === "notifications/initialized" || id === undefined) {
    return null;
  }

  if (method === "ping") {
    return rpcOk(id, {});
  }

  if (method === "tools/list") {
    return rpcOk(id, { tools: TOOLS });
  }

  let db;
  try {
    db = openDatabase();
  } catch (err) {
    return rpcError(id, -32603, `SQLite open failed (${DB_PATH}): ${err instanceof Error ? err.message : String(err)}`);
  }

  try {
    if (method === "tools/call") {
      if (!params || typeof params !== "object" || typeof params.name !== "string") {
        return rpcError(id, -32602, "Invalid params: tool name is required");
      }
      const { name, arguments: rawArgs } = params;
      const args = rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs) ? rawArgs : {};

      if (name === "get_dashboard_summary") {
        return rpcOk(id, { content: [{ type: "text", text: JSON.stringify(computeOverview(db), null, 2) }] });
      }

      if (name === "list_clients") {
        let rows = db.prepare("SELECT * FROM clients ORDER BY updated_at DESC").all();
        if (typeof args.query === "string" && args.query.trim()) {
          const q = args.query.trim().toLowerCase();
          rows = rows.filter(
            (c) =>
              (c.name && c.name.toLowerCase().includes(q)) ||
              (c.company && c.company.toLowerCase().includes(q)) ||
              (c.email && c.email.toLowerCase().includes(q))
          );
        }
        if (typeof args.pipeline_stage === "string" && args.pipeline_stage.trim()) {
          const st = normalizeStage(args.pipeline_stage.trim());
          rows = rows.filter((c) => c.pipeline_stage === st);
        }
        return rpcOk(id, { content: [{ type: "text", text: JSON.stringify(rows, null, 2) }] });
      }

      if (name === "create_client") {
        if (typeof args.name !== "string" || !args.name.trim()) {
          return rpcError(id, -32602, "Invalid params: non-empty string 'name' is required");
        }
        const cid = crypto.randomUUID();
        const country = typeof args.country === "string" && args.country.trim() ? args.country.trim() : "India";
        const clientType =
          args.client_type === "domestic" || args.client_type === "international"
            ? args.client_type
            : country.toLowerCase() === "india"
            ? "domestic"
            : "international";
        const stage = normalizeStage(String(args.pipeline_stage || "lead"));
        db.prepare(
          `INSERT INTO clients (id, name, email, phone, company, country, gst_number, client_type, pipeline_stage)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          cid,
          args.name.trim().slice(0, 200),
          typeof args.email === "string" ? args.email.trim().slice(0, 200) : null,
          typeof args.phone === "string" ? args.phone.trim().slice(0, 64) : null,
          typeof args.company === "string" && args.company.trim()
            ? args.company.trim().slice(0, 200)
            : args.name.trim().slice(0, 200),
          country,
          typeof args.gst_number === "string" ? args.gst_number.trim().slice(0, 32) : null,
          clientType,
          stage
        );
        return rpcOk(id, {
          content: [{ type: "text", text: `Client '${args.name.trim()}' created in live SQLite CRM with ID ${cid}.` }],
        });
      }

      if (name === "update_client_stage") {
        const cid = String(args.client_id || "").trim();
        const stage = normalizeStage(String(args.pipeline_stage || ""));
        if (!cid || !VALID_STAGES.has(stage)) {
          return rpcError(id, -32602, "Invalid client_id or pipeline_stage");
        }
        const info = db
          .prepare("UPDATE clients SET pipeline_stage = ?, updated_at = datetime('now') WHERE id = ?")
          .run(stage, cid);
        if (info.changes === 0) {
          return rpcError(id, -32602, `Client not found: ${cid}`);
        }
        return rpcOk(id, {
          content: [{ type: "text", text: `Client ${cid} moved to stage '${stage}'.` }],
        });
      }

      if (name === "list_projects") {
        let rows = db
          .prepare(
            `SELECT p.*, c.name AS client_name FROM projects p
             LEFT JOIN clients c ON c.id = p.client_id
             ORDER BY p.updated_at DESC`
          )
          .all();
        if (typeof args.status === "string" && args.status !== "all") {
          rows = rows.filter((p) => p.status === args.status);
        }
        return rpcOk(id, { content: [{ type: "text", text: JSON.stringify(rows, null, 2) }] });
      }

      if (name === "list_invoices") {
        let rows = db
          .prepare(
            `SELECT i.*, c.name AS client_name FROM invoices i
             LEFT JOIN clients c ON c.id = i.client_id
             ORDER BY i.created_at DESC`
          )
          .all();
        if (typeof args.status === "string" && args.status !== "all") {
          rows = rows.filter((inv) => inv.status === args.status);
        }
        return rpcOk(id, { content: [{ type: "text", text: JSON.stringify(rows, null, 2) }] });
      }

      if (name === "get_invoice_details") {
        const invId = String(args.invoice_id || "").trim();
        const invoice = db
          .prepare("SELECT i.*, c.name AS client_name, c.company AS client_company FROM invoices i LEFT JOIN clients c ON c.id = i.client_id WHERE i.id = ?")
          .get(invId);
        if (!invoice) {
          return rpcError(id, -32602, `Invoice not found: ${invId}`);
        }
        const items = db.prepare("SELECT * FROM invoice_items WHERE invoice_id = ?").all(invId);
        return rpcOk(id, { content: [{ type: "text", text: JSON.stringify({ invoice, items }, null, 2) }] });
      }

      if (name === "create_invoice") {
        const clientId = String(args.client_id || "").trim();
        const desc = String(args.description || "").trim();
        const amount = Number(args.amount);
        if (!clientId || !desc || !Number.isFinite(amount) || amount <= 0) {
          return rpcError(id, -32602, "client_id, description, and positive amount are required");
        }
        const isExport = Boolean(args.is_export);
        const gstRate = isExport ? 0 : Number(args.gst_rate ?? 18);
        const gstAmount = Number(((amount * gstRate) / 100).toFixed(2));
        const total = Number((amount + gstAmount).toFixed(2));
        const currency = ["INR", "USD", "EUR", "GBP", "AED"].includes(String(args.currency))
          ? String(args.currency)
          : "INR";
        const sacCode = typeof args.sac_code === "string" && args.sac_code.trim() ? args.sac_code.trim().slice(0, 16) : "998314";
        const notes = typeof args.notes === "string" && args.notes.trim() ? args.notes.trim() : null;

        const invId = crypto.randomUUID();
        const countRow = db.prepare("SELECT COUNT(*) AS cnt FROM invoices").get();
        const seq = Number(countRow?.cnt || 0) + 1;
        const invNumber = `AXC-${new Date().getFullYear()}-${String(seq).padStart(4, "0")}`;

        db.prepare(
          `INSERT INTO invoices (id, client_id, invoice_number, subtotal, gst_rate, gst_amount, total, currency, status, lut_declaration, sac_code, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)`
        ).run(invId, clientId, invNumber, amount, gstRate, gstAmount, total, currency, isExport ? "true" : "false", sacCode, notes);

        db.prepare(
          `INSERT INTO invoice_items (id, invoice_id, description, quantity, unit_price, amount)
           VALUES (?, ?, ?, 1, ?, ?)`
        ).run(crypto.randomUUID(), invId, desc.slice(0, 200), amount, amount);

        return rpcOk(id, {
          content: [{ type: "text", text: `Created Invoice ${invNumber} (${currency} ${total}) in live SQLite DB.` }],
        });
      }

      if (name === "list_ledger_entries") {
        const lim = Math.min(Math.max(Number(args.limit) || 50, 1), 250);
        const rows = db
          .prepare("SELECT * FROM ledger_entries ORDER BY entry_date DESC, created_at DESC LIMIT ?")
          .all(lim);
        return rpcOk(id, { content: [{ type: "text", text: JSON.stringify(rows, null, 2) }] });
      }

      if (name === "get_financial_reports") {
        const invoices = db.prepare("SELECT total, currency, status, gst_amount, subtotal, lut_declaration FROM invoices").all();
        const ledger = db.prepare("SELECT * FROM ledger_entries ORDER BY entry_date DESC, created_at DESC LIMIT 50").all();
        const debitSumRow = db.prepare("SELECT COALESCE(SUM(debit), 0) AS dr, COALESCE(SUM(credit), 0) AS cr FROM ledger_entries").get();

        const revenueByCurrency = {};
        const pendingByCurrency = {};
        let totalGst = 0;
        let exportTurnover = 0;
        for (const inv of invoices) {
          const cur = inv.currency || "INR";
          const amt = Number(inv.total || 0);
          totalGst += Number(inv.gst_amount || 0);
          if (inv.lut_declaration === "true") {
            exportTurnover += Number(inv.subtotal || 0);
          }
          if (inv.status === "paid") {
            revenueByCurrency[cur] = (revenueByCurrency[cur] || 0) + amt;
          } else if (inv.status !== "cancelled") {
            pendingByCurrency[cur] = (pendingByCurrency[cur] || 0) + amt;
          }
        }

        const totalDebit = Number(debitSumRow?.dr || 0);
        const totalCredit = Number(debitSumRow?.cr || 0);

        return rpcOk(id, {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  databasePath: DB_PATH,
                  doubleEntryBalanced: Math.abs(totalDebit - totalCredit) < 0.01,
                  totalDebit,
                  totalCredit,
                  totalGstCollected: totalGst,
                  exportTurnoverUnderLut: exportTurnover,
                  revenueByCurrency,
                  pendingByCurrency,
                  recentLedgerEntries: ledger.slice(0, 15),
                },
                null,
                2
              ),
            },
          ],
        });
      }

      if (name === "record_expense_voucher") {
        const amount = Number(args.amount);
        if (!Number.isFinite(amount) || amount <= 0) {
          return rpcError(id, -32602, "Invalid params: 'amount' must be a positive finite number");
        }
        if (typeof args.debit_account !== "string" || !args.debit_account.trim()) {
          return rpcError(id, -32602, "Invalid params: 'debit_account' is required");
        }
        if (typeof args.narration !== "string" || !args.narration.trim()) {
          return rpcError(id, -32602, "Invalid params: 'narration' is required");
        }

        const date = new Date().toISOString().slice(0, 10);
        const debitAccount = args.debit_account.trim().slice(0, 120);
        const creditAccount =
          typeof args.credit_account === "string" && args.credit_account.trim()
            ? args.credit_account.trim().slice(0, 120)
            : "Bank & Cash Accounts";
        const narration = args.narration.trim().slice(0, 500);

        const stmt = db.prepare(
          `INSERT INTO ledger_entries (id, entry_date, account_name, debit, credit, narration) VALUES (?, ?, ?, ?, ?, ?)`
        );
        stmt.run(crypto.randomUUID(), date, debitAccount, amount, 0, narration);
        stmt.run(crypto.randomUUID(), date, creditAccount, 0, amount, narration);

        return rpcOk(id, {
          content: [
            {
              type: "text",
              text: `Posted double-entry voucher (${amount}): Dr ${debitAccount} / Cr ${creditAccount} to Accounting Prime ledger.`,
            },
          ],
        });
      }

      return rpcError(id, -32601, `Tool '${name}' not found`);
    }

    if (method === "resources/list") {
      return rpcOk(id, { resources: RESOURCES });
    }

    if (method === "resources/read") {
      const uri = params && typeof params === "object" ? params.uri : undefined;
      if (uri === "autoxcloser://overview") {
        return rpcOk(id, {
          contents: [{ uri, mimeType: "application/json", text: JSON.stringify(computeOverview(db), null, 2) }],
        });
      }
      if (uri === "autoxcloser://crm/clients" || uri === "autoxcloser://crm/pipeline") {
        const clients = db.prepare("SELECT * FROM clients ORDER BY updated_at DESC").all();
        return rpcOk(id, {
          contents: [{ uri, mimeType: "application/json", text: JSON.stringify(clients, null, 2) }],
        });
      }
      if (uri === "autoxcloser://projects") {
        const projects = db.prepare("SELECT * FROM projects ORDER BY updated_at DESC").all();
        return rpcOk(id, {
          contents: [{ uri, mimeType: "application/json", text: JSON.stringify(projects, null, 2) }],
        });
      }
      if (uri === "autoxcloser://accounting/invoices" || uri === "autoxcloser://accounting/reports") {
        const overview = computeOverview(db);
        const payload = uri === "autoxcloser://accounting/invoices" ? overview.invoices : overview;
        return rpcOk(id, {
          contents: [{ uri, mimeType: "application/json", text: JSON.stringify(payload, null, 2) }],
        });
      }
      return rpcError(id, -32602, `Resource not found: ${String(uri || "")}`);
    }

    return rpcError(id, -32601, `Method '${method}' not supported`);
  } finally {
    db.close();
  }
}

const args = process.argv.slice(2);
const isHttpMode = args.includes("--http");

if (isHttpMode) {
  const portIdx = args.indexOf("--port");
  const port = portIdx >= 0 && Number(args[portIdx + 1]) > 0 ? Number(args[portIdx + 1]) : 8765;
  const sseClients = new Set();
  const MCP_AUTH_TOKEN = (process.env.AUTOXCLOSER_MCP_TOKEN || "").trim();
  const ALLOWED_ORIGINS = [
    /^https:\/\/(chatgpt\.com|chat\.openai\.com|claude\.ai)$/i,
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i,
    /^tauri:\/\/localhost$/i,
  ];

  function isOriginAllowed(origin) {
    return typeof origin === "string" && ALLOWED_ORIGINS.some((rx) => rx.test(origin));
  }

  function isAuthorized(req) {
    if (!MCP_AUTH_TOKEN) return true;
    const authHeader = req.headers["authorization"] || "";
    const prefix = "Bearer ";
    if (!authHeader.startsWith(prefix)) return false;
    const supplied = authHeader.slice(prefix.length).trim();
    const a = Buffer.from(supplied, "utf8");
    const b = Buffer.from(MCP_AUTH_TOKEN, "utf8");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  const server = http.createServer((req, res) => {
    const reqOrigin = req.headers.origin;
    if (reqOrigin) {
      if (!isOriginAllowed(reqOrigin)) {
        res.writeHead(403, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Origin not allowed" }));
        return;
      }
      res.setHeader("Access-Control-Allow-Origin", reqOrigin);
      res.setHeader("Vary", "Origin");
    }
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, Mcp-Session-Id");
    res.setHeader("X-Content-Type-Options", "nosniff");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const urlPath = (req.url || "/").split("?")[0];

    if (req.method === "GET" && urlPath === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok", server: "autoxcloser-mcp", version: "2.1.0", authRequired: Boolean(MCP_AUTH_TOKEN) }));
      return;
    }

    if (!isAuthorized(req)) {
      res.writeHead(401, { "Content-Type": "application/json", "WWW-Authenticate": "Bearer" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Unauthorized: valid Bearer token required" } }));
      return;
    }

    if (req.method === "GET" && urlPath === "/sse") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      res.write(`event: endpoint\ndata: /messages\n\n`);
      sseClients.add(res);
      req.on("close", () => sseClients.delete(res));
      return;
    }

    if (req.method === "POST" && (urlPath === "/mcp" || urlPath === "/messages")) {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
        if (Buffer.byteLength(body, "utf8") > MAX_LINE_BYTES) {
          res.writeHead(413, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Payload too large" } }));
          req.destroy();
        }
      });
      req.on("end", () => {
        try {
          const parsed = JSON.parse(body);
          const reply = handleRequest(parsed);
          if (urlPath === "/messages" && sseClients.size > 0 && reply) {
            for (const clientRes of sseClients) {
              clientRes.write(`event: message\ndata: ${JSON.stringify(reply)}\n\n`);
            }
          }
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify(reply || { ok: true }));
        } catch {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }));
        }
      });
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found. Use POST /mcp or GET /sse" }));
  });

  server.listen(port, "127.0.0.1", () => {
    console.log(`AutoXcloser MCP HTTP/SSE server listening at http://127.0.0.1:${port}/mcp (DB: ${DB_PATH})`);
  });
} else {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: false,
  });

  rl.on("line", (line) => {
    if (Buffer.byteLength(line, "utf8") > MAX_LINE_BYTES) {
      process.stdout.write(
        JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request exceeds 1 MiB limit" } }) + "\n"
      );
      return;
    }
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const req = JSON.parse(trimmed);
      const res = handleRequest(req);
      if (res) {
        process.stdout.write(JSON.stringify(res) + "\n");
      }
    } catch {
      process.stdout.write(
        JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error: invalid JSON" } }) + "\n"
      );
    }
  });
}
