import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { server } from "@/shared/tests/mocks/server";
import { renderWithQuery as render } from "@/shared/tests/queryTestUtils";
import { MetricsPage } from "./MetricsPage";

vi.mock("@variamosple/variamos-components", async () => ({
  withPageVisit: <T,>(component: T): T => component,
  ResponseModel: class ResponseModel {
    type: string;
    errorCode?: number;
    message?: string;
    constructor(type: string) {
      this.type = type;
    }
    withError(code: number, msg: string) {
      this.errorCode = code;
      this.message = msg;
      return this;
    }
  },
}));

// The charts are drawn by Recharts, which needs a real layout
vi.mock("../components/TimeSeriesChart", () => ({
  TimeSeriesChart: ({ metric }: { metric: { title: string } }) => (
    <div data-testid="time-chart">{metric.title}</div>
  ),
}));
vi.mock("../components/RankingChart", () => ({
  RankingChart: ({ metric }: { metric: { title: string } }) => (
    <div data-testid="ranking-chart">{metric.title}</div>
  ),
}));

const METRICS = [
  {
    id: "overview",
    title: "Overview",
    chartType: "kpi",
    defaultFilter: "key",
    data: [
      {
        key: "visits",
        label: "Visits",
        unit: "count",
        count: 120,
        previous: 100,
      },
      {
        key: "failed_sign_ins",
        label: "Failed sign-ins",
        unit: "count",
        count: 4,
        previous: 2,
      },
    ],
  },
  {
    id: "content_overview",
    title: "On the platform today",
    chartType: "kpi",
    defaultFilter: "key",
    data: [{ key: "projects", label: "Projects", unit: "count", count: 671 }],
  },
  {
    id: "visits_over_time",
    title: "Visits and visitors",
    chartType: "line",
    defaultFilter: "series",
    data: [],
  },
  {
    id: "top_visited_pages",
    title: "Most visited pages",
    chartType: "ranking",
    defaultFilter: "page",
    data: [],
  },
  {
    id: "sign_ins_by_hour",
    title: "Sign-ins by day and hour (UTC)",
    chartType: "heatmap",
    defaultFilter: "day",
    labelKey: "hour",
    data: [{ day: 2, hour: 9, count: 3 }],
  },
];

describe("MetricsPage", () => {
  it("reads the last 30 days, then the period chosen, for the whole page", async () => {
    const asked: URLSearchParams[] = [];
    server.use(
      http.get("*/v1/metrics", ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return HttpResponse.json({ data: METRICS });
      }),
    );

    render(<MetricsPage />);

    expect(await screen.findByText("Over the period")).toBeInTheDocument();
    expect(screen.getByTestId("figure-visits")).toHaveTextContent("120");
    expect(screen.getByTestId("figure-visits")).toHaveTextContent(
      "+20 % vs previous period",
    );
    // More failed sign-ins is worse
    expect(screen.getByText("+100 % vs previous period")).toHaveClass(
      "text-danger",
    );
    expect(screen.getByText("On the platform today")).toBeInTheDocument();
    // The charts come after the key figures
    expect(await screen.findByTestId("time-chart")).toHaveTextContent(
      "Visits and visitors",
    );
    expect(screen.getByTestId("ranking-chart")).toHaveTextContent(
      "Most visited pages",
    );

    const [first] = asked;
    const days =
      (Date.parse(String(first?.get("endDate"))) -
        Date.parse(String(first?.get("startDate")))) /
      86_400_000;
    expect(days).toBe(29);
    // Without a zone chosen in "My account", the browser's
    expect(first?.get("timeZone")).toBe(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    );
    expect(
      screen.getByRole("region", { name: "Sign-ins by day and hour (UTC)" }),
    ).toBeInTheDocument();

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "12 months" }));
    await waitFor(() => expect(asked).toHaveLength(2));
    expect(screen.getByRole("button", { name: "12 months" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("says why the statistics are missing, and reads them again on retry", async () => {
    let calls = 0;
    server.use(
      http.get("*/v1/metrics", () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { errorCode: 500, message: "Internal server error" },
              { status: 500 },
            )
          : HttpResponse.json({ data: METRICS });
      }),
    );

    render(<MetricsPage />);

    const retry = await screen.findByRole("button", { name: "Retry" });
    await userEvent.setup().click(retry);
    expect(await screen.findByText("Over the period")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("reads the sign-ins grid in the zone chosen in My account", async () => {
    const zones: (string | null)[] = [];
    server.use(
      http.get("*/auth/my-account/preferences", () =>
        HttpResponse.json({
          data: { timeZone: "Pacific/Auckland", updatedAt: null },
        }),
      ),
      http.get("*/v1/metrics", ({ request }) => {
        zones.push(new URL(request.url).searchParams.get("timeZone"));
        return HttpResponse.json({ data: METRICS });
      }),
    );

    render(<MetricsPage />);

    // One request, once the zone is read: none in the browser's first (FEA-06)
    await waitFor(() => expect(zones).toEqual(["Pacific/Auckland"]));
    expect(
      await screen.findByText(/Days in UTC, hours in Pacific\/Auckland\./),
    ).toBeInTheDocument();
  });

  it("shows the latest period asked, not a slower answer (FEA-06)", async () => {
    let releaseFirst: () => void = () => {};
    const firstHeld = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let calls = 0;
    server.use(
      http.get("*/v1/metrics", async () => {
        calls += 1;
        if (calls === 1) {
          await firstHeld;
          return HttpResponse.json({
            data: [{ ...METRICS[2], title: "Visits of the 30 days" }],
          });
        }
        return HttpResponse.json({ data: METRICS });
      }),
    );

    render(<MetricsPage />);
    await waitFor(() => expect(calls).toBe(1));
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "12 months" }));
    expect(await screen.findByText("Over the period")).toBeInTheDocument();
    releaseFirst();

    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(screen.getByTestId("time-chart")).toHaveTextContent(
      "Visits and visitors",
    );
    expect(screen.queryByText("Visits of the 30 days")).toBeNull();
  });

  it("leaves no chart of the previous period under a failed one (FEA-06)", async () => {
    let calls = 0;
    server.use(
      http.get("*/v1/metrics", () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ data: METRICS })
          : HttpResponse.json(
              { errorCode: 500, message: "Internal server error" },
              { status: 500 },
            );
      }),
    );

    render(<MetricsPage />);
    expect(await screen.findByTestId("time-chart")).toBeInTheDocument();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "12 months" }));

    expect(
      await screen.findByRole("button", { name: "Retry" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("time-chart")).toBeNull();
    expect(screen.queryByText("Over the period")).toBeNull();
  });
});
