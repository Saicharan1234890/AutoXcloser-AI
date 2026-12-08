# Security Policy — AutoXcloser AI

## Security Architecture & Local-First Guarantees

AutoXcloser AI is engineered around zero-trust local isolation and strict input/network validation:

1. **OS-CSPRNG AES-256-GCM Credential Vault (`src-tauri/src/vault.rs`)**
   - AI Studio / OpenRouter / OpenAI / Claude / Ollama Cloud keys, Payment Gateway keys, and Google OAuth tokens are encrypted at rest outside WebView `localStorage`.
2. **SSRF-Safe Rust HTTP Proxy (`secure_http_request`)**
   - Remote requests enforce `https://`, disable redirects, and validate resolved DNS IPs against RFC1918 private networks, CGNAT, and cloud metadata IPs (`169.254.169.254`).
   - Local loopback endpoints (`http://127.0.0.1` / `http://localhost`) are explicitly gated behind user-configured local AI modes (LM Studio & Ollama).
3. **Header-Only API Auth & Hardened CSP**
   - API keys are sent strictly in HTTP headers (`x-goog-api-key` / `Authorization: Bearer`), never in URL query strings.
   - Tauri Content-Security-Policy restricts scripts, objects, frame ancestors, and network origins.
4. **ACID SQLite Storage (`src-tauri/src/database.rs`)**
   - All client cascade deletions, invoice mutations, double-entry ledger postings, and backup restores run inside SQLite transactions.
5. **Zero-Knowledge Backups (`src/lib/sync/backupEngine.ts`)**
   - Exported backups support client-side AES-256-GCM encryption (PBKDF2 SHA-256, 250,000 iterations) and always exclude API/payment credentials.
6. **Build Provenance & Release Checksums**
   - Every official GitHub release binary includes `SHA256SUMS.txt` and GitHub Build Provenance Attestations generated directly in CI/CD from tagged source commits.

---

## Reporting a Vulnerability

Please report security issues privately through GitHub Security Advisories for `Saicharan1234890/AutoXcloser-AI` with reproduction details and affected version numbers. Do not publicly disclose unpatched vulnerabilities containing sensitive exploit chains.
