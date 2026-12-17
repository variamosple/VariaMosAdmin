import { act, render, screen } from "@testing-library/react";
import type { Metric } from "../domain/Entity/Metric";
import { ChartOnSight } from "./ChartOnSight";

// The chart comes near the screen, or leaves it, when the test says so
let observe: (isIntersecting: boolean) => void = () => {};
const disconnected = vi.fn();
class ControlledObserver {
  constructor(
    private readonly callback: IntersectionObserverCallback,
    readonly options?: IntersectionObserverInit,
  ) {}
  observe() {
    observe = (isIntersecting) =>
      act(() =>
        this.callback(
          [{ isIntersecting } as IntersectionObserverEntry],
          this as never,
        ),
      );
  }
  disconnect() {
    disconnected();
  }
}

const metric = (title: string): Metric => ({
  id: "visits_over_time",
  title,
  chartType: "line",
  defaultFilter: "series",
  data: [],
});

const chartOf = (drawing: Metric) => (
  <ChartOnSight height={280} drawing={drawing}>
    <svg data-testid="drawing">
      <title>{drawing.title}</title>
    </svg>
  </ChartOnSight>
);

describe("ChartOnSight", () => {
  const setupObserver = window.IntersectionObserver;

  beforeEach(() => {
    window.IntersectionObserver = ControlledObserver as never;
    disconnected.mockClear();
  });

  afterEach(() => {
    window.IntersectionObserver = setupObserver;
  });

  it("keeps the height of the chart until it comes near the screen, then draws it", () => {
    const { container } = render(chartOf(metric("Visits")));
    expect(screen.queryByTestId("drawing")).toBeNull();
    expect((container.firstElementChild as HTMLElement).style.height).toBe(
      "280px",
    );

    observe(true);
    expect(screen.getByTestId("drawing")).toBeInTheDocument();
    expect((container.firstElementChild as HTMLElement).style.height).toBe("");
  });

  it("keeps a drawing off the screen while its data stays, and waits for the data of another answer to be seen", () => {
    const { rerender } = render(chartOf(metric("30 days")));
    observe(true);
    observe(false);
    expect(screen.getByTestId("drawing")).toHaveTextContent("30 days");

    // No chart of an earlier answer shows (FEA-06)
    rerender(chartOf(metric("3 months")));
    expect(screen.queryByTestId("drawing")).toBeNull();

    observe(true);
    expect(screen.getByTestId("drawing")).toHaveTextContent("3 months");
  });

  it("draws the chart for printing", () => {
    render(chartOf(metric("Visits")));
    act(() => {
      window.dispatchEvent(new Event("beforeprint"));
    });
    expect(screen.getByTestId("drawing")).toBeInTheDocument();
  });

  it("stops watching the screen and the printing when it goes", () => {
    const removed = vi.spyOn(window, "removeEventListener");
    const { unmount } = render(chartOf(metric("Visits")));
    unmount();
    expect(disconnected).toHaveBeenCalledTimes(1);
    expect(removed).toHaveBeenCalledWith("beforeprint", expect.any(Function));
    removed.mockRestore();
  });

  it("draws the chart at once in a browser without the observer", () => {
    // An old browser, without the observer
    window.IntersectionObserver = undefined as never;
    render(chartOf(metric("Visits")));
    expect(screen.getByTestId("drawing")).toBeInTheDocument();
  });
});
