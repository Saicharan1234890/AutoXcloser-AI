# Changelog — AutoXcloser AI

All notable features, security hardenings, and bug fixes across every release of **AutoXcloser AI** are documented in this file.

---

## [v0.6.3] — Payment Gateway Logos, Public Open-Source Release & SignPath Foundation Support

### Added
- **Payment Gateway Brand Logos (`src/pages/PaymentsPage.tsx`):** Added rounded high-contrast logos for **Razorpay**, **PayPal**, **Cashfree**, and **YouPI-PG** across Gateway Setup cards, active header, Payment Links, Payment History, Security Audit logs, and Production Setup Guides.
- **SignPath Foundation CI Integration (`.github/workflows/release-exe.yml` & `SIGNING_SETUP.md`):** Added `signpath/github-action-submit-signing-request@v3` support triggered cleanly whenever `SIGNPATH_API_TOKEN` & `SIGNPATH_ORG_ID` secrets are configured, with post-signing `Get-AuthenticodeSignature` + `SHA256SUMS.txt` verification.
- **Public Open-Source Repository + SLSA Provenance:** Switched repository visibility to public (MIT License), enabling automatic GitHub **SLSA Build Provenance Attestations** on release binaries.

---

## [v0.6.2] — Windows Trust, Code Signing & Security Hardening

### Added
- **Windows PE Publisher & Metadata Embedding (`src-tauri/tauri.conf.json`):** Added formal `publisher` (`AutoXcloser AI`), `copyright`, `license` (`MIT`), `licenseFile`, `category` (`Business`), and product descriptions, plus SHA-256 timestamping (`timestamp.digicert.com`) and WebView2 silent bootstrapper configuration.
- **Automated Windows Authenticode Signing Hook (`scripts/sign-windows.mjs`):** Configured Tauri `signCommand` supporting **Microsoft Azure Trusted Signing**, **OV/EV `.pfx`**, or **Certificate Store Thumbprint**, gracefully skipping when CI secrets are not yet configured.
- **SLSA Build Provenance Attestation:** Updated `.github/workflows/release-exe.yml` with `actions/attest-build-provenance@v2` and Authenticode signature inspection output in `SHA256SUMS.txt`.
- **Security Policy & Signing Guide:** Added `SECURITY.md` and `SIGNING_SETUP.md` documenting how to activate Microsoft Azure Trusted Signing / SignPath OSS or submit builds to Microsoft Security Intelligence to clear Windows 11 Smart App Control blocks.

### Security
- **MCP `--http` Mode Hardening (`mcp-server/index.js`):** Restricted CORS origins to localhost loopback and trusted ChatGPT/Claude origins, added optional timing-safe `AUTOXCLOSER_MCP_TOKEN` Bearer token verification, and omitted local filesystem `dbPath` from `/health`.

---

## [v0.6.1] — Production Release

### Fixed Bugs & Errors
- **Invoice Printing Screenshot Bug:** Fixed `@media print` CSS hiding `.modal-overlay`, which previously printed the background Invoices list instead of the invoice document. Added `.print-modal-root` isolation so only `#printable-invoice` renders to Print / Save as PDF.
- **Invoice Deliverables vs Description Separation:** Separated line-item Deliverables into the structured invoice table (`getInvoiceItems`) and moved **Description of Services & Payment Terms** to a clean dedicated block below the totals.
- **Custom Editable SAC Code:** Stopped locking invoices to a fixed SAC code; added an editable SAC Code field in Create/Edit Invoice modals and ensured AI agents place detected SAC codes strictly in `sac_code` rather than mixing them into item descriptions or notes.
- **Missing Edit & Delete Invoice Actions:** Added persistent **Edit** and **Delete** controls on every invoice row backed by transactional Rust `update_invoice` & `delete_invoice` commands that keep double-entry ledger postings reconciled.
- **Client Edit / Delete & Foreign-Key Cascade Bug:** Replaced blocking `ON DELETE RESTRICT` client deletion behavior with an atomic SQLite cascade transaction (`ledger_entries` → `invoice_items` → `invoices` → `projects` → `clients`) and added explicit **Edit** and **Delete** actions directly on Client table and grid cards.
- **Sales Pipeline Column & Drag-and-Drop Mismatch:** Fixed 6-column board spacing so stage counts and final columns never clip, stabilized `onDragLeave` / `onDrop` state using refs, prevented accidental drawer openings right after drop, and added a direct stage selector dropdown on every card.
- **External MCP Clients Not Receiving Data:**
  - Bundled `mcp-server/index.js` directly into the Windows installer via Tauri `bundle.resources` and exposed dynamic runtime paths (`get_mcp_runtime_info`).
  - Added `--http` **Streamable HTTP / SSE MCP mode** (`POST /mcp`, `GET /sse`, `GET /health`) alongside standard **Stdio JSON-RPC**, allowing cloud clients like ChatGPT Connectors (via HTTPS tunnel) as well as Claude Desktop, Claude Code CLI, Codex, Cursor, Gemini CLI, and Google Antigravity to fetch live SQLite data.
  - Added prominent **Live Data Exposure Notice** and exact exposed-data breakdown on the MCP Connector screen.
