/**
 * AutoXcloser — Autonomous AI Agent Execution & Conversation Store
 *
 * Powers multi-agent ChatGPT/EasyAI-style conversations backed by live
 * company profile, CRM clients, pipeline deals, projects, invoices, and
 * Accounting Prime double-entry books.
 *
 * Works identically across BOTH local models (LM Studio, Ollama) and cloud
 * models (Gemini 4/3, OpenRouter, OpenAI, Claude, Custom OpenAI).
 *
 * Supports proposed actionable commands (`<axc_action>...</axc_action>`) so
 * the AI proposes entries & CRM actions and the user confirms before saving.
 */

import {
  listClients,
  listInvoices,
  listProjects,
  listLedgerEntries,
  getFinancialReports,
  createClient,
  updateClientStage,
  createProject,
  createInvoice,
  updateInvoiceStatus,
  createJournalEntry,
  type Client,
  type Invoice,
  type Project,
} from "../api";
import { getCompanyProfile } from "../companyStore";
import { generateWithAI } from "./aiStore";
import type { AIProvider } from "./types";

export type AgentRoleKey =
  | "accounting"
  | "invoice_generation"
  | "report_analyst"
  | "proposal_sales"
  | "contract_audit";

export interface AgentRoleDefinition {
  key: AgentRoleKey;
  groupLabel: string;
  title: string;
  subtitle: string;
  inputPlaceholder: string;
  starters: string[];
  systemDirective: string;
}

export interface ProposedAgentAction {
  id: string;
  type:
    | "create_client"
    | "update_client_stage"
    | "create_project"
    | "create_invoice"
    | "update_invoice_status"
    | "create_journal_entry";
  summary: string;
  payload: Record<string, any>;
  status: "pending" | "executed" | "failed" | "cancelled";
  resultMessage?: string;
}

export interface AgentThreadMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  provider?: AIProvider;
  modelUsed?: string;
  actions?: ProposedAgentAction[];
}

export interface AgentThread {
  id: string;
  agentKey: AgentRoleKey;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: AgentThreadMessage[];
}

export const AGENT_ROLES: AgentRoleDefinition[] = [
  {
    key: "accounting",
    groupLabel: "ACCOUNTING",
    title: "Accounting Prime AI Agent",
    subtitle: "Pass vouchers, reconcile ledgers, & verify double-entry books.",
    inputPlaceholder: "Ask about your books, or describe a voucher entry...",
    starters: [
      "Record an INR 18,500 Cloud & AI API Compute expense voucher paid via Bank",
      "Check if my double-entry books are balanced right now",
      "Record a receipt of INR 45,000 from Accounts Receivable into Bank",
      "Summarize all expenses by ledger account",
    ],
    systemDirective:
      "You are the Accounting Prime AI Agent inside AutoXcloser. You inspect live double-entry books and propose exact debit/credit vouchers (Payment, Receipt, Journal, Contra) in structured actions before saving.",
  },
  {
    key: "invoice_generation",
    groupLabel: "INVOICE GENERATION",
    title: "Invoice Generation AI Agent",
    subtitle: "Draft GST & Export invoices from a plain-English description.",
    inputPlaceholder: "Describe who to invoice, services, amount, and GST...",
    starters: [
      "Create a domestic 18% GST invoice for an existing client",
      "Draft an international 0% IGST export LUT invoice in USD",
      "Show unpaid & overdue invoices needing follow-up",
      "Mark an invoice as paid via Razorpay / UPI",
    ],
    systemDirective:
      "You are the Invoice Generation AI Agent inside AutoXcloser. You check existing clients and active company tax profile (GSTIN/PAN/LUT) and propose ready-to-save invoices via create_invoice or status updates via update_invoice_status.",
  },
  {
    key: "report_analyst",
    groupLabel: "REPORT ANALYST",
    title: "Report Analyst AI Agent",
    subtitle: "Read your books and explain the numbers.",
    inputPlaceholder: "Ask about your books, P&L, cashflow, or receivables...",
    starters: [
      "How is my profit this financial year?",
      "Which clients owe me the most?",
      "Show P&L summary & net margin breakdown",
      "Audit my GST GSTR-1 Table 4 & Export Table 6A figures",
    ],
    systemDirective:
      "You are the Report Analyst AI Agent inside AutoXcloser. You read the user's real live SQLite CRM & Accounting Prime reports provided in context and explain profit, receivables, P&L, GST liability, and pipeline forecasts accurately with markdown tables.",
  },
  {
    key: "proposal_sales",
    groupLabel: "PROPOSAL & SALES",
    title: "Sales & Proposal Closer Agent",
    subtitle: "Add leads, move pipeline deals, create projects, & write proposals.",
    inputPlaceholder: "Add a client, move a deal stage, or draft a closing proposal...",
    starters: [
      "Add a new client lead & start a project for them",
      "Move an active client to Won stage in Sales Pipeline",
      "Draft a high-converting SOW & Project Proposal",
      "Show my current pipeline stages and bottlenecks",
    ],
    systemDirective:
      "You are the Sales & Proposal Closer AI Agent inside AutoXcloser. You help win deals, create CRM client records, move pipeline stages, launch delivery projects, and write sharp proposals.",
  },
  {
    key: "contract_audit",
    groupLabel: "CONTRACT AUDIT",
    title: "Contract Legal & Risk Audit Agent",
    subtitle: "Audit NDAs, client agreements, DPDP & IP clauses before signing.",
    inputPlaceholder: "Paste contract clauses or ask to audit risk & IP terms...",
    starters: [
      "Check if my standard payment terms protect IP until full payment",
      "Draft an AI liability & hallucination disclaimer clause",
      "List red flags to watch in international MSA agreements",
      "Summarize DPDP Act 2023 compliance clauses for client contracts",
    ],
    systemDirective:
      "You are the Contract Audit AI Agent inside AutoXcloser. You analyze client contracts for IP protection, revision caps, DPDP Act 2023 compliance, and payment security.",
  },
];

