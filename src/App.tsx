/**
 * AutoXcloser — Main App Component (Phase 2)
 * Routes between Dashboard, Clients, Pipeline, Projects, and Invoices
 */

import React, { useState } from "react";
import Sidebar from "./components/Sidebar";
import Dashboard from "./pages/Dashboard";
import ClientsPage from "./pages/ClientsPage";
import PipelinePage from "./pages/PipelinePage";
import ProjectsPage from "./pages/ProjectsPage";
import InvoicesPage from "./pages/InvoicesPage";
import DocumentsPage from "./pages/DocumentsPage";
import AccountingPage from "./pages/AccountingPage";
import AIAgentsPage from "./pages/AIAgentsPage";
import PaymentsPage from "./pages/PaymentsPage";

declare global {
  interface Window {
    __TAURI_INTERNALS__?: any;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState("dashboard");

  const renderPage = () => {
    switch (activeView) {
      case "dashboard":
        return <Dashboard onNavigate={setActiveView} />;
      case "clients":
        return <ClientsPage />;
      case "pipeline":
        return <PipelinePage />;
      case "projects":
        return <ProjectsPage />;
      case "invoices":
        return <InvoicesPage />;
      case "accounting":
        return <AccountingPage />;
      case "documents":
        return <DocumentsPage />;
      case "ai-agents":
        return <AIAgentsPage onNavigate={setActiveView} />;
      case "payments":
        return <PaymentsPage />;
      default:
        return <Dashboard onNavigate={setActiveView} />;
    }
  };

  return (
    <div className="app-layout">
      <Sidebar activeView={activeView} onNavigate={setActiveView} />
      <main className="main-content">{renderPage()}</main>
    </div>
  );
}
