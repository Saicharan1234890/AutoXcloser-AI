#!/usr/bin/env node
/**
 * AutoXcloser — Model Context Protocol (MCP) Server v2.0 (Live SQLite Bridge)
 *
 * Connects directly to the desktop SQLite database (`%LOCALAPPDATA%\AutoXcloser\autoxcloser.db`
 * on Windows, or platform local data dir) using Node's built-in `node:sqlite` (Node >= 22.5)
 * so external MCP bots (ChatGPT, Claude Desktop, Claude Code, Cursor, Gemini CLI,
 * Google Antigravity, Codex, GrokBot) read and write live AutoXcloser CRM, Projects,
 * Invoices, and Tally General Ledger data in real time.
 */

import readline from "readline";
import fs from "fs";
import path from "path";
import os from "os";
import crypto from "crypto";
import { DatabaseSync } from "node:sqlite";

const MAX_LINE_BYTES = 1024 * 1024; // 1 MiB max RPC line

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
    name: "list_clients",
    description: "Query live clients in AutoXcloser SQLite CRM with pipeline stage and tax category.",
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
    description: "Create a new client directly in AutoXcloser live SQLite CRM.",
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
    description: "List live delivery projects with client names, status, budget, and deadlines.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["all", "planning", "in_progress", "review", "completed", "on_hold"] },
      },
    },
  },
  {
    name: "list_invoices",
    description: "List live invoices with GST rates, currency, client name, and payment status.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["all", "draft", "sent", "paid", "overdue", "cancelled"] },
      },
    },
  },
  {
    name: "create_invoice",
    description: "Create a new invoice in AutoXcloser SQLite database.",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        description: { type: "string" },
        amount: { type: "number" },
        currency: { type: "string", enum: ["INR", "USD", "EUR", "GBP", "AED"] },
        gst_rate: { type: "number" },
        is_export: { type: "boolean" },
      },
      required: ["client_id", "description", "amount"],
    },
  },
  {
    name: "get_financial_reports",
    description: "Retrieve live Trial Balance, Profit & Loss summary, and GST totals from AutoXcloser SQLite.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "record_expense_voucher",
    description: "Post a double-entry expense/journal voucher into AutoXcloser live ledger_entries table.",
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
    uri: "autoxcloser://crm/clients",
    name: "AutoXcloser Live Clients Directory",
    mimeType: "application/json",
    description: "Live SQLite clients and sales pipeline stages.",
  },
  {
    uri: "autoxcloser://accounting/reports",
    name: "AutoXcloser Live Financial Summary",
    mimeType: "application/json",
    description: "Live SQLite invoices and Tally general ledger metrics.",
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
      serverInfo: { name: "autoxcloser-mcp-server", version: "2.0.0" },
    });
  }

  if (method === "notifications/initialized" || id === undefined) {
    return null;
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
        const invId = crypto.randomUUID();
        const countRow = db.prepare("SELECT COUNT(*) AS cnt FROM invoices").get();
        const seq = Number(countRow?.cnt || 0) + 1;
        const invNumber = `AXC-${new Date().getFullYear()}-${String(seq).padStart(4, "0")}`;

        db.prepare(
          `INSERT INTO invoices (id, client_id, invoice_number, subtotal, gst_rate, gst_amount, total, currency, status, lut_declaration)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)`
        ).run(invId, clientId, invNumber, amount, gstRate, gstAmount, total, currency, isExport ? "true" : "false");

        db.prepare(
          `INSERT INTO invoice_items (id, invoice_id, description, quantity, unit_price, amount)
           VALUES (?, ?, ?, 1, ?, ?)`
        ).run(crypto.randomUUID(), invId, desc.slice(0, 200), amount, amount);

        return rpcOk(id, {
          content: [{ type: "text", text: `Created Invoice ${invNumber} (${currency} ${total}) in live SQLite DB.` }],
        });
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
                  recentLedgerEntries: ledger.slice(0, 10),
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
              text: `Posted double-entry voucher (${amount}): Dr ${debitAccount} / Cr ${creditAccount} to live SQLite DB.`,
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
      if (uri === "autoxcloser://crm/clients") {
        const clients = db.prepare("SELECT * FROM clients ORDER BY updated_at DESC").all();
        return rpcOk(id, {
          contents: [{ uri, mimeType: "application/json", text: JSON.stringify(clients, null, 2) }],
        });
      }
      if (uri === "autoxcloser://accounting/reports") {
        const invoices = db.prepare("SELECT * FROM invoices ORDER BY created_at DESC").all();
        return rpcOk(id, {
          contents: [{ uri, mimeType: "application/json", text: JSON.stringify(invoices, null, 2) }],
        });
      }
      return rpcError(id, -32602, `Resource not found: ${String(uri || "")}`);
    }

    return rpcError(id, -32601, `Method '${method}' not supported`);
  } finally {
    db.close();
  }
}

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
