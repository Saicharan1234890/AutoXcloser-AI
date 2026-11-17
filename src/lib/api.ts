/**
 * AutoXcloser — Tauri API Bridge & Hybrid Store
 * 
 * In Tauri desktop (.exe) mode: Invokes Rust commands directly to SQLite.
 * In Browser preview mode: Persists to localStorage with realistic seed data.
 * All data stays 100% offline and isolated on the user's local machine.
 */

import { invoke } from "@tauri-apps/api/core";

// ===== TYPE DEFINITIONS =====

export interface Client {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  gst_number: string | null;
  pan_number: string | null;
  client_type: "domestic" | "international";
  pipeline_stage: "lead" | "contacted" | "proposal_sent" | "negotiation" | "won" | "lost";
  source: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateClientRequest {
  name: string;
  email?: string;
  phone?: string;
  company?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  gst_number?: string;
  pan_number?: string;
  client_type?: string;
  pipeline_stage?: string;
  source?: string;
  notes?: string;
}

export interface Invoice {
  id: string;
  client_id: string;
  invoice_number: string;
  issue_date: string;
  due_date: string | null;
  subtotal: number;
  gst_rate: number;
  gst_amount: number;
  total: number;
  currency: string;
  status: "draft" | "sent" | "paid" | "overdue" | "cancelled";
  payment_method: string | null;
  lut_declaration: string;
  lut_text: string | null;
  sac_code: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface InvoiceItem {
  id: string;
  invoice_id: string;
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
  created_at: string;
}

export interface CreateInvoiceRequest {
  client_id: string;
  issue_date?: string;
  due_date?: string;
  items: { description: string; quantity: number; unit_price: number }[];
  currency?: string;
  notes?: string;
}

export interface Project {
  id: string;
  client_id: string;
  title: string;
  description: string | null;
  status: "planning" | "in_progress" | "review" | "completed" | "on_hold";
  budget: number;
  currency: string;
  start_date: string | null;
  deadline: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateProjectRequest {
  client_id: string;
  title: string;
  description?: string;
  status?: string;
  budget?: number;
  currency?: string;
  start_date?: string;
  deadline?: string;
}

export interface DashboardStats {
  total_clients: number;
  total_invoices: number;
  total_revenue: number;
  pending_amount: number;
  clients_by_stage: { stage: string; count: number }[];
}

// ===== LOCALSTORAGE SEED & HELPERS (Browser Preview Fallback) =====

const SEED_CLIENTS: Client[] = [
  {
    id: "c1",
    name: "Arjun Verma",
    company: "Verma Dynamics Tech",
    email: "arjun@vermadynamics.in",
    phone: "+91 98201 54321",
    address: "Bandra Kurla Complex",
    city: "Mumbai",
    state: "Maharashtra",
    country: "India",
    gst_number: "27AABCV1234F1Z9",
    pan_number: "AABCV1234F",
    client_type: "domestic",
    pipeline_stage: "negotiation",
    source: "LinkedIn Outreach",
    notes: "Requires custom AI lead generation system & CRM integration.",
    created_at: new Date(Date.now() - 14 * 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "c2",
    name: "Sarah Jenkins",
    company: "Apex Global Growth LLC",
    email: "s.jenkins@apexgl.com",
    phone: "+1 (415) 890-3412",
    address: "500 Howard Street",
    city: "San Francisco",
    state: "CA",
    country: "USA",
    gst_number: null,
    pan_number: null,
    client_type: "international",
    pipeline_stage: "won",
    source: "Referral",
    notes: "Export of services under LUT. 0% IGST applied. Monthly AI retainer.",
    created_at: new Date(Date.now() - 30 * 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "c3",
    name: "Pooja Hegde",
    company: "NexGen Media India",
    email: "pooja@nexgenmedia.in",
    phone: "+91 80 4123 9988",
    address: "Indiranagar 100ft Road",
    city: "Bengaluru",
    state: "Karnataka",
    country: "India",
    gst_number: "29AABCN5678G1Z3",
    pan_number: "AABCN5678G",
    client_type: "domestic",
    pipeline_stage: "proposal_sent",
    source: "Website Lead Form",
    notes: "Sent proposal for marketing automation agents and auto-closing workflows.",
    created_at: new Date(Date.now() - 5 * 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "c4",
    name: "David Chen",
    company: "Skyline Ventures SG",
    email: "david@skylineventures.sg",
    phone: "+65 6789 0123",
    address: "Marina Bay Financial Centre",
    city: "Singapore",
    state: "Singapore",
    country: "Singapore",
    gst_number: null,
    pan_number: null,
    client_type: "international",
    pipeline_stage: "contacted",
    source: "Twitter / X Inbound",
    notes: "Interested in automated SOW generation and contract DPA engine.",
    created_at: new Date(Date.now() - 2 * 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const SEED_PROJECTS: Project[] = [
  {
    id: "p1",
    client_id: "c2",
    title: "Apex Autonomous Lead Engine",
    description: "Multi-agent prospecting workflow with outbound scoring and qualification.",
    status: "in_progress",
    budget: 6500,
    currency: "USD",
    start_date: "2026-11-01",
    deadline: "2026-12-15",
    created_at: new Date(Date.now() - 20 * 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "p2",
    client_id: "c1",
    title: "Enterprise CRM & Tally Bridge",
    description: "Custom local double-entry accounting sync and automated GST invoice generator.",
    status: "planning",
    budget: 350000,
    currency: "INR",
    start_date: "2026-11-20",
    deadline: "2027-01-10",
    created_at: new Date(Date.now() - 7 * 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "p3",
    client_id: "c2",
    title: "Quarterly AI Workflow Optimization",
    description: "Review model accuracy, prompt engineering, and speed up closing latency.",
    status: "completed",
    budget: 2800,
    currency: "USD",
    start_date: "2026-10-01",
    deadline: "2026-10-31",
    created_at: new Date(Date.now() - 45 * 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const SEED_INVOICES: Invoice[] = [
  {
    id: "i1",
    client_id: "c2",
    invoice_number: "AXC-2026-0001",
    issue_date: "2026-11-01",
    due_date: "2026-11-15",
    subtotal: 3500,
    gst_rate: 0,
    gst_amount: 0,
    total: 3500,
    currency: "USD",
    status: "paid",
    payment_method: "PayPal",
    lut_declaration: "true",
    lut_text: "Supply Meant for Export Under LUT Without Payment of IGST",
    sac_code: "998314",
    notes: "Phase 1 milestone payment received via PayPal.",
    created_at: new Date(Date.now() - 15 * 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "i2",
    client_id: "c1",
    invoice_number: "AXC-2026-0002",
    issue_date: "2026-11-10",
    due_date: "2026-11-24",
    subtotal: 150000,
    gst_rate: 18,
    gst_amount: 27000,
    total: 177000,
    currency: "INR",
    status: "sent",
    payment_method: "Razorpay / Bank Transfer",
    lut_declaration: "false",
    lut_text: null,
    sac_code: "998314",
    notes: "Initial advance 50% for AI architecture build. 18% GST (SAC 998314).",
    created_at: new Date(Date.now() - 6 * 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  },
];

function isTauri(): boolean {
  return typeof window !== "undefined" && Boolean((window as any).__TAURI_INTERNALS__);
}

function getLocal<T>(key: string, seed: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      localStorage.setItem(key, JSON.stringify(seed));
      return seed;
    }
    return JSON.parse(raw);
  } catch {
    return seed;
  }
}

function setLocal<T>(key: string, val: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

// ===== API FUNCTIONS =====

// Client operations
export const createClient = async (request: CreateClientRequest): Promise<Client> => {
  if (isTauri()) {
    return invoke<Client>("create_client", { request });
  }
  const clients = getLocal<Client[]>("axc_clients", SEED_CLIENTS);
  const newClient: Client = {
    id: "c_" + Date.now(),
    name: request.name,
    email: request.email || null,
    phone: request.phone || null,
    company: request.company || null,
    address: request.address || null,
    city: request.city || null,
    state: request.state || null,
    country: request.country || "India",
    gst_number: request.gst_number || null,
    pan_number: request.pan_number || null,
    client_type: (request.client_type as any) || "domestic",
    pipeline_stage: (request.pipeline_stage as any) || "lead",
    source: request.source || null,
    notes: request.notes || null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  clients.unshift(newClient);
  setLocal("axc_clients", clients);
  return newClient;
};

export const getClient = async (id: string): Promise<Client> => {
  if (isTauri()) {
    return invoke<Client>("get_client", { id });
  }
  const clients = getLocal<Client[]>("axc_clients", SEED_CLIENTS);
  const client = clients.find((c) => c.id === id);
  if (!client) throw new Error("Client not found");
  return client;
};

export const listClients = async (): Promise<Client[]> => {
  if (isTauri()) {
    return invoke<Client[]>("list_clients");
  }
  return getLocal<Client[]>("axc_clients", SEED_CLIENTS);
};

export const updateClientStage = async (id: string, stage: string): Promise<Client> => {
  if (isTauri()) {
    return invoke<Client>("update_client_stage", { id, stage });
  }
  const clients = getLocal<Client[]>("axc_clients", SEED_CLIENTS);
  const client = clients.find((c) => c.id === id);
  if (!client) throw new Error("Client not found");
  client.pipeline_stage = stage as any;
  client.updated_at = new Date().toISOString();
  setLocal("axc_clients", clients);
  return client;
};

export const updateClient = async (id: string, request: CreateClientRequest): Promise<Client> => {
  if (isTauri()) {
    return invoke<Client>("update_client", { id, request });
  }
  const clients = getLocal<Client[]>("axc_clients", SEED_CLIENTS);
  const idx = clients.findIndex((c) => c.id === id);
  if (idx === -1) throw new Error("Client not found");
  clients[idx] = {
    ...clients[idx],
    ...request,
    country: request.country || clients[idx].country,
    client_type: (request.client_type as any) || clients[idx].client_type,
    pipeline_stage: (request.pipeline_stage as any) || clients[idx].pipeline_stage,
    updated_at: new Date().toISOString(),
  };
  setLocal("axc_clients", clients);
  return clients[idx];
};

export const searchClients = async (query: string): Promise<Client[]> => {
  if (isTauri()) {
    return invoke<Client[]>("search_clients", { query });
  }
  const clients = getLocal<Client[]>("axc_clients", SEED_CLIENTS);
  const q = query.toLowerCase();
  return clients.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      (c.company || "").toLowerCase().includes(q) ||
      (c.email || "").toLowerCase().includes(q)
  );
};

export const deleteClient = async (id: string): Promise<void> => {
  if (isTauri()) {
    return invoke<void>("delete_client", { id });
  }
  let clients = getLocal<Client[]>("axc_clients", SEED_CLIENTS);
  clients = clients.filter((c) => c.id !== id);
  setLocal("axc_clients", clients);
};

// Invoice operations
export const createInvoice = async (request: CreateInvoiceRequest): Promise<Invoice> => {
  if (isTauri()) {
    return invoke<Invoice>("create_invoice", { request });
  }
  const invoices = getLocal<Invoice[]>("axc_invoices", SEED_INVOICES);
  const clients = getLocal<Client[]>("axc_clients", SEED_CLIENTS);
  const client = clients.find((c) => c.id === request.client_id);
  const isIntl = client?.client_type === "international";
  const gst_rate = isIntl ? 0 : 18;
  const subtotal = request.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  const gst_amount = subtotal * (gst_rate / 100);
  const total = subtotal + gst_amount;
  const num = `AXC-2026-${String(invoices.length + 1).padStart(4, "0")}`;

  const newInvoice: Invoice = {
    id: "inv_" + Date.now(),
    client_id: request.client_id,
    invoice_number: num,
    issue_date: request.issue_date || new Date().toISOString().slice(0, 10),
    due_date: request.due_date || null,
    subtotal,
    gst_rate,
    gst_amount,
    total,
    currency: request.currency || (isIntl ? "USD" : "INR"),
    status: "draft",
    payment_method: null,
    lut_declaration: isIntl ? "true" : "false",
    lut_text: isIntl ? "Supply Meant for Export Under LUT Without Payment of IGST" : null,
    sac_code: "998314",
    notes: request.notes || null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  invoices.unshift(newInvoice);
  setLocal("axc_invoices", invoices);
  return newInvoice;
};

export const getInvoice = async (id: string): Promise<Invoice> => {
  if (isTauri()) {
    return invoke<Invoice>("get_invoice", { id });
  }
  const invoices = getLocal<Invoice[]>("axc_invoices", SEED_INVOICES);
  const invoice = invoices.find((i) => i.id === id);
  if (!invoice) throw new Error("Invoice not found");
  return invoice;
};

export const listInvoices = async (): Promise<Invoice[]> => {
  if (isTauri()) {
    return invoke<Invoice[]>("list_invoices");
  }
  return getLocal<Invoice[]>("axc_invoices", SEED_INVOICES);
};

export const getInvoiceItems = async (invoiceId: string): Promise<InvoiceItem[]> => {
  if (isTauri()) {
    return invoke<InvoiceItem[]>("get_invoice_items", { invoiceId });
  }
  return [];
};

// Project operations
export const createProject = async (request: CreateProjectRequest): Promise<Project> => {
  if (isTauri()) {
    return invoke<Project>("create_project", { request });
  }
  const projects = getLocal<Project[]>("axc_projects", SEED_PROJECTS);
  const newProj: Project = {
    id: "p_" + Date.now(),
    client_id: request.client_id,
    title: request.title,
    description: request.description || null,
    status: (request.status as any) || "planning",
    budget: request.budget || 0,
    currency: request.currency || "INR",
    start_date: request.start_date || null,
    deadline: request.deadline || null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  projects.unshift(newProj);
  setLocal("axc_projects", projects);
  return newProj;
};

export const getProject = async (id: string): Promise<Project> => {
  if (isTauri()) {
    return invoke<Project>("get_project", { id });
  }
  const projects = getLocal<Project[]>("axc_projects", SEED_PROJECTS);
  const project = projects.find((p) => p.id === id);
  if (!project) throw new Error("Project not found");
  return project;
};

export const listProjects = async (): Promise<Project[]> => {
  if (isTauri()) {
    return invoke<Project[]>("list_projects");
  }
  return getLocal<Project[]>("axc_projects", SEED_PROJECTS);
};

export const updateProjectStatus = async (id: string, status: string): Promise<Project> => {
  if (isTauri()) {
    return invoke<Project>("update_project_status", { id, status });
  }
  const projects = getLocal<Project[]>("axc_projects", SEED_PROJECTS);
  const project = projects.find((p) => p.id === id);
  if (!project) throw new Error("Project not found");
  project.status = status as any;
  project.updated_at = new Date().toISOString();
  setLocal("axc_projects", projects);
  return project;
};

export const deleteProject = async (id: string): Promise<void> => {
  if (isTauri()) {
    return invoke<void>("delete_project", { id });
  }
  let projects = getLocal<Project[]>("axc_projects", SEED_PROJECTS);
  projects = projects.filter((p) => p.id !== id);
  setLocal("axc_projects", projects);
};

// Dashboard
export const getDashboardStats = async (): Promise<DashboardStats> => {
  if (isTauri()) {
    return invoke<DashboardStats>("get_dashboard_stats");
  }
  const clients = getLocal<Client[]>("axc_clients", SEED_CLIENTS);
  const invoices = getLocal<Invoice[]>("axc_invoices", SEED_INVOICES);

  const total_clients = clients.length;
  const total_invoices = invoices.length;
  const total_revenue = invoices.filter((i) => i.status === "paid").reduce((sum, i) => sum + i.total, 0);
  const pending_amount = invoices.filter((i) => i.status === "sent" || i.status === "overdue").reduce((sum, i) => sum + i.total, 0);

  const stageMap: Record<string, number> = {};
  for (const c of clients) {
    stageMap[c.pipeline_stage] = (stageMap[c.pipeline_stage] || 0) + 1;
  }
  const clients_by_stage = Object.entries(stageMap).map(([stage, count]) => ({ stage, count }));

  return {
    total_clients,
    total_invoices,
    total_revenue,
    pending_amount,
    clients_by_stage,
  };
};
