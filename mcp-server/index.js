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
import crypto from "crypto";

const DATA_DIR = path.join(
  process.env.APPDATA || process.env.HOME || ".",
  ".autoxcloser"
);
const ALLOWED_STORES = new Set(["clients", "invoices", "ledger"]);
const MAX_LINE_BYTES = 1024 * 1024; // 1 MiB max RPC line

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function resolveStorePath(key) {
  if (!ALLOWED_STORES.has(key)) {
    throw new Error(`Invalid store key: ${key}`);
  }
  return path.join(DATA_DIR, `${key}.json`);
}

function loadStore(key, defaultValue) {
  ensureDataDir();
  const filePath = resolveStorePath(key);
  if (!fs.existsSync(filePath)) {
    return structuredClone(defaultValue);
  }
  const stat = fs.statSync(filePath);
  if (stat.size > 50 * 1024 * 1024) {
    throw new Error(`Store ${key} exceeds 50 MiB safety bound`);
  }
  // Do NOT silently swallow corruption and overwrite real data with seed defaults
  return JSON.parse(fs.readFileSync(filePath, "utf-8"));
}

function saveStore(key, data) {
  ensureDataDir();
  const filePath = resolveStorePath(key);
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf-8");
  fs.renameSync(tmpPath, filePath);
}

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

const TOOLS = [
  {
    name: "list_clients",
    description: "Search or list clients in AutoXcloser CRM with pipeline stage and tax category (Domestic 18% GST vs International LUT).",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional name, company, or email filter" },
        pipeline_stage: { type: "string", enum: ["lead", "contacted", "proposal", "proposal_sent", "negotiation", "won", "lost"] },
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
        amount: { type: "number", description: "Positive expense amount in INR" },
        debit_account: { type: "string", description: "e.g. Cloud & AI API Compute" },
        credit_account: { type: "string", description: "e.g. Bank & Cash Accounts" },
        narration: { type: "string", description: "Voucher narration / business purpose" },
      },
      required: ["amount", "debit_account", "narration"],
    },
  },
];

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

