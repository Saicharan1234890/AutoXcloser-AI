<div align="center">

<img src="public/logo.png" alt="AutoXcloser AI Logo" width="120" />

# AutoXcloser AI

**Agentic AI CRM + Accounting Prime Double-Entry Desktop Software**

*Offline-First • Zero-Trust Encrypted Vault • Multi-Company GST & Export Billing • Live SQLite + HTTP/SSE MCP Bridge*

[![Latest Release](https://img.shields.io/github/v/release/Saicharan1234890/AutoXcloser-AI?style=for-the-badge&color=762BFF)](https://github.com/Saicharan1234890/AutoXcloser-AI/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-39D9FF.svg?style=for-the-badge)](./LICENSE)
[![Built with Tauri v2](https://img.shields.io/badge/Tauri-v2-246BFF?style=for-the-badge)](https://v2.tauri.app)
[![DPDP 2023 Compliant](https://img.shields.io/badge/Privacy-Local_SQLite_%2B_AES--256--GCM-22C55E?style=for-the-badge)](#-zero-trust-security-architecture)

[**Download Windows Installer (`AutoXClose.AI.exe`)**](https://github.com/Saicharan1234890/AutoXcloser-AI/releases) · [**View Complete Changelog**](./CHANGELOG.md)

</div>

---

## Overview

**AutoXcloser AI** is a privacy-first desktop CRM, invoicing, payment automation, and double-entry accounting workspace built with **Tauri v2 (Rust)**, **SQLite**, and **React / TypeScript**.

Every client record, pipeline deal, project milestone, GST/Export invoice, and general ledger posting stays **100% locally on your computer**—while autonomous AI agents (powered by your own local LLMs or cloud API keys) and external MCP clients can inspect live books and execute real workspace actions after your explicit confirmation.

---

## Key Capabilities

| Module | What It Delivers |
|---|---|
| **Multi-Company Management** | Create, switch, & alter multiple companies with full statutory details (Mailing Name, Address, Financial Year, Base Currency, GSTIN/PAN/LUT, Banking/UPI, & Custom Logo synced everywhere). |
| **CRM & Sales Pipeline** | Client directory with Edit & Cascade Delete (automatically cleans up Pipeline cards, Projects, & Invoices), interactive 6-stage Kanban Drag-and-Drop + stage selector. |
| **Projects Kanban Board** | Project tracking by status (`Planning`, `In Progress`, `Review`, `Completed`, `On Hold`), budget, client linkage, and drag-and-drop transitions. |
| **Invoices & Tax Billing** | 18% Domestic GST & 0% International Export under LUT (Rule 46) invoices, editable custom SAC codes, separated Deliverables table & bottom Description of Services, Edit/Delete CRUD, and clean Invoice-only PDF printing. |
| **Accounting Prime** | Full double-entry accounting Gateway: Masters (Create/Alter Ledgers & Chart of Accounts), Multi-Type Vouchers (`F4–F9` Payment, Receipt, Contra, Sales, Purchase, Journal + Day Book), Banking Reconciliation, Balance Sheet, P&L A/c, Trial Balance, Ratio Analysis, Service Summary, & GSTR-1. |
| **Autonomous AI Agents** | Chat workspace with saved per-agent conversations (**Accounting Prime Agent**, **Invoice Generation**, **Report Analyst**, **Proposal & Sales**, **Contract Audit**), inline Markdown tables, & **Confirm & Execute** live SQLite action cards. |
| **Local & Cloud Model Hub** | Auto-scans **LM Studio (Bionic)** & **Ollama Local** (port `11434`), supports **Ollama Cloud API** (`ollama.com/api`), latest **Google Gemini 4 & 3**, **OpenRouter.ai** catalog fetch, **OpenAI**, **Anthropic Claude**, & any Custom OpenAI endpoint. |
| **MCP External Bots Bridge** | Bundled `node:sqlite` MCP Server supporting **Stdio JSON-RPC** (Claude Desktop/Code, Cursor, Codex CLI, Gemini CLI, Google Antigravity) & **`--http` Streamable HTTP/SSE** (ChatGPT Cloud Connectors). |
| **Payment Gateways** | Encrypted **Razorpay**, **PayPal**, **Cashfree**, and **YouPI-PG** integrations for generating invoice payment links + built-in Production Setup Guides. |
| **Google Drive Encrypted Vault Sync** | Client-side AES-256-GCM (PBKDF2 250k iterations) `.axcbackup` sync to your own Google Drive via Direct Browser Sign-In Token (no Google Cloud Console required) or optional PKCE OAuth. |
| **3-Mode Theme UI** | Instant switching between **Light Mode**, **Dark Mode**, and **System Default**. |

---

## Zero-Trust Security Architecture

AutoXcloser AI is hardened against client-side secret leakage, SSRF, and injection vulnerabilities:

1. **OS-CSPRNG AES-256-GCM Vault (`src-tauri/src/vault.rs`):** Cloud AI keys, Payment Gateway secrets, and Google OAuth tokens are encrypted outside WebView `localStorage` on Desktop.
2. **SSRF-Safe Rust HTTP Proxy (`secure_http_request`):** All external provider calls resolve DNS & validate socket IP ranges against private/metadata networks (allowing loopback `http://localhost` / `127.0.0.1` strictly when opted in for LM Studio/Ollama).
3. **Header-Only API Auth & Strict CSP:** Gemini keys use `x-goog-api-key` headers rather than URL parameters; CSP restricts origins, scripts, and media sources strictly.
4. **Atomic SQLite Transactions:** Client cascade deletions, invoice edits/deletions, payment settlements, and backup restores execute inside ACID SQLite transactions.
5. **Zero Hardcoded User Credentials:** Zero bundled API keys or developer paths—every user connects their own local/cloud AI, payment rails, and Google Drive.

---

## External MCP Server (Live Data Bridge)

The desktop installer bundles `mcp-server/index.js`, powered by Node's built-in `node:sqlite` (`Node >= 22.5`), reading/writing `%LOCALAPPDATA%\AutoXcloser\autoxcloser.db` on Windows.

> **Privacy Note:** When an external MCP client (Claude, ChatGPT, Codex, Cursor, Gemini CLI, Google Antigravity, GrokBot) connects, your live CRM Clients, Sales Pipeline, Projects, Invoices, and Accounting Prime Ledger are exposed to that connected client. Encrypted API keys remain isolated inside the Rust Vault.

- **Local Stdio Clients (Claude Desktop, Cursor, Claude Code, Codex CLI, Gemini CLI):**
  Use the auto-detected `script_path` shown in the app under **MCP External Bots**.
- **Cloud MCP Clients (ChatGPT Connectors):**
  ```bash
  # Terminal 1: Start AutoXcloser MCP in Streamable HTTP / SSE mode
  node "<installed_path>/mcp-server/index.js" --http --port 8765

  # Terminal 2: Expose securely over HTTPS for ChatGPT
  cloudflared tunnel --url http://127.0.0.1:8765
  ```
  Connect the resulting `https://...trycloudflare.com/mcp` URL in your ChatGPT connector settings.

---

## Development & Build

### Prerequisites
- **Rust** stable toolchain (`rustup`)
- **Node.js** 22.5+ (for Vite frontend & `node:sqlite` MCP server)

```bash
# 1. Install dependencies
npm install

# 2. Build frontend type-check & bundle
npm run build

# 3. Run full desktop app in dev mode
npm run tauri dev

# 4. Build native Windows NSIS Installer (.exe)
npm run tauri build
```

---

## Repository Structure

```
AutoXcloser AI/
├── src/                        # React 18 + TypeScript Frontend
│   ├── assets/gateways/        # Razorpay, PayPal, Cashfree, & YouPI-PG provider logos
│   ├── components/             # Sidebar (3-mode theme + synced company), ClientDetail drawer
│   ├── lib/
│   │   ├── ai/                 # AI Provider vault, Gemini 4/3, Ollama Cloud/Local, Agent Action Engine
│   │   ├── mcp/                # MCP client template generators (Stdio & Remote HTTP)
│   │   ├── payments/           # Encrypted gateway vault & link generators
│   │   └── sync/               # Zero-knowledge AES-256-GCM backup & Google Drive sync
│   ├── pages/                  # Company, Clients, Pipeline, Projects, Invoices, Accounting Prime, AI & MCP
│   └── styles/globals.css      # Dark, Light, Print & Chat workspace CSS
├── src-tauri/                  # Rust Tauri v2 Backend
│   ├── src/database.rs         # SQLite ACID schema, cascade delete, invoice CRUD & reports
│   ├── src/vault.rs            # AES-256-GCM Vault & DNS-checked SSRF HTTP proxy
│   └── src/main.rs             # IPC commands, OAuth PKCE loopback, & MCP runtime info
├── mcp-server/index.js         # Live SQLite MCP Server (Stdio + Streamable HTTP/SSE)
├── scripts/sign-windows.mjs    # Windows Authenticode signing hook (Azure / PFX / Store)
├── .github/workflows/          # Windows NSIS EXE build, SignPath OSS signing & SLSA provenance
├── SECURITY.md                 # Security guarantees & vulnerability disclosure policy
├── SIGNING_SETUP.md            # SignPath Foundation / Azure Trusted Signing setup guide
├── CHANGELOG.md                # Version history & bug-fix logs (v0.1.0 → v0.6.3)
└── LICENSE                     # MIT License
```

---

## Code Signing & Privacy Policy

- **Code Signing Policy:** Free code signing provided by [SignPath.io](https://about.signpath.io/), using a certificate by the [SignPath Foundation](https://signpath.org/). Release binaries are built cleanly via GitHub Actions with public SLSA Build Provenance Attestations and verifiable `SHA256SUMS.txt` checksums.
- **Privacy Policy:** AutoXcloser AI runs 100% locally on your device with zero developer telemetry or cloud data collection. See [PRIVACY.md](./PRIVACY.md) and [SECURITY.md](./SECURITY.md) for full details.

---

## License

Licensed under the [MIT License](./LICENSE).
