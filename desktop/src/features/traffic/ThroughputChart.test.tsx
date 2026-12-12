import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ThroughputChart } from "./ThroughputChart";

afterEach(cleanup);

const network = { id: "lab", name: "Lab", color: "#2668fb" };

describe("ThroughputChart", () => {
  it("waits for traffic samples without reporting a zero rate", () => {
    render(<ThroughputChart title="Traffic" series={[{ ...network, samples: [] }]} />);
    expect(screen.getByRole("status").textContent).toContain("Measuring");
    expect(screen.getByRole("radio", { name: /Download/ }).textContent).toContain("—");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("switches direction and exposes earlier readings by keyboard", () => {
    const samples = [
      { at: 1000, rx: 600, tx: 72 },
      { at: 2000, rx: 850, tx: 120 },
    ];
    render(<ThroughputChart title="Traffic" series={[{ ...network, samples }]} />);
    expect(screen.getByRole("img", { name: /Download.*Lab/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: /Upload.*120 B\/s/ }));
    const chart = screen.getByRole("img", { name: /Upload.*Lab/ });
    fireEvent.keyDown(chart, { key: "ArrowLeft" });
    expect(chart.textContent).toContain("1s ago");
    expect(chart.textContent).toContain("72 B/s");
    fireEvent.keyDown(chart, { key: "End" });
    expect(chart.textContent).toContain("120 B/s");
    fireEvent.keyDown(chart, { key: "Escape" });
    expect(chart.textContent).toBe("");
  });
});
