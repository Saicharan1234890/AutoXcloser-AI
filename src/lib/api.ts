/**
 * AutoXcloser — Tauri API Bridge
 * 
 * This file wraps all Tauri IPC commands so the React frontend
 * can talk to the Rust backend. All data stays local on your machine.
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

// ===== API FUNCTIONS =====

// Client operations
export const createClient = (request: CreateClientRequest) =>
  invoke<Client>("create_client", { request });

export const getClient = (id: string) =>
  invoke<Client>("get_client", { id });

export const listClients = () =>
  invoke<Client[]>("list_clients");

export const updateClientStage = (id: string, stage: string) =>
  invoke<Client>("update_client_stage", { id, stage });

export const deleteClient = (id: string) =>
  invoke<void>("delete_client", { id });

// Invoice operations
export const createInvoice = (request: CreateInvoiceRequest) =>
  invoke<Invoice>("create_invoice", { request });

export const getInvoice = (id: string) =>
  invoke<Invoice>("get_invoice", { id });

export const listInvoices = () =>
  invoke<Invoice[]>("list_invoices");

export const getInvoiceItems = (invoiceId: string) =>
  invoke<InvoiceItem[]>("get_invoice_items", { invoiceId });

// Project operations
export const createProject = (request: CreateProjectRequest) =>
  invoke<Project>("create_project", { request });

export const getProject = (id: string) =>
  invoke<Project>("get_project", { id });

export const listProjects = () =>
  invoke<Project[]>("list_projects");

export const updateProjectStatus = (id: string, status: string) =>
  invoke<Project>("update_project_status", { id, status });

export const deleteProject = (id: string) =>
  invoke<void>("delete_project", { id });

// Dashboard
export const getDashboardStats = () =>
  invoke<DashboardStats>("get_dashboard_stats");
