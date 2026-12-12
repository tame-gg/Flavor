import { create } from "@bufbuild/protobuf";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConflictSeverity, ConflictType, ListConflictsResponseSchema } from "@gen/flavor/v1/conflicts_pb";
import { listConflicts, setDestinationPreference } from "../../lib/api/daemon";
import { ConflictsPage } from "./ConflictsPage";

vi.mock("../../app/sync/useDaemon", () => ({
  useDaemon: () => ({ networks: new Map(), status: "ready" }),
  useCanMutate: () => true,
}));
vi.mock("../../lib/api/daemon", () => ({ listConflicts: vi.fn(), setDestinationPreference: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const members = ["Work", "Home"].map((id) => ({
  network: { id, displayName: id },
  device: { id: { networkId: id, nodeId: "db" }, hostname: "db" },
}));

describe("Conflicts", () => {
  it("keeps the selected network visible after saving a preference", async () => {
    const conflict = {
      id: "hostname:db",
      type: ConflictType.HOSTNAME_COLLISION,
      severity: ConflictSeverity.AMBIGUOUS,
      value: "db",
      members,
    };
    vi.mocked(listConflicts)
      .mockResolvedValueOnce(create(ListConflictsResponseSchema, { conflicts: [conflict] }))
      .mockResolvedValueOnce(
        create(ListConflictsResponseSchema, { conflicts: [{ ...conflict, preferredNetworkId: "Work" }] }),
      );
    render(<ConflictsPage canPrefer onInspect={vi.fn()} onOpenNetwork={vi.fn()} onShowDevice={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Prefer Work for db" }));
    expect(setDestinationPreference).toHaveBeenCalledWith("db", "Work");
    expect(await screen.findByText("Preferred")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Prefer Work for db" })).toBeNull();
    expect(screen.getByRole("radio", { name: /Resolved 1/ })).toBeTruthy();
  });

  it("inspects a sample address and never offers a preference for a subnet", async () => {
    const onInspect = vi.fn();
    vi.mocked(listConflicts).mockResolvedValue(
      create(ListConflictsResponseSchema, {
        conflicts: [
          {
            id: "subnet:10.0.0.0/24",
            type: ConflictType.SUBNET_OVERLAP,
            severity: ConflictSeverity.AMBIGUOUS,
            value: "10.0.0.0/24",
            sampleAddress: "10.0.0.1",
            members,
          },
        ],
      }),
    );
    render(<ConflictsPage canPrefer onInspect={onInspect} onOpenNetwork={vi.fn()} onShowDevice={vi.fn()} />);
    const toggle = await screen.findByRole("button", { name: /10.0.0.0\/24/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.queryByRole("button", { name: /Prefer/ })).toBeNull();
    fireEvent.click(toggle);
    expect(screen.queryByRole("button", { name: "Open Work" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Inspect 10.0.0.1" }));
    expect(onInspect).toHaveBeenCalledWith("10.0.0.1");
  });
});
