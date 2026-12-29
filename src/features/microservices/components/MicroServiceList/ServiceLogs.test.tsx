import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ServiceLogs } from "./ServiceLogs";

const renderLogs = (
  props: Partial<React.ComponentProps<typeof ServiceLogs>> = {},
) =>
  render(
    <table>
      <tbody>
        <ServiceLogs
          logs=""
          phase="streaming"
          notice={null}
          onResume={vi.fn()}
          {...props}
        />
      </tbody>
    </table>,
  );

const makeLines = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${prefix}-${i + 1}`)
    .join("\n")
    .concat("\n");

describe("ServiceLogs", () => {
  it("renders only visible rows for long log streams", () => {
    const manyLines = makeLines("entry", 500);
    renderLogs({ logs: manyLines });

    const viewer = screen.getByRole("log", { name: "Service logs" });
    expect(viewer).toBeInTheDocument();
    // Auto-follow starts at the tail: the last line is rendered, the very first is virtualized out
    expect(screen.getByText("entry-500")).toBeInTheDocument();
    expect(screen.queryByText("entry-1")).not.toBeInTheDocument();
  });

  it("searches logs, reports match counts, and navigates between matches", async () => {
    const user = userEvent.setup();
    renderLogs({
      logs: "INFO starting\nERROR disk full\nINFO retry\nERROR timeout\n",
    });

    const search = screen.getByLabelText("Search logs");
    await user.type(search, "error");

    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next match" }));
    expect(screen.getByText("2 / 2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Previous match" }));
    expect(screen.getByText("1 / 2")).toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "missing-token");
    expect(screen.getByText("0 matches")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next match" })).toBeDisabled();
  });

  it("toggles auto-follow and pauses automatically when scrolled upward", async () => {
    const user = userEvent.setup();
    const manyLines = makeLines("line", 100);
    renderLogs({ logs: manyLines });

    const toggle = screen.getByRole("button", { name: "Pause" });
    expect(toggle).toHaveAttribute("aria-pressed", "true");

    await user.click(toggle);
    expect(screen.getByRole("button", { name: "Follow" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    await user.click(screen.getByRole("button", { name: "Follow" }));
    expect(screen.getByRole("button", { name: "Pause" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Scrolling up pauses follow automatically
    const viewer = screen.getByRole("log", { name: "Service logs" });
    Object.defineProperty(viewer, "scrollHeight", {
      value: 2000,
      configurable: true,
    });
    Object.defineProperty(viewer, "clientHeight", {
      value: 300,
      configurable: true,
    });
    viewer.scrollTop = 0;
    fireEvent.scroll(viewer);
    expect(screen.getByRole("button", { name: "Follow" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("copies the full log buffer to the clipboard", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    renderLogs({ logs: "alpha\nbeta\n" });

    await user.click(screen.getByRole("button", { name: "Copy" }));

    expect(writeText).toHaveBeenCalledWith("alpha\nbeta\n");
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
  });

  it("shows empty and connecting states cleanly", () => {
    const { rerender } = renderLogs({ logs: "", phase: "connecting" });
    expect(screen.getByText("Opening the logs")).toBeInTheDocument();

    rerender(
      <table>
        <tbody>
          <ServiceLogs
            logs=""
            phase="streaming"
            notice={null}
            onResume={vi.fn()}
          />
        </tbody>
      </table>,
    );
    expect(screen.getByText("No logs yet.")).toBeInTheDocument();
  });
});