- **Launch Intro Video Sizing:** Upgraded the welcome intro (`launch-intro.mp4`) to full-screen edge-to-edge playback and removed the Skip button.
- **Google Drive Sync Friction:** Simplified Google Drive connection with direct browser authorization without requiring users to set up a Google Cloud Console project (while keeping optional PKCE Client ID auto-refresh in an expandable advanced section).

### Added & Changed
- **Ollama Local Auto-Detection + Ollama Cloud API:** Added `autoDetectOllamaLocal()` (port `11434`) to discover downloaded local Ollama models automatically inside Autonomous AI Agents & Model Providers, plus **Ollama Cloud API** (`https://ollama.com/api/chat`) with encrypted API key storage.
- **Accounting Prime Branding:** Renamed the double-entry module and all gateway views/labels across UI, Rust backend, and MCP tools cleanly to **Accounting Prime**.

---

## [v0.6.0]

### Fixed Bugs & Errors
- **Desktop & Taskbar Icon Clarity:** Tightly cropped the uploaded AX robot emblem onto a high-contrast rounded squircle with a valid 7-layer Windows `icon.ico` (16px–256px).
- **WebView2 Drag-and-Drop Hijack:** Disabled Tauri's native window file-drop interception (`"dragDropEnabled": false`) and removed blocking `window.__TAURI_INTERNALS__` guards in `ProjectsPage`, `ClientsPage`, and `ClientDetail`.
- **Legacy AI Chat Not Taking Actions:** Replaced static single-turn prompts with a live SQLite context-aware action engine (`<axc_action>` confirm/execute cards) so both local and cloud models can create clients, move pipeline deals, create projects, draft invoices, and post ledger vouchers.
- **Deprecated Gemini Model Errors:** Replaced retired/preview Gemini IDs with the latest **Gemini 4 & 3** lineup (`gemini-4-carbon`, `gemini-4-neon`, `gemini-4-hydrogen`, `gemini-4-argon`, `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3.1-pro-preview`, `gemini-3-flash-preview`, `gemini-2.5-flash-lite`) with automatic migration.
- **Disconnected MCP Storage:** Migrated `mcp-server/index.js` from static JSON files to Node's built-in `node:sqlite` (`DatabaseSync`) connected directly to the live desktop `autoxcloser.db`.

### Added
- **Multi-Company Creation & Sync:** Create, switch, and edit multiple companies (Identity, Financial Year dates, Base Currency, GSTIN/PAN/LUT, Banking/UPI, Custom Logo) synced live across the entire workspace.
- **Expanded Gateway of Accounting:** Added Masters (Create/Alter Ledger, Chart of Accounts), Multi-Type Vouchers (`F4–F9` + Day Book), Banking Reconciliation, Balance Sheet, Ratio Analysis, Stock/Service Summary, Profit & Loss A/c, Trial Balance, and GSTR-1 / Table 6A.
- **Dedicated AI Sidebar Split:** Separated **Autonomous AI Agents** (ChatGPT-style saved threads & inline data tables), **Model Providers**, and **MCP External Bots**.
- **3-Mode Appearance System:** Light Mode, Dark Mode (Midnight Cosmos), and System Default.
- **Payment Gateway Production Guides:** Added step-by-step live KYC/API setup checklists for Razorpay, PayPal, Cashfree, and YouPI-PG.
- **Removed Smart Document Templates:** Deprecated and removed the separate Smart Documents template library to streamline billing & agent workflows.

---

## [v0.5.0]

### Security Hardening & Bug Fixes
- **Cloudflare Security Audit Hardening:**
  - Built OS-CSPRNG **AES-256-GCM Secret Vault** (`src-tauri/src/vault.rs`) keeping AI, Payment Gateway, and Google OAuth credentials encrypted outside WebView `localStorage`.
  - Added DNS-validated **SSRF-Safe Rust HTTP Proxy** (`secure_http_request`) blocking private/metadata IPs while routing local AI calls safely.
  - Switched Google Gemini API authentication from URL query strings to `x-goog-api-key` headers.
  - Wrapped atomic multi-step SQLite operations (`restore_full_backup`, invoice + double-entry postings) in database transactions.
  - Fixed Rust borrow-lifetime compilation error in `list_ledger_entries` (`677aa93`) and Tauri v2 schema config (`64d1d6c`).
- **Google Drive Encrypted Sync & NSIS Installer:** Added client-side AES-256-GCM (PBKDF2 250,000 iterations) backups to Google Drive plus branded current-user NSIS Windows setup wizard and automated GitHub Actions `.exe` release pipeline.

---

## [v0.1.0 – v0.4.0] — Foundation Phases
- **Phase 1–2 (`a94e058`, `2536896`):** Tauri v2 + Rust + SQLite schema (`clients`, `projects`, `invoices`, `invoice_items`, `ledger_entries`), interactive Dashboard, Client directory drawer, Kanban Sales Pipeline, and Projects board.
- **Phase 3 (`9a407ae`):** Double-entry General Ledger, Trial Balance, Profit & Loss, 18% Domestic GST & 0% Export LUT Rule 46 PDF invoicing.
- **Phase 4 (`d400edf`, `e9d9388`):** LM Studio (Bionic) local port scanner, Ollama, Gemini, OpenRouter, OpenAI, Claude, Custom OpenAI adapters, and initial stdio MCP server.
- **Phase 5 (`7a54f6a`):** Razorpay, PayPal, Cashfree, and experimental YouPI-PG (0% fee UPI) payment link integration with audit trails.
