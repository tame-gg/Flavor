import { isTauri } from "@tauri-apps/api/core";

export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
export const macTitlebar = isMac && isTauri();
export const modKey = isMac ? "⌘" : "Ctrl";
export const macAppStore = import.meta.env.VITE_MAC_APP_STORE === "1";
