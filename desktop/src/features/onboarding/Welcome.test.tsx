import { create } from "@bufbuild/protobuf";
import { NetworkSchema } from "@gen/flavor/v1/network_pb";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../app/App";
import { addNetwork, connectNetwork, enrollNetwork } from "../../lib/api/daemon";

const network = create(NetworkSchema, { id: "lab", displayName: "Home lab" });
const daemon = {
  info: { capabilities: [] },
  networks: new Map(),
  devices: new Map(),
  workspaces: new Map(),
  status: "ready",
};

vi.mock("../../app/sync/useDaemon", () => ({ useDaemon: () => daemon, useCanMutate: () => true }));
vi.mock("../../lib/api/daemon", () => ({
  getSettings: async () => ({ theme: "system" }),
  setTraySummary: vi.fn(),
  addNetwork: vi.fn(),
  connectNetwork: vi.fn(),
  enrollNetwork: vi.fn(),
}));

const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const done = () => localStorage.getItem("flavor.welcomeDone");

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", function () {
    return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  cleanup();
  vi.clearAllMocks();
  daemon.networks.clear();
  localStorage.clear();
});

describe("First launch", () => {
  it("keeps setup available until explicitly skipped", async () => {
    const view = render(<App />);
    click("Get started");
    click("Back");
    expect(done()).toBeNull();
    click("Set up later");
    expect(done()).toBe("1");
    view.unmount();
    render(<App />);
    expect(await screen.findByRole("heading", { name: "No networks yet" })).toBeTruthy();
    expect(addNetwork).not.toHaveBeenCalled();
  });

  it("welcomes new users even when networks already exist", () => {
    daemon.networks.set(network.id, network);
    render(<App />);
    expect(screen.getByRole("heading", { name: "Welcome to Flavor v2" })).toBeTruthy();
  });

  it("keeps the form open if the network appears while connection is pending", async () => {
    let fail!: (error: unknown) => void;
    const connection = new Promise<void>((_, reject) => {
      fail = reject;
    });
    vi.mocked(addNetwork).mockResolvedValueOnce(network);
    vi.mocked(connectNetwork).mockReturnValueOnce(connection);
    const view = render(<App />);
    click("Get started");
    click("Continue");
    fill(/Network name/, " Home lab ");
    click("Add network");
    await waitFor(() => expect(connectNetwork).toHaveBeenCalledWith("lab"));
    daemon.networks.set(network.id, network);
    view.rerender(<App />);
    expect(screen.getByRole("button", { name: "Adding…" }).hasAttribute("disabled")).toBe(true);
    expect(done()).toBeNull();
    fail({ kind: "invalid", message: "Sign in again." });
    expect(await screen.findByRole("heading", { name: "Home lab" })).toBeTruthy();
    expect(done()).toBe("1");
    expect(addNetwork).toHaveBeenCalledWith({
      provider: "tailscale",
      displayName: "Home lab",
      autoConnect: true,
      controlUrl: "",
    });
  });

  it("validates the Headscale server and clears keys on back and failed creation", async () => {
    vi.mocked(addNetwork)
      .mockRejectedValueOnce({ kind: "invalid", message: "Check the server." })
      .mockResolvedValueOnce(network);
    render(<App />);
    click("Get started");
    fireEvent.click(screen.getByRole("radio", { name: /Headscale/ }));
    expect(screen.getByRole("button", { name: "Continue" }).hasAttribute("disabled")).toBe(true);
    fill(/Control server/, "https://hs.example.com");
    click("Continue");
    fill(/Network name/, "Home lab");
    fill(/Pre-auth key/, "temporary");
    click("Back");
    click("Continue");
    expect(screen.getByDisplayValue("Home lab")).toBeTruthy();
    expect(screen.queryByDisplayValue("temporary")).toBeNull();
    fill(/Pre-auth key/, "temporary");
    click("Add network");
    expect((await screen.findByRole("alert")).textContent).toContain("Check the server");
    expect(done()).toBeNull();
    expect(screen.queryByDisplayValue("temporary")).toBeNull();
    fill(/Pre-auth key/, "retry");
    click("Add network");
    await waitFor(() => expect(enrollNetwork).toHaveBeenCalledWith("lab", "retry"));
    expect(connectNetwork).not.toHaveBeenCalled();
    expect(addNetwork).toHaveBeenLastCalledWith({
      provider: "headscale",
      displayName: "Home lab",
      autoConnect: true,
      controlUrl: "https://hs.example.com",
    });
  });
});
