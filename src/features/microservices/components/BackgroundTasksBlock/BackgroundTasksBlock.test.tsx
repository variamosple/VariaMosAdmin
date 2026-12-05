import { render, screen, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { server } from "@/shared/tests/mocks/server";
import { BackgroundTasksBlock } from "./index";

const task = (name: string, consecutiveFailures: number) => ({
  name,
  intervalMs: 15 * 60 * 1000,
  running: false,
  lastRunAt: new Date().toISOString(),
  lastSuccessAt: consecutiveFailures ? null : new Date().toISOString(),
  lastFailureAt: consecutiveFailures ? new Date().toISOString() : null,
  consecutiveFailures,
});

const answering = (tasks: ReturnType<typeof task>[]) => {
  let calls = 0;
  server.use(
    http.get("*/v1/background-tasks", () => {
      calls += 1;
      return HttpResponse.json({ data: tasks, totalCount: 1 });
    }),
  );
  return () => calls;
};

describe("BackgroundTasksBlock (ADM-N34)", () => {
  it("lists the tasks that work, without an alert", async () => {
    answering([task("Journals purge", 0)]);
    render(<BackgroundTasksBlock refreshedAt={new Date()} />);

    expect(
      await screen.findByText(
        "Journals purge: last run less than a minute ago.",
      ),
    ).toHaveClass("text-muted");
    expect(
      screen.getByRole("region", { name: "Background tasks" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("raises an alert and puts a failing task first", async () => {
    answering([task("Journals purge", 0), task("Bugs sync", 3)]);
    render(<BackgroundTasksBlock refreshedAt={new Date()} />);

    const alert = await screen.findByRole("alert");
    const items = screen.getAllByRole("listitem");
    expect(
      screen.getByRole("region", { name: "Background tasks" }),
    ).toContainElement(alert);
    expect(items[0]).toHaveTextContent(
      "Bugs sync: failing (3 in a row), never succeeded.",
    );
    expect(items[0]).toHaveClass("text-danger");
  });

  it("says when the tasks cannot be read", async () => {
    server.use(
      http.get("*/v1/background-tasks", () =>
        HttpResponse.json({ message: "Unavailable" }, { status: 503 }),
      ),
    );
    render(<BackgroundTasksBlock refreshedAt={new Date()} />);

    expect(
      await screen.findByText("The background tasks cannot be read."),
    ).toBeInTheDocument();
  });

  // FEA-15: a failing task vanished when the next reading failed
  it("keeps the last runs, said as not read again, when a reading fails", async () => {
    let fails = false;
    server.use(
      http.get("*/v1/background-tasks", () =>
        fails
          ? HttpResponse.json({ message: "Unavailable" }, { status: 503 })
          : HttpResponse.json({ data: [task("Bugs sync", 3)], totalCount: 1 }),
      ),
    );
    const readAt = new Date("2026-11-22T15:00:00Z");
    const { rerender } = render(<BackgroundTasksBlock refreshedAt={readAt} />);
    await screen.findByRole("alert");

    fails = true;
    rerender(
      <BackgroundTasksBlock refreshedAt={new Date("2026-11-22T15:00:30Z")} />,
    );

    expect(
      await screen.findByText(
        `State not read again since ${readAt.toLocaleTimeString()}: the last reading failed.`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Bugs sync: failing");
  });

  it("loads the tasks again with the list", async () => {
    const calls = answering([task("Journals purge", 0)]);
    const { rerender } = render(
      <BackgroundTasksBlock refreshedAt={new Date("2026-11-22T15:00:00Z")} />,
    );
    await waitFor(() => expect(calls()).toBe(1));

    rerender(
      <BackgroundTasksBlock refreshedAt={new Date("2026-11-22T15:00:30Z")} />,
    );

    await waitFor(() => expect(calls()).toBe(2));
  });
});
