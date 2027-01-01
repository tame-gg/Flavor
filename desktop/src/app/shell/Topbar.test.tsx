import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { canDragFirstPress } from "@/lib/firstPress";
import config from "../../../src-tauri/tauri.conf.json";
import { Topbar } from "./Topbar";

const platform = vi.hoisted(() => ({ macTitlebar: false, modKey: "Ctrl" }));
vi.mock("@/lib/platform", () => platform);

afterEach(cleanup);

describe("Topbar", () => {
  it("overlays native window controls without a separate title row", () => {
    const main = config.app.windows.find((window) => window.label === "main");
    expect(main).toMatchObject({ titleBarStyle: "Overlay", hiddenTitle: true, acceptFirstMouse: false });
  });

  it.each([false, true])("keeps navigation and search clickable with macTitlebar=%s", (macTitlebar) => {
    platform.macTitlebar = macTitlebar;
    const onPage = vi.fn();
    const onSearch = vi.fn();
    render(
      <Topbar
        pages={[
          ["overview", "Overview"],
          ["devices", "Devices"],
          ["settings", "Settings"],
        ]}
        page="overview"
        onPage={onPage}
        counts={{ devices: 14 }}
        status="unavailable"
        onSearch={onSearch}
      />,
    );
    expect(screen.getByRole("banner").getAttribute("data-tauri-drag-region")).toBe(macTitlebar ? "deep" : null);
    expect(canDragFirstPress(screen.getByText("Flavor"))).toBe(macTitlebar);
    expect(canDragFirstPress(screen.getByText("Devices"))).toBe(false);
    const search = screen.getByRole("button", { name: /Search/ });
    expect(canDragFirstPress(search)).toBe(false);
    expect(canDragFirstPress(search.querySelector("svg"))).toBe(false);
    expect(canDragFirstPress(screen.getByRole("button", { name: /Settings/ }))).toBe(false);
    expect(screen.getByRole("button", { name: /Overview/ }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("button", { name: /Devices/ }).textContent).toContain("14");
    expect(screen.getByRole("status").textContent).toContain("not reachable");
    fireEvent.click(screen.getByRole("button", { name: /Devices/ }));
    expect(onPage).toHaveBeenCalledWith("devices");
    fireEvent.click(search);
    expect(onSearch).toHaveBeenCalled();
  });
});
