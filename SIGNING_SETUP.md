# Windows Publisher Verification & Microsoft Smart App Control Guide

When Windows 11 **Smart App Control** or **Microsoft Defender SmartScreen** displays:
> *"We blocked AutoXcloser.exe because we could not verify its publisher to confirm it was safe to run."*

This happens whenever a Windows `.exe` does not yet carry a **CA-trusted Microsoft Authenticode Digital Signature** and/or **Microsoft SmartScreen publisher reputation**. Self-signed certificates are rejected by Windows Smart App Control.

`AutoXcloser AI` (`v0.6.2+`) already embeds Windows publisher metadata (`tauri.conf.json`) and an automated code-signing pipeline (`scripts/sign-windows.mjs` + `.github/workflows/release-exe.yml`) for **both** the inner `autoxcloser.exe` binary and the NSIS installer `AutoXClose AI.exe`.

---

## Option 1 (Recommended): Microsoft Azure Trusted Signing (~$9.99/month)

Azure Trusted Signing signs executables directly with Microsoft-rooted short-lived certificates recognized by Windows 11 Smart App Control & Defender.

1. Create a **Trusted Signing Account** and complete **Identity Validation** in the [Azure Portal](https://portal.azure.com).
2. Create a **Certificate Profile** (`Public Trust` type).
3. Create an **Entra ID App Registration (Service Principal)** and grant it the **Trusted Signing Certificate Profile Signer** role on that account.
4. Add these 6 GitHub Repository Secrets (**Settings → Secrets and variables → Actions**):
   - `AZURE_TENANT_ID`
   - `AZURE_CLIENT_ID`
   - `AZURE_CLIENT_SECRET`
   - `AZURE_SIGNING_ENDPOINT` (e.g. `https://eus.codesigning.azure.net`)
   - `AZURE_SIGNING_ACCOUNT`
   - `AZURE_SIGNING_PROFILE`
5. Push a new release tag (e.g., `git tag v0.6.3 && git push origin v0.6.3`) — GitHub Actions will automatically sign both `AutoXcloser.exe` and `AutoXClose AI.exe` with `http://timestamp.acs.microsoft.com`.

---

## Option 2: Free Open-Source Code Signing via SignPath Foundation OR OV/EV `.pfx`

- **Open-Source Projects (MIT License):** Apply to [SignPath Foundation](https://signpath.org/) using our MIT [LICENSE](./LICENSE) and open-source GitHub repo.
- **Commercial OV/EV Code Signing Certificate:** Export your certificate as Base64 and add these 2 GitHub Repository Secrets:
  - `WINDOWS_CERTIFICATE_BASE64`
  - `WINDOWS_CERTIFICATE_PASSWORD`

---

## Option 3: Submit Official Unsigned Release EXE to Microsoft Security Intelligence

After downloading `AutoXClose AI.exe` or `AutoXClose-AI-Portable.exe` from GitHub Releases and verifying its SHA-256 against `SHA256SUMS.txt`:

1. Visit the official [Microsoft Security Intelligence File Submission Portal](https://www.microsoft.com/en-us/wdsi/filesubmission).
2. Choose **Software developer** → upload the installer/executable and link to the official GitHub Release.
3. Microsoft analyzes the file and updates Windows Defender & SmartScreen cloud reputation once verified clean.
