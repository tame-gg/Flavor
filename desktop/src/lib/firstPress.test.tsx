import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { canDragFirstPress, listenForFirstPress } from "./firstPress";

const { listen, invoke } = vi.hoisted(() => ({ listen: vi.fn(), invoke: vi.fn() }));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ listen }) }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

afterEach(cleanup);

it("only drags the bare background on the welcome and connection screens", () => {
  render(
    <main data-tauri-drag-region="true">
      <section>Connection details</section>
      <button>Get started</button>
    </main>,
  );
  expect(canDragFirstPress(screen.getByRole("main"))).toBe(true);
  expect(canDragFirstPress(screen.getByText("Connection details"))).toBe(false);
  expect(canDragFirstPress(screen.getByRole("button"))).toBe(false);
  expect(canDragFirstPress(null)).toBe(false);
});

it("requests a drag only for the original press on a noninteractive header target", async () => {
  const onClick = vi.fn();
  render(
    <header data-tauri-drag-region="deep">
      <span>Flavor</span>
      <button onClick={onClick}>
        <span>Search</span>
      </button>
      <div data-tauri-drag-region="false">Excluded</div>
    </header>,
  );
  const hit = vi.fn();
  const original = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: hit });
  try {
    await listenForFirstPress();
    const [name, press] = listen.mock.calls[0];
    expect(name).toBe("first-press");
    for (const [index, label] of ["Search", "Excluded", "Flavor"].entries()) {
      hit.mockReturnValue(screen.getByText(label));
      press({ payload: [40 + index, 100, 20] });
    }
    expect(hit).toHaveBeenCalledWith(100, 20);
    expect(invoke).toHaveBeenCalledExactlyOnceWith("drag_first_press", { number: 42 });
    expect(onClick).not.toHaveBeenCalled();
  } finally {
    if (original) Object.defineProperty(document, "elementFromPoint", original);
    else Reflect.deleteProperty(document, "elementFromPoint");
  }
});
