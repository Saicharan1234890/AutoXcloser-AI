/**
 * AutoXcloser AI — Windows Authenticode Code Signing Hook (Tauri v2)
 *
 * Called automatically by Tauri during `npx tauri build` for EVERY executable
 * (`autoxcloser.exe` before NSIS packaging AND the final `*-setup.exe` installer).
 *
 * Automatically chooses the configured signing backend:
 * 1. Microsoft Azure Trusted Signing (`AZURE_SIGNING_ENDPOINT` + `AZURE_SIGNING_ACCOUNT` + `AZURE_SIGNING_PROFILE`)
 * 2. Standard OV/EV `.pfx` Code Signing Certificate (`WINDOWS_CERTIFICATE_BASE64` + `WINDOWS_CERTIFICATE_PASSWORD`)
 * 3. Installed Windows Certificate Store Thumbprint (`WINDOWS_CERT_THUMBPRINT`)
 *
 * If no signing secret is configured (local dev builds or unsigned CI builds),
 * logs cleanly and exits 0 without breaking the build.
 */

import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import { execFileSync } from "child_process";

function findSignTool() {
  const roots = [
    "C:\\Program Files (x86)\\Windows Kits\\10\\bin",
    "C:\\Program Files\\Windows Kits\\10\\bin",
  ];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    const versions = fs
      .readdirSync(root)
      .filter((d) => /^\d+\.\d+/.test(d))
      .sort()
      .reverse();
    for (const ver of versions) {
      const candidate = path.join(root, ver, "x64", "signtool.exe");
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return "signtool.exe";
}

export function sign(targetPath) {
  if (!targetPath || !fs.existsSync(targetPath)) {
    throw new Error(`Code signing target does not exist: ${targetPath}`);
  }

  // 1. Microsoft Azure Trusted Signing (Official Microsoft Root — Recommended for Win11 Smart App Control)
  const azEndpoint = process.env.AZURE_SIGNING_ENDPOINT?.trim();
  const azAccount = process.env.AZURE_SIGNING_ACCOUNT?.trim();
  const azProfile = process.env.AZURE_SIGNING_PROFILE?.trim();

  if (azEndpoint && azAccount && azProfile) {
    console.log(`[sign-windows] Signing with Azure Trusted Signing: ${path.basename(targetPath)}`);
    execFileSync(
      "sign",
      [
        "code",
        "artifact-signing",
        "--timestamp-url",
        "http://timestamp.acs.microsoft.com",
        "--artifact-signing-endpoint",
        azEndpoint,
        "--artifact-signing-account",
        azAccount,
        "--artifact-signing-certificate-profile",
        azProfile,
        targetPath,
      ],
      { stdio: "inherit" }
    );
    return;
  }

  // 2. OV/EV Code Signing Certificate (.pfx Base64 secret)
  const pfxB64 = process.env.WINDOWS_CERTIFICATE_BASE64?.trim();
  const pfxPass = process.env.WINDOWS_CERTIFICATE_PASSWORD || "";
  if (pfxB64) {
    console.log(`[sign-windows] Signing with PFX Code Signing Certificate: ${path.basename(targetPath)}`);
    const tmpPfx = path.join(os.tmpdir(), `axc-sign-${crypto.randomBytes(6).toString("hex")}.pfx`);
    try {
      fs.writeFileSync(tmpPfx, Buffer.from(pfxB64, "base64"));
      const signtool = findSignTool();
      execFileSync(
        signtool,
        [
          "sign",
          "/f",
          tmpPfx,
          "/p",
          pfxPass,
          "/fd",
          "SHA256",
          "/tr",
          "http://timestamp.digicert.com",
          "/td",
          "SHA256",
          "/d",
          "AutoXcloser AI",
          "/du",
          "https://github.com/Saicharan1234890/AutoXcloser-AI",
          targetPath,
        ],
        { stdio: "inherit" }
      );
    } finally {
      if (fs.existsSync(tmpPfx)) {
        fs.unlinkSync(tmpPfx);
      }
    }
    return;
  }

  // 3. Windows Local Certificate Store Thumbprint
  const thumb = process.env.WINDOWS_CERT_THUMBPRINT?.trim();
  if (thumb) {
    console.log(`[sign-windows] Signing with Store Thumbprint: ${path.basename(targetPath)}`);
    const signtool = findSignTool();
    execFileSync(
      signtool,
      [
        "sign",
        "/sha1",
        thumb,
        "/sm",
        "/fd",
        "SHA256",
        "/tr",
        "http://timestamp.digicert.com",
        "/td",
        "SHA256",
        targetPath,
      ],
      { stdio: "inherit" }
    );
    return;
  }

  console.log(
    `[sign-windows] Unsigned build for ${path.basename(targetPath)} — add Azure Trusted Signing or PFX secrets in GitHub Settings to publish Microsoft-verified signed EXEs.`
  );
}

if (process.argv[1] && path.basename(process.argv[1]) === "sign-windows.mjs" && process.argv[2]) {
  sign(process.argv[2]);
}