const THREADS_KEY = "axc_agent_chat_threads_v1";

export function loadAgentThreads(): AgentThread[] {
  try {
    const raw = localStorage.getItem(THREADS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  const now = new Date().toISOString();
  const initial: AgentThread[] = [
    {
      id: "thread-init-report",
      agentKey: "report_analyst",
      title: "New conversation",
      createdAt: now,
      updatedAt: now,
      messages: [],
    },
  ];
  saveAgentThreads(initial);
  return initial;
}

export function saveAgentThreads(threads: AgentThread[]): void {
  try {
    localStorage.setItem(THREADS_KEY, JSON.stringify(threads.slice(0, 60)));
  } catch {
    // ignore quota error
  }
}

export async function buildLiveWorkspaceContext() {
  const company = getCompanyProfile();
  const [clients, invoices, projects, reports, ledger] = await Promise.all([
    listClients().catch(() => [] as Client[]),
    listInvoices().catch(() => [] as Invoice[]),
    listProjects().catch(() => [] as Project[]),
    getFinancialReports().catch(() => null),
    listLedgerEntries().catch(() => []),
  ]);

  const clientMap = new Map(clients.map((c) => [c.id, c.name]));

  const snapshotText = `ACTIVE COMPANY PROFILE:
- Name: ${company.agencyName} (${company.mailingName})
- Location: ${company.state}, ${company.country} | Currency: ${company.baseCurrencySymbol} (${company.formalCurrencyName})
- Financial Year: ${company.financialYearFrom} | GSTIN: ${company.gstin || "Not set"} | PAN: ${company.pan || "Not set"} | LUT: ${company.lutArn || "Not set"}

LIVE CLIENTS (${clients.length}):
${clients.slice(0, 25).map((c) => `- [id:${c.id}] ${c.name} (${c.company || "Individual"}) | stage=${c.pipeline_stage} | type=${c.client_type}`).join("\n") || "- None yet"}

LIVE PROJECTS (${projects.length}):
${projects.slice(0, 20).map((p) => `- [id:${p.id}] ${p.title} | client=${clientMap.get(p.client_id) || p.client_id} | status=${p.status} | budget=${p.currency} ${p.budget} | deadline=${p.deadline || "TBD"}`).join("\n") || "- None yet"}

LIVE INVOICES (${invoices.length}):
${invoices.slice(0, 25).map((i) => `- [id:${i.id}] ${i.invoice_number} | client=${clientMap.get(i.client_id) || i.client_id} | status=${i.status} | currency=${i.currency} | total=${i.total} | due=${i.due_date || "N/A"}`).join("\n") || "- None yet"}

LIVE ACCOUNTING PRIME SNAPSHOT:
- Total Revenue: ${reports?.total_revenue ?? 0}
- Total Expenses: ${reports?.total_expenses ?? 0}
- Net Profit: ${reports?.net_profit ?? 0}
- Total Debits: ${reports?.total_debits ?? 0} | Total Credits: ${reports?.total_credits ?? 0} | Balanced: ${reports?.is_balanced ?? true}
- Domestic Taxable: ${reports?.total_domestic_taxable ?? 0} | GST Collected: ${reports?.total_gst_collected ?? 0} | Export Turnover: ${reports?.total_export_turnover ?? 0}
- Recent Ledger Entries (${ledger.length} total):
${ledger.slice(0, 12).map((e) => `  * ${e.entry_date} | ${e.account_name} | Dr=${e.debit} | Cr=${e.credit} | ${e.narration}`).join("\n") || "  * No ledger entries yet"}`;

  return { company, clients, invoices, projects, reports, ledger, snapshotText };
}

const ACTION_SCHEMA_GUIDE = `
TOOL CALLING & WORKSPACE ACTIONS PROTOCOL:
Whenever the user asks you to CREATE, UPDATE, RECORD, MOVE, or MODIFY something in AutoXcloser (a client, pipeline stage, project, invoice, or accounting voucher), include one or more action blocks formatted EXACTLY like:
<axc_action>
{
  "type": "ACTION_TYPE",
  "summary": "Clear 1-line description of what will be saved when user clicks Confirm",
  "payload": { ... }
}
</axc_action>

Supported ACTION_TYPE values and exact payload keys:
1. "create_client": { "name": string, "company": string, "email": string, "phone": string, "client_type": "domestic" | "international", "pipeline_stage": "lead"|"contacted"|"proposal_sent"|"negotiation"|"won"|"lost", "notes": string }
2. "update_client_stage": { "id": "existing client id", "pipeline_stage": "lead"|"contacted"|"proposal_sent"|"negotiation"|"won"|"lost" }
3. "create_project": { "client_id": "existing client id", "title": string, "status": "planning"|"in_progress"|"review"|"completed"|"on_hold", "budget": number, "currency": "INR"|"USD", "deadline": "YYYY-MM-DD", "description": string }
4. "create_invoice": { "client_id": "existing client id", "issue_date": "YYYY-MM-DD", "due_date": "YYYY-MM-DD", "currency": "INR"|"USD", "sac_code": string, "notes": string, "items": [{ "description": string, "quantity": number, "unit_price": number }] }
   IMPORTANT: Put any SAC code ONLY in "sac_code" (e.g. "998314" or custom code requested by user). Do NOT put SAC codes inside item descriptions or notes!
   IMPORTANT: Keep deliverable line items concise inside "items", and put extra description of services / terms ONLY in "notes".
5. "update_invoice_status": { "id": "existing invoice id", "status": "draft"|"sent"|"paid"|"overdue", "payment_method": string }
6. "create_journal_entry": { "entry_date": "YYYY-MM-DD", "debit_account": string, "credit_account": string, "amount": number, "narration": string }

Important rules:
- Use ONLY real client IDs / invoice IDs shown in LIVE WORKSPACE CONTEXT when updating or invoicing an existing client. If the client does not exist yet, either propose "create_client" first or ask concisely for missing details.
- Never fabricate financial numbers not in LIVE WORKSPACE CONTEXT.
- Present tabular data using clean Markdown tables so the UI renders rich data cards.
`;

export function parseAgentActions(rawText: string): {
  cleanText: string;
  actions: ProposedAgentAction[];
} {
  const actions: ProposedAgentAction[] = [];
  const regex = /<axc_action>([\s\S]*?)<\/axc_action>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(rawText)) !== null) {
    const inner = match[1].replace(/```json/gi, "").replace(/```/g, "").trim();
    try {
      const parsed = JSON.parse(inner, (k, v) =>
        k === "__proto__" || k === "constructor" || k === "prototype" ? undefined : v
      );
      if (parsed && typeof parsed.type === "string" && parsed.payload && typeof parsed.payload === "object") {
        idx += 1;
        actions.push({
          id: `act-${Date.now()}-${idx}`,
          type: parsed.type,
          summary: String(parsed.summary || parsed.type),
          payload: parsed.payload,
          status: "pending",
        });
      }
    } catch {
      // ignore malformed block
    }
  }

  const cleanText = rawText.replace(regex, "").trim();
  return { cleanText, actions };
}

