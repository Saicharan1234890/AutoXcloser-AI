/**
 * AutoXcloser — Main App Component
 * Routes between Dashboard, Clients, Pipeline, and Invoices
 */

import React, { useState } from "react";
import Sidebar from "./components/Sidebar";
import Dashboard from "./pages/Dashboard";
import ClientsPage from "./pages/ClientsPage";
import PipelinePage from "./pages/PipelinePage";
import InvoicesPage from "./pages/InvoicesPage";

// Extend Window interface for Tauri detection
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
        return <Dashboard />;
      case "clients":
        return <ClientsPage />;
      case "pipeline":
        return <PipelinePage />;
      case "invoices":
        return <InvoicesPage />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <div className="app-layout">
      <Sidebar activeView={activeView} onNavigate={setActiveView} />
      <main className="main-content">{renderPage()}</main>
    </div>
  );
}
