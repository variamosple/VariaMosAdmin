import { fireEvent, render, screen } from "@testing-library/react";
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

describe("GeoChart", () => {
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

  it("reads the answer of the service's contract, and says the visits of no known country", async () => {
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

  it("draws countries without Antarctica and shades visited countries", () => {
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

    const france = container.querySelector(
      "[data-map-layer='countries'] path[data-country='fr']",
    );
    const colombia = container.querySelector(
      "[data-map-layer='countries'] path[data-country='co']",
    );
    expect(france).not.toBeNull();
    expect(france?.getAttribute("fill")).toBe("rgb(28, 92, 158)");
    expect(colombia?.getAttribute("fill")).toBe("#e9ecef");
    expect(container.querySelector("path[data-country='aq']")).toBeNull();
  });

  it("shows country visit counts on hover and keyboard focus", () => {
    const { container } = render(
      <GeoChart
        metric={{
          id: "yearly_visits",
          title: "Yearly visits",
          chartType: "geo",
          defaultFilter: "2026",
          data: {
            "2026": [
              ["CO", 120],
              ["FR", 1],
            ],
          },
        }}
      />,
    );

    const colombia = container.querySelector("path[data-country='co']");
    const france = container.querySelector("path[data-country='fr']");
    expect(colombia).not.toBeNull();
    expect(france).not.toBeNull();

    if (colombia) fireEvent.mouseEnter(colombia);
    expect(
      screen.getByText("Colombia: 120 visits", { selector: "span" }),
    ).toBeInTheDocument();

    if (colombia) fireEvent.mouseLeave(colombia);
    expect(
      screen.getByText("Hover or focus a country to inspect visits."),
    ).toBeInTheDocument();

    if (france) fireEvent.focus(france);
    expect(
      screen.getByText("France: 1 visit", { selector: "span" }),
    ).toBeInTheDocument();

    if (france) fireEvent.blur(france);
    expect(
      screen.getByText("Hover or focus a country to inspect visits."),
    ).toBeInTheDocument();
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