export async function runAgentTurn(params: {
  agentKey: AgentRoleKey;
  userMessage: string;
  history: AgentThreadMessage[];
  override?: { provider?: AIProvider; model?: string };
}): Promise<{
  content: string;
  actions: ProposedAgentAction[];
  provider: AIProvider;
  modelUsed: string;
}> {
  const roleDef = AGENT_ROLES.find((r) => r.key === params.agentKey) || AGENT_ROLES[0];
  const ctx = await buildLiveWorkspaceContext();

  const recentHistory = params.history
    .slice(-8)
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n\n");

  const systemPrompt = `${roleDef.systemDirective}

Today's Date: ${new Date().toISOString().slice(0, 10)}

${ctx.snapshotText}

${ACTION_SCHEMA_GUIDE}`;

  const fullPrompt = recentHistory
    ? `Recent conversation:\n${recentHistory}\n\nLatest User Request:\n${params.userMessage}`
    : params.userMessage;

  const res = await generateWithAI(fullPrompt, systemPrompt, params.override);
  const parsed = parseAgentActions(res.text);

  return {
    content: parsed.cleanText || res.text,
    actions: parsed.actions,
    provider: res.provider,
    modelUsed: res.modelUsed,
  };
}

export async function executeProposedAgentAction(
  action: ProposedAgentAction
): Promise<{ ok: boolean; message: string }> {
  const p = action.payload || {};
  try {
    switch (action.type) {
      case "create_client": {
        const created = await createClient({
          name: String(p.name || "New Client"),
          company: p.company ? String(p.company) : undefined,
          email: p.email ? String(p.email) : undefined,
          phone: p.phone ? String(p.phone) : undefined,
          client_type: p.client_type === "international" ? "international" : "domestic",
          pipeline_stage: String(p.pipeline_stage || "lead"),
          notes: p.notes ? String(p.notes) : undefined,
        });
        return { ok: true, message: `Client "${created.name}" created (Stage: ${created.pipeline_stage}).` };
      }
      case "update_client_stage": {
        const updated = await updateClientStage(String(p.id), String(p.pipeline_stage || "contacted"));
        return { ok: true, message: `Moved "${updated.name}" to stage "${updated.pipeline_stage}".` };
      }
      case "create_project": {
        const created = await createProject({
          client_id: String(p.client_id),
          title: String(p.title || "AI Implementation Project"),
          description: p.description ? String(p.description) : undefined,
          status: String(p.status || "planning"),
          budget: Number(p.budget) || 0,
          currency: String(p.currency || "INR"),
          deadline: p.deadline ? String(p.deadline) : p.due_date ? String(p.due_date) : undefined,
        });
        return { ok: true, message: `Project "${created.title}" created.` };
      }
      case "create_invoice": {
        const items = Array.isArray(p.items) && p.items.length > 0
          ? p.items.map((it: any) => ({
              description: String(it.description || "Consulting Services"),
              quantity: Number(it.quantity) || 1,
              unit_price: Number(it.unit_price) || 0,
            }))
          : [{ description: "AI Consulting Services", quantity: 1, unit_price: 10000 }];

        const inv = await createInvoice({
          client_id: String(p.client_id),
          issue_date: String(p.issue_date || p.invoice_date || new Date().toISOString().slice(0, 10)),
          due_date: String(p.due_date || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)),
          currency: String(p.currency || "INR"),
          sac_code: p.sac_code ? String(p.sac_code) : undefined,
          notes: p.notes ? String(p.notes) : undefined,
          items,
        });
        return { ok: true, message: `Invoice ${inv.invoice_number} created (${inv.currency} ${inv.total}).` };
      }
      case "update_invoice_status": {
        const inv = await updateInvoiceStatus(
          String(p.id),
          String(p.status || "paid"),
          p.payment_method ? String(p.payment_method) : undefined
        );
        return { ok: true, message: `Invoice ${inv.invoice_number} updated to "${inv.status}".` };
      }
      case "create_journal_entry": {
        await createJournalEntry({
          entry_date: String(p.entry_date || new Date().toISOString().slice(0, 10)),
          debit_account: String(p.debit_account || "Cloud & AI API Compute"),
          credit_account: String(p.credit_account || "Bank & Cash Accounts"),
          amount: Number(p.amount) || 0,
          narration: String(p.narration || "AI Agent Voucher Posting"),
        });
        return { ok: true, message: `Double-entry voucher posted (${p.debit_account} Dr / ${p.credit_account} Cr).` };
      }
      default:
        return { ok: false, message: `Unsupported action type: ${action.type}` };
    }
  } catch (err: any) {
    return { ok: false, message: err?.message || "Action execution failed." };
  }
}
