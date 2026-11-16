# AutoXcloser 🚀

> **Smart AI. Bigger Closers.**

An Agentic AI CRM + Tally-Style Accounting desktop application built with Tauri (Rust + React/TypeScript).

## Tech Stack

- **Desktop Framework:** Tauri v2 (Rust backend, React frontend)
- **Database:** SQLite (local, encrypted, DPDP Act 2023 compliant)
- **Frontend:** React 18 + TypeScript + Vite
- **AI:** Gemini API + OpenRouter + Embedded MCP Server (coming in Phase 4)

## Quick Start

### Prerequisites

1. **Rust** — [Install rustup](https://rustup.rs)
2. **Node.js** 18+ — [Install Node.js](https://nodejs.org)

### Development

```bash
# Install dependencies
npm install

# Run frontend only (browser mode)
npm run dev

# Run full Tauri app (requires Rust)
npm run tauri dev
```

### Build

```bash
npm run tauri build
```

## Project Structure

```
AutoXcloser AI/
├── src/                    # React frontend
│   ├── components/         # Reusable UI components
│   ├── pages/              # Page views (Dashboard, Clients, etc.)
│   ├── lib/                # API bridge & utilities
│   └── styles/             # CSS theme & globals
├── src-tauri/              # Rust backend
│   └── src/
│       ├── main.rs         # Tauri entry + IPC commands
│       └── database.rs     # SQLite schema + CRUD operations
├── package.json
└── index.html
```

## Data Privacy

- All data stored locally in SQLite database
- No cloud sync — fully offline-first
- DPDP Act 2023 and RBI data localization compliant
- No credit card data stored (payments routed through Razorpay/PayPal)

## Build Phases

- [x] Phase 1: Project init, SQLite schema, themed UI
- [ ] Phase 2: CRM pipeline, client profiles, Kanban boards
- [ ] Phase 3: Accounting logic, PDF invoices, document templates
- [ ] Phase 4: Gemini/OpenRouter AI integration, MCP server

---

© 2026 AutoXcloser. All rights reserved.