function rpcError(id, code, message) {
  if (id === undefined) return null; // Notification: never send JSON-RPC response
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
      serverInfo: { name: "autoxcloser-mcp-server", version: "1.1.0" },
    });
  }

  if (method === "notifications/initialized" || id === undefined) {
    return null;
  }

  if (method === "tools/list") {
    return rpcOk(id, { tools: TOOLS });
  }

  if (method === "tools/call") {
    if (!params || typeof params !== "object" || typeof params.name !== "string") {
      return rpcError(id, -32602, "Invalid params: tool name is required");
    }
    const { name, arguments: rawArgs } = params;
    const args = rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs) ? rawArgs : {};

    try {
      if (name === "list_clients") {
        let clients = loadStore("clients", DEFAULT_CLIENTS);
        if (typeof args.query === "string" && args.query.trim()) {
          const q = args.query.trim().toLowerCase();
          clients = clients.filter(
            (c) =>
              (c.name && c.name.toLowerCase().includes(q)) ||
              (c.company && c.company.toLowerCase().includes(q)) ||
              (c.email && c.email.toLowerCase().includes(q))
          );
        }
        if (typeof args.pipeline_stage === "string" && args.pipeline_stage.trim()) {
          const st = args.pipeline_stage.trim();
          clients = clients.filter((c) => c.pipeline_stage === st);
        }
        return rpcOk(id, {
          content: [{ type: "text", text: JSON.stringify(clients, null, 2) }],
        });
      }

      if (name === "create_client") {
        if (typeof args.name !== "string" || !args.name.trim()) {
          return rpcError(id, -32602, "Invalid params: non-empty string 'name' is required");
        }
        const clients = loadStore("clients", DEFAULT_CLIENTS);
        const country = typeof args.country === "string" && args.country.trim() ? args.country.trim() : "India";
        const newClient = {
          id: "c_" + crypto.randomUUID(),
          name: args.name.trim().slice(0, 200),
          company: typeof args.company === "string" && args.company.trim() ? args.company.trim().slice(0, 200) : args.name.trim().slice(0, 200),
          email: typeof args.email === "string" ? args.email.trim().slice(0, 200) : null,
          country,
          client_type: args.client_type === "domestic" || args.client_type === "international"
            ? args.client_type
            : country === "India" ? "domestic" : "international",
          pipeline_stage: typeof args.pipeline_stage === "string" ? args.pipeline_stage : "lead",
          gst_number: typeof args.gst_number === "string" ? args.gst_number.trim().slice(0, 32) : null,
          created_at: new Date().toISOString(),
        };
        clients.unshift(newClient);
        saveStore("clients", clients);
        return rpcOk(id, {
          content: [
            {
              type: "text",
              text: `Client '${newClient.name}' created in AutoXcloser CRM with ID ${newClient.id}.`,
            },
          ],
        });
      }

      if (name === "list_invoices") {
        let invoices = loadStore("invoices", DEFAULT_INVOICES);
        if (typeof args.status === "string" && args.status !== "all") {
          invoices = invoices.filter((i) => i.status === args.status);
        }
        return rpcOk(id, {
          content: [{ type: "text", text: JSON.stringify(invoices, null, 2) }],
        });
      }

      if (name === "get_financial_reports") {
        const invoices = loadStore("invoices", DEFAULT_INVOICES);
        const ledger = loadStore("ledger", DEFAULT_LEDGER);

        const revenueByCurrency = {};
        const pendingByCurrency = {};
        for (const inv of invoices) {
          const cur = inv.currency || "INR";
          const amt = Number(inv.total || 0);
          if (inv.status === "paid") {
            revenueByCurrency[cur] = (revenueByCurrency[cur] || 0) + amt;
          } else if (inv.status !== "cancelled") {
            pendingByCurrency[cur] = (pendingByCurrency[cur] || 0) + amt;
          }
        }

        const totalDebit = ledger.reduce((s, e) => s + Number(e.debit || 0), 0);
        const totalCredit = ledger.reduce((s, e) => s + Number(e.credit || 0), 0);

        const summary = {
          complianceStandard: "India DPDP Act (2023) & GST Act (2017)",
          doubleEntryBalanced: Math.abs(totalDebit - totalCredit) < 0.01,
          revenueByCurrency,
          pendingByCurrency,
          recentLedgerEntries: ledger.slice(0, 5),
        };

        return rpcOk(id, {
          content: [{ type: "text", text: JSON.stringify(summary, null, 2) }],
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

        const ledger = loadStore("ledger", DEFAULT_LEDGER);
        const date = new Date().toISOString().slice(0, 10);
        const uid = crypto.randomUUID();
        const debitAccount = args.debit_account.trim().slice(0, 120);
        const creditAccount =
          typeof args.credit_account === "string" && args.credit_account.trim()
            ? args.credit_account.trim().slice(0, 120)
            : "Bank & Cash Accounts";
        const narration = args.narration.trim().slice(0, 500);

        const dr = { id: `l_${uid}_dr`, entry_date: date, account_name: debitAccount, debit: amount, credit: 0, narration };
        const cr = { id: `l_${uid}_cr`, entry_date: date, account_name: creditAccount, debit: 0, credit: amount, narration };
        ledger.unshift(dr, cr);
        saveStore("ledger", ledger);

        return rpcOk(id, {
          content: [
            {
              type: "text",
              text: `Journal voucher of ${amount} posted to '${debitAccount}' in AutoXcloser General Ledger.`,
            },
          ],
        });
      }

      return rpcError(id, -32601, `Tool '${name}' not found`);
    } catch (err) {
      return rpcError(id, -32603, `Internal store error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (method === "resources/list") {
    return rpcOk(id, { resources: RESOURCES });
  }

  if (method === "resources/read") {
    const uri = params && typeof params === "object" ? params.uri : undefined;
    try {
      if (uri === "autoxcloser://crm/clients") {
        const clients = loadStore("clients", DEFAULT_CLIENTS);
        return rpcOk(id, {
          contents: [{ uri, mimeType: "application/json", text: JSON.stringify(clients, null, 2) }],
        });
      }
      if (uri === "autoxcloser://accounting/reports") {
        const invoices = loadStore("invoices", DEFAULT_INVOICES);
        return rpcOk(id, {
          contents: [{ uri, mimeType: "application/json", text: JSON.stringify(invoices, null, 2) }],
        });
      }
      return rpcError(id, -32602, `Resource not found: ${String(uri || "")}`);
    } catch (err) {
      return rpcError(id, -32603, `Resource read failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return rpcError(id, -32601, `Method '${method}' not supported`);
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
