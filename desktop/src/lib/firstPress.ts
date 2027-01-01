import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

// Match Tauri's deep header and direct-only welcome/connection backgrounds.
// Never replay the mouse event into the DOM, even when it landed on a control.
export function canDragFirstPress(target: Element | null): boolean {
  const region = target?.closest("[data-tauri-drag-region]");
  if (!target || !region) return false;
  const mode = region.getAttribute("data-tauri-drag-region");
  if (mode !== "deep") return target === region && (mode === "true" || mode === "");
  return !target.closest(
    'button, a, input, select, textarea, label, summary, [contenteditable], [tabindex]:not([tabindex="-1"]), ' +
      '[role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="checkbox"], [role="radio"], [role="switch"], [role="option"]',
  );
}

export function listenForFirstPress() {
  return getCurrentWindow().listen<[number, number, number]>("first-press", ({ payload: [number, x, y] }) => {
    if (canDragFirstPress(document.elementFromPoint(x, y))) {
      void invoke("drag_first_press", { number });
    }
  });
}
