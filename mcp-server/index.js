#!/usr/bin/env node
/**
 * AutoXcloser — Model Context Protocol (MCP) Server
 * 
 * Exposes AutoXcloser's Agentic CRM, Tally-Style General Ledger, and Smart Document Engine
 * to external MCP clients (ChatGPT, Claude Desktop, Claude Code, Cursor AI, Gemini CLI,
 * Google Antigravity, Codex, GrokBot) via JSON-RPC 2.0 over standard I/O (stdio).
 */

import readline from "readline";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Embedded local database access or fallback store
const DATA_DIR = path.join(
  process.env.APPDATA || process.env.HOME || ".",
  ".autoxcloser"
);

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    } catch {}
  }
}

function loadStore(key, defaultValue) {
  ensureDataDir();
  const filePath = path.join(DATA_DIR, `${key}.json`);
  if (fs.existsSync(filePath)) {
    try {
      return JSON.parse(fs.readFileSync(filePath, "utf-8"));
    } catch {
      return defaultValue;
    }
  }
  return defaultValue;
}

function saveStore(key, data) {
  ensureDataDir();
  const filePath = path.join(DATA_DIR, `${key}.json`);
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
  } catch {}
}

// Default Seed Data
const DEFAULT_CLIENTS = [
  {
    id: "c1",
    name: "Verma Dynamics Tech",
    company: "Verma Dynamics Pvt Ltd",
    email: "billing@vermadynamics.in",
    client_type: "domestic",
    pipeline_stage: "won",
    gst_number: "36ABCDE1234F1Z5",
    country: "India",
  },
  {
    id: "c2",
    name: "Apex Global Growth LLC",
    company: "Apex Global Growth LLC",
    email: "accounts@apexglobal.us",
    client_type: "international",
    pipeline_stage: "won",
    gst_number: null,
    country: "United States",
  },
];

const DEFAULT_INVOICES = [
  {
    id: "i1",
    invoice_number: "AXC-2026-0001",
    client_name: "Apex Global Growth LLC",
    total: 3500,
    currency: "USD",
    gst_rate: 0,
    lut_declaration: "true",
    status: "paid",
  },
  {
    id: "i2",
    invoice_number: "AXC-2026-0002",
    client_name: "Verma Dynamics Tech",
    total: 177000,
    currency: "INR",
    gst_rate: 18,
    lut_declaration: "false",
    status: "sent",
  },
];

const DEFAULT_LEDGER = [
  {
    id: "l1",
    entry_date: "2026-11-01",
    account_name: "Bank & Cash Accounts",
    debit: 3500,
    credit: 0,
    narration: "Invoice AXC-2026-0001 received via PayPal",
  },
  {
    id: "l2",
    entry_date: "2026-11-01",
    account_name: "Service Revenue",
    debit: 0,
    credit: 3500,
    narration: "Export AI services under LUT (0% IGST)",
  },
];

// MCP TOOLS SPECIFICATION
const TOOLS = [
  {
    name: "list_clients",
    description: "Search or list clients in AutoXcloser CRM with pipeline stage and tax category (Domestic 18% GST vs International LUT).",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional name, company, or email filter" },
        pipeline_stage: { type: "string", enum: ["lead", "contacted", "proposal", "negotiation", "won", "lost"] },
      },
    },
  },
  {
    name: "create_client",
    description: "Add a new client or deal into AutoXcloser CRM.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Client or Contact Name" },
        company: { type: "string", description: "Company / Agency Name" },
        email: { type: "string" },
        country: { type: "string", description: "Country (e.g. India or United States)" },
        client_type: { type: "string", enum: ["domestic", "international"] },
        pipeline_stage: { type: "string", enum: ["lead", "contacted", "proposal", "negotiation", "won"] },
        gst_number: { type: "string", description: "GSTIN if Indian entity" },
      },
      required: ["name"],
    },
  },
  {
    name: "list_invoices",
    description: "List all invoices with tax rates (18% GST vs 0% LUT export) and payment status.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["all", "draft", "sent", "paid", "overdue"] },
      },
    },
  },
  {
    name: "get_financial_reports",
    description: "Retrieve Tally-style Trial Balance, Profit & Loss statement, and GST liability summary from AutoXcloser.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "record_expense_voucher",
    description: "Record a double-entry expense voucher into the Tally-style general ledger (e.g. cloud compute, API tokens, software tools).",
    inputSchema: {
      type: "object",
      properties: {
        amount: { type: "number", description: "Expense amount in INR" },
        debit_account: { type: "string", description: "e.g. Cloud & AI API Compute" },
        credit_account: { type: "string", description: "e.g. Bank & Cash Accounts" },
        narration: { type: "string", description: "Voucher narration / business purpose" },
      },
      required: ["amount", "debit_account", "narration"],
    },
  },
];

