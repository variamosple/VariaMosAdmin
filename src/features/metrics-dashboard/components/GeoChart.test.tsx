import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { GeoChartData } from "../domain/Entity/Metric";
import contract from "./fixtures/yearly-visits.contract.json" with {
  type: "json",
};
import { GeoChart } from "./GeoChart";

// The rows of the contract, as the screen types them
const yearlyVisits: GeoChartData = Object.fromEntries(
  Object.entries(contract).map(([year, rows]) => [
    year,
    rows.map(([code, visits]): [string | null, number] => [
      code === null ? null : String(code),
      Number(visits),
    ]),
  ]),
);

// The map follows the width of its frame, which jsdom does not measure
class StillResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

describe("GeoChart", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", StillResizeObserver);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the visits of a year by country, and of another year on demand", async () => {
    render(
      <GeoChart
        metric={{
          id: "yearly_visits",
          title: "Yearly visits",
          chartType: "geo",
          defaultFilter: "2026",
          data: {
            "2025": [["CO", 3]],
            "2026": [
              ["FR", 2],
              ["XX", 1],
            ],
          },
        }}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Yearly visits - 2026" }),
    ).toBeInTheDocument();
    await userEvent.setup().click(screen.getByText("2025"));
    expect(
      screen.getByRole("heading", { name: "Yearly visits - 2025" }),
    ).toBeInTheDocument();
  });

  it("reads the answer of the service's contract, and says the visits of no known country (EV-150)", async () => {
    // The same file as variamos_ms_admin's contract test
    // (src/EntryPoints/contracts/fixtures): a change there is copied here
    render(
      <GeoChart
        metric={{
          id: "yearly_visits",
          title: "Yearly visits",
          chartType: "geo",
          defaultFilter: "2026",
          data: yearlyVisits,
        }}
      />,
    );

    expect(
      screen.getByText("No recognized country (1 visit)"),
    ).toBeInTheDocument();
    await userEvent.setup().click(screen.getByText("2025"));
    expect(
      screen.getByText("No recognized country (1 visit)"),
    ).toBeInTheDocument();
  });

  it("adds no line when every country is known", () => {
    render(
      <GeoChart
        metric={{
          id: "yearly_visits",
          title: "Yearly visits",
          chartType: "geo",
          defaultFilter: "2026",
          data: {
            "2026": [
              ["FR", 2],
              [null, 0],
            ],
          },
        }}
      />,
    );

    expect(screen.queryByText(/No recognized country/)).toBeNull();
  });

  it("draws the countries without Antarctica, as the map of 2.x", () => {
    const { container } = render(
      <GeoChart
        metric={{
          id: "yearly_visits",
          title: "Yearly visits",
          chartType: "geo",
          defaultFilter: "2026",
          data: { "2026": [["FR", 2]] },
        }}
      />,
    );

    expect(
      container.querySelector("[data-map-layer='countries'] path"),
    ).not.toBeNull();
    expect(container.querySelector(".worldmap__antarctica")).toBeNull();
  });

  it("counts the visits of every unknown row", () => {
    render(
      <GeoChart
        metric={{
          id: "yearly_visits",
          title: "Yearly visits",
          chartType: "geo",
          defaultFilter: "2026",
          data: {
            "2026": [
              [null, 1200],
              ["CO", 2],
              [null, 34],
            ],
          },
        }}
      />,
    );

    expect(
      screen.getByText("No recognized country (1,234 visits)"),
    ).toBeInTheDocument();
  });
});
