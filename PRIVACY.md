# Privacy Policy — AutoXcloser AI

**AutoXcloser AI** is an offline-first, local desktop application.

## Data Collection & Telemetry
- **Zero Telemetry or Tracking:** AutoXcloser AI does **not** collect, track, transmit, or sell user analytics, crash telemetry, or CRM/accounting records to AutoXcloser developers or any third party.
- **Local-First Storage:** All CRM clients, sales pipeline deals, projects, invoices, double-entry ledger entries, and chat history are stored locally on your device inside SQLite (`%LOCALAPPDATA%\AutoXcloser\autoxcloser.db`).
- **Encrypted Credential Vault:** Any AI provider API keys, payment gateway keys, or Google OAuth tokens you configure are stored encrypted at rest in your local OS vault (`AES-256-GCM`) and are transmitted **only** when you initiate requests directly to the provider endpoints you configure (e.g. Google Gemini, OpenRouter, OpenAI, Anthropic Claude, Ollama, Razorpay, PayPal, Cashfree, YouPI-PG, or your own Google Drive).

## Code Signing Privacy Notice
Windows release binaries are intended to use free open-source code signing provided by [SignPath.io](https://about.signpath.io/), using a certificate issued by the [SignPath Foundation](https://signpath.org/). See [SECURITY.md](./SECURITY.md) for security architecture and vulnerability reporting.
