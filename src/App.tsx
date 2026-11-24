/**
 * AutoXcloser — Main App Component (Phase 2)
 * Routes between Dashboard, Clients, Pipeline, Projects, and Invoices
 */

import React, { useEffect, useState } from "react";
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
import GoogleDriveSyncPage from "./pages/GoogleDriveSyncPage";

declare global {
  interface Window {
    __TAURI_INTERNALS__?: any;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState("dashboard");
  const [bootStage, setBootStage] = useState<number>(0);
  const [bootDone, setBootDone] = useState<boolean>(false);

  useEffect(() => {
    const t1 = setTimeout(() => setBootStage(1), 220);
    const t2 = setTimeout(() => setBootStage(2), 480);
    const t3 = setTimeout(() => setBootStage(3), 760);
    const t4 = setTimeout(() => setBootDone(true), 1050);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, []);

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
      case "gdrive-sync":
        return <GoogleDriveSyncPage />;
      default:
        return <Dashboard onNavigate={setActiveView} />;
    }
  };

  if (!bootDone) {
    const steps = [
      "Initializing Local SQLite & Tally Ledger...",
      "Unlocking AES-256-GCM Credential Vault...",
      "Linking Agentic AI & MCP Runtime...",
      "Workspace Ready — Smart AI. Bigger Closers.",
    ];
    return (
      <div className="axc-splash-screen">
        <div className="axc-splash-card">
          <div className="axc-splash-orbit">
            <img src="/logo.png" alt="AutoXcloser" className="axc-splash-logo" />
          </div>
          <h1 className="axc-splash-title">AutoXcloser</h1>
          <p className="axc-splash-tagline">Smart AI. Bigger Closers.</p>
          <div className="axc-splash-progress-track">
            <div
              className="axc-splash-progress-fill"
              style={{ width: `${Math.min(100, (bootStage + 1) * 25)}%` }}
            />
          </div>
          <div className="axc-splash-status">{steps[bootStage]}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-layout animate-fade-in">
      <Sidebar activeView={activeView} onNavigate={setActiveView} />
      <main className="main-content" key={activeView}>
        {renderPage()}
      </main>
    </div>
  );
}
