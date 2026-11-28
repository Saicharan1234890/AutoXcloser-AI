/**
 * AutoXcloser — Main Application Root Shell
 *
 * Includes:
 * - Theme watcher (Light, Dark, System Default)
 * - Full-Screen Launch Intro Video (launch-intro.mp4) with auto-advance
 * - Clean separation of Company Details, Accounting Prime,
 *   Autonomous AI Agents, Model Providers, MCP External Bots, Payments, and Drive Sync
 */

import { useEffect, useRef, useState } from "react";
import Sidebar from "./components/Sidebar";
import Dashboard from "./pages/Dashboard";
import CompanyPage from "./pages/CompanyPage";
import ClientsPage from "./pages/ClientsPage";
import PipelinePage from "./pages/PipelinePage";
import ProjectsPage from "./pages/ProjectsPage";
import InvoicesPage from "./pages/InvoicesPage";
import AccountingPage from "./pages/AccountingPage";
import AIAgentsPage from "./pages/AIAgentsPage";
import ModelProvidersPage from "./pages/ModelProvidersPage";
import MCPBotsPage from "./pages/MCPBotsPage";
import PaymentsPage from "./pages/PaymentsPage";
import GoogleDriveSyncPage from "./pages/GoogleDriveSyncPage";
import { hydrateAISecrets } from "./lib/ai/aiStore";
import { initThemeWatcher } from "./lib/themeStore";

declare global {
  interface Window {
    __TAURI_INTERNALS__?: Record<string, unknown>;
  }
}

export default function App() {
  const [activePage, setActivePage] = useState("dashboard");
  const [showIntro, setShowIntro] = useState(true);
  const [introFading, setIntroFading] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const cleanupTheme = initThemeWatcher();
    void hydrateAISecrets();

    // Safety fallback timer in case video codec doesn't autoplay
    const fallbackTimer = setTimeout(() => {
      dismissIntro();
    }, 9500);

    return () => {
      cleanupTheme();
      clearTimeout(fallbackTimer);
    };
  }, []);

  const dismissIntro = () => {
    setIntroFading(true);
    setTimeout(() => {
      setShowIntro(false);
    }, 380);
  };

  const renderPage = () => {
    switch (activePage) {
      case "dashboard":
        return <Dashboard onNavigate={setActivePage} />;
      case "company":
        return <CompanyPage />;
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
      case "ai-agents":
        return <AIAgentsPage onOpenProviders={() => setActivePage("ai-providers")} />;
      case "ai-providers":
        return <ModelProvidersPage />;
      case "mcp-bots":
        return <MCPBotsPage />;
      case "payments":
        return <PaymentsPage />;
      case "gdrive-sync":
        return <GoogleDriveSyncPage />;
      default:
        return <Dashboard onNavigate={setActivePage} />;
    }
  };

  return (
    <>
      {showIntro && (
        <div
          className="axc-video-intro"
          style={{
            opacity: introFading ? 0 : 1,
            pointerEvents: introFading ? "none" : "auto",
          }}
        >
          <video
            ref={videoRef}
            className="axc-video-intro-video"
            src="/launch-intro.mp4"
            autoPlay
            muted
            playsInline
            onEnded={dismissIntro}
            onError={dismissIntro}
          />
        </div>
      )}

      <div className="app-layout">
        <Sidebar activePage={activePage} onNavigate={setActivePage} />
        <main className="main-content">{renderPage()}</main>
      </div>
    </>
  );
}
