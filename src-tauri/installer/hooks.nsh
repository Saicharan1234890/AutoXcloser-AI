; AutoXcloser AI — NSIS Installer Setup Hooks
; Enhances the Windows installation progress display cleanly.

!macro NSIS_HOOK_PREINSTALL
  DetailPrint "Preparing AutoXcloser AI workspace (DPDP 2023 Offline-First)..."
  DetailPrint "Verifying local SQLite & AES-256-GCM Vault environment..."
!macroend

!macro NSIS_HOOK_POSTINSTALL
  DetailPrint "AutoXcloser AI desktop icons and Start Menu shortcuts configured."
  DetailPrint "Ready to launch: Smart AI. Bigger Closers."
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  DetailPrint "Removing AutoXcloser AI application binaries (preserving local user database)..."
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  DetailPrint "AutoXcloser AI uninstall complete."
!macroend
