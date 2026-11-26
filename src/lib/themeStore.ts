/**
 * AutoXcloser AI — Theme & Appearance Store
 *
 * Supports 3 user-selectable modes:
 * - "light": Crisp Light Mode inspired by modern financial AI workspaces
 * - "dark": Deep Cosmos Midnight Purple Mode
 * - "system": Follows OS prefers-color-scheme automatically
 */

export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

const THEME_STORAGE_KEY = "autoxcloser_theme_mode";

export function getThemeMode(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") {
      return saved;
    }
  } catch {
    // ignore storage access issues
  }
  return "system";
}

export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  if (mode === "light" || mode === "dark") {
    return mode;
  }
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  return "dark";
}

export function applyTheme(mode: ThemeMode): ResolvedTheme {
  const resolved = resolveTheme(mode);
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-theme", resolved);
    document.documentElement.setAttribute("data-theme-mode", mode);
  }
  return resolved;
}

export function setThemeMode(mode: ThemeMode): ResolvedTheme {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // ignore
  }
  const resolved = applyTheme(mode);
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("axc:theme-changed", { detail: { mode, resolved } })
    );
  }
  return resolved;
}

export function initThemeWatcher(): () => void {
  const current = getThemeMode();
  applyTheme(current);

  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }

  const mql = window.matchMedia("(prefers-color-scheme: light)");
  const handler = () => {
    if (getThemeMode() === "system") {
      const resolved = applyTheme("system");
      window.dispatchEvent(
        new CustomEvent("axc:theme-changed", { detail: { mode: "system", resolved } })
      );
    }
  };

  if (typeof mql.addEventListener === "function") {
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }
  return () => {};
}