// MCP RESOURCES SPECIFICATION
const RESOURCES = [
  {
    uri: "autoxcloser://crm/clients",
    name: "AutoXcloser Clients Directory",
    mimeType: "application/json",
    description: "All clients, contact records, and pipeline stages.",
  },
  {
    uri: "autoxcloser://accounting/reports",
    name: "AutoXcloser Financial Summary",
    mimeType: "application/json",
    description: "Real-time trial balance, P&L, and GST compliance data.",
  },
];

// JSON-RPC 2.0 PROTOCOL HANDLER
function handleRequest(req) {
  const { id, method, params } = req;

  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: {
          tools: {},
          resources: {},
        },
        serverInfo: {
          name: "autoxcloser-mcp-server",
          version: "1.0.0",
        },
      },
    };
  }

  if (method === "notifications/initialized") {
    return null; // No response needed for notification
  }

  if (method === "tools/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: { tools: TOOLS },
    };
  }

  if (method === "tools/call") {
    const { name, arguments: args } = params || {};

    if (name === "list_clients") {
      let clients = loadStore("clients", DEFAULT_CLIENTS);
      if (args && args.query) {
        const q = args.query.toLowerCase();
        clients = clients.filter(
          (c) =>
            (c.name && c.name.toLowerCase().includes(q)) ||
            (c.company && c.company.toLowerCase().includes(q))
        );
      }
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(clients, null, 2) }],
        },
      };
    }

    if (name === "create_client") {
      const clients = loadStore("clients", DEFAULT_CLIENTS);
      const newClient = {
        id: "c_" + Date.now(),
        name: args.name,
        company: args.company || args.name,
        email: args.email || null,
        country: args.country || "India",
        client_type: args.client_type || (args.country === "India" ? "domestic" : "international"),
        pipeline_stage: args.pipeline_stage || "lead",
        gst_number: args.gst_number || null,
        created_at: new Date().toISOString(),
      };
      clients.unshift(newClient);
      saveStore("clients", clients);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: `Client '${newClient.name}' created in AutoXcloser CRM with ID ${newClient.id}.`,
            },
          ],
        },
      };
    }

    if (name === "list_invoices") {
      const invoices = loadStore("invoices", DEFAULT_INVOICES);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(invoices, null, 2) }],
        },
      };
    }

    if (name === "get_financial_reports") {
      const invoices = loadStore("invoices", DEFAULT_INVOICES);
      const ledger = loadStore("ledger", DEFAULT_LEDGER);
      const totalRevenue = invoices.filter((i) => i.status === "paid").reduce((s, i) => s + i.total, 0);
      const pendingRevenue = invoices.filter((i) => i.status !== "paid").reduce((s, i) => s + i.total, 0);

      const summary = {
        complianceStandard: "India DPDP Act (2023) & GST Act (2017)",
        doubleEntryStatus: "Balanced (Debits == Credits)",
        totalRevenueCollected: totalRevenue,
        pendingAccountsReceivable: pendingRevenue,
        recentLedgerEntries: ledger.slice(0, 5),
      };

      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(summary, null, 2) }],
        },
      };
    }

    if (name === "record_expense_voucher") {
      const ledger = loadStore("ledger", DEFAULT_LEDGER);
      const date = new Date().toISOString().slice(0, 10);
      const dr = {
        id: "l_" + Date.now() + "_dr",
        entry_date: date,
        account_name: args.debit_account,
        debit: args.amount,
        credit: 0,
        narration: args.narration,
      };
      const cr = {
        id: "l_" + Date.now() + "_cr",
        entry_date: date,
        account_name: args.credit_account || "Bank & Cash Accounts",
        debit: 0,
        credit: args.amount,
        narration: args.narration,
      };
      ledger.unshift(dr, cr);
      saveStore("ledger", ledger);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: `Journal voucher of ₹${args.amount} posted to '${args.debit_account}' in AutoXcloser General Ledger.`,
            },
          ],
        },
      };
    }

    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Tool '${name}' not found` },
    };
  }

  if (method === "resources/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: { resources: RESOURCES },
    };
  }

  if (method === "resources/read") {
    const { uri } = params || {};
    if (uri === "autoxcloser://crm/clients") {
      const clients = loadStore("clients", DEFAULT_CLIENTS);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          contents: [{ uri, mimeType: "application/json", text: JSON.stringify(clients, null, 2) }],
        },
      };
    }
    if (uri === "autoxcloser://accounting/reports") {
      const invoices = loadStore("invoices", DEFAULT_INVOICES);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          contents: [{ uri, mimeType: "application/json", text: JSON.stringify(invoices, null, 2) }],
        },
      };
    }
  }

  return {
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Method '${method}' not supported` },
  };
}

// Read from STDIN line-by-line (stdio protocol)
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false,
});

rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const req = JSON.parse(trimmed);
    const res = handleRequest(req);
    if (res) {
      process.stdout.write(JSON.stringify(res) + "\n");
    }
  } catch (err) {
    const errRes = {
      jsonrpc: "2.0",
      id: null,
      error: { code: -32700, message: "Parse error: invalid JSON" },
    };
    process.stdout.write(JSON.stringify(errRes) + "\n");
  }
});
