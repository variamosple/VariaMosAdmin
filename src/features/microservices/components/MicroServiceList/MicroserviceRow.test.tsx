import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as MicroServiceRepository from "../../api/MicroServiceRepository";
import type { FollowUp } from "../../domain/actionFollowUp";
import type { MicroService } from "../../domain/Entity/MicroService";
import { MicroServiceRowComponent } from "./MicroserviceRow";

const mockMicroservice: MicroService = {
  serviceName: "test-micro",
  displayName: "Test Microservice",
  health: {
    status: "UP",
    serviceName: "test-micro",
    responseTimeMs: 15,
    checkedAt: new Date().toISOString(),
  },
  replicasCount: 1,
  containers: [],
  id: "test-id",
  names: ["test-micro"],
  state: "running",
  status: "up",
  created: new Date(),
  labels: {},
};

// Mock @variamosple/variamos-components to avoid ESM syntax errors
vi.mock("@variamosple/variamos-components", async () => {
  return {
    ResponseModel: class ResponseModel<T> {
      errorCode?: number;
      message?: string;
      data?: T;
      type: string;
      constructor(type: string) {
        this.type = type;
      }
      withError(code: number, msg: string) {
        this.errorCode = code;
        this.message = msg;
        return this;
      }
    },
  };
});

// Mock patternfly log viewer
vi.mock("@patternfly/react-log-viewer", async () => {
  return {
    LogViewer: ({ data }: { data: string }) => (
      <div data-testid="log-viewer">{data}</div>
    ),
  };
});

interface MockWebSocket {
  send: import("vitest").Mock;
  close: import("vitest").Mock;
  onopen: (() => void) | null;
  onmessage: ((ev: { data: string }) => void) | null;
  onclose: ((ev: { reason: string }) => void) | null;
  onerror: (() => void) | null;
}

describe("MicroServiceRowComponent live logs (EV-150 lot 2)", () => {
  let sockets: MockWebSocket[];
  let watchLogsSpy: import("vitest").MockInstance;

  const lastSocket = (): MockWebSocket => {
    const socket = sockets.at(-1);
    if (!socket) throw new Error("No socket opened");
    return socket;
  };

  const renderRow = () =>
    render(
      <table>
        <tbody>
          <MicroServiceRowComponent
            microService={mockMicroservice}
            onMicroServiceStart={vi.fn()}
            onMicroServiceRestart={vi.fn()}
            onMicroServiceStop={vi.fn()}
          />
        </tbody>
      </table>,
    );

  const toggleLogs = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByTitle("Show/Hide logs"));

  const receive = (message: object | string) =>
    act(() => {
      lastSocket().onmessage?.({
        data: typeof message === "string" ? message : JSON.stringify(message),
      });
    });

  beforeEach(() => {
    sockets = [];
    watchLogsSpy = vi
      .spyOn(MicroServiceRepository, "watchMicroserviceLogs")
      .mockImplementation(() => {
        const socket: MockWebSocket = {
          send: vi.fn(),
          close: vi.fn(),
          onopen: null,
          onmessage: null,
          onclose: null,
          onerror: null,
        };
        sockets.push(socket);
        return socket as object as WebSocket;
      });
  });

  afterEach(() => {
    watchLogsSpy.mockRestore();
  });

  it("asks for the service once open and shows the lines it receives", async () => {
    const user = userEvent.setup();
    renderRow();
    await toggleLogs(user);
    expect(screen.getByText("Opening the logs")).toBeInTheDocument();

    act(() => lastSocket().onopen?.());
    await receive({ type: "line", text: "log line 1\n" });

    expect(lastSocket().send).toHaveBeenCalledWith(
      JSON.stringify({ microserviceId: "test-id" }),
    );
    expect(screen.queryByText("Opening the logs")).not.toBeInTheDocument();
    expect(screen.getByTestId("log-viewer").textContent).toBe("log line 1\n");
  });

  // Criterion of EV-150: each reopening used to leave a socket open (FRS-16)
  it("leaves one connection after opening and closing the logs three times", async () => {
    const user = userEvent.setup();
    renderRow();

    for (let i = 0; i < 3; i++) {
      await toggleLogs(user);
      await toggleLogs(user);
    }
    await toggleLogs(user);

    expect(sockets).toHaveLength(4);
    for (const socket of sockets.slice(0, 3)) {
      expect(socket.close).toHaveBeenCalledTimes(1);
    }
    expect(lastSocket().close).not.toHaveBeenCalled();
  });

  // FEA-14: the server sends the last lines again on each opening
  it("starts from an empty view when the logs are shown again", async () => {
    const user = userEvent.setup();
    renderRow();
    await toggleLogs(user);
    await receive({ type: "line", text: "line 1\n" });

    await toggleLogs(user);
    await toggleLogs(user);
    await receive({ type: "line", text: "line 1\n" });

    expect(screen.getByTestId("log-viewer").textContent).toBe("line 1\n");
  });

  // Criterion of EV-150 (FEA-10): a refusal is a message, not a line
  it("shows a refusal outside the logs, without a resume", async () => {
    const user = userEvent.setup();
    renderRow();
    await toggleLogs(user);

    await receive({
      type: "error",
      code: "access-denied",
      message: "Your account may not read the logs of the services.",
    });
    act(() => lastSocket().onclose?.({ reason: "Access denied" }));

    expect(screen.getByRole("status")).toHaveTextContent(
      "Your account may not read the logs of the services.",
    );
    expect(screen.queryByTestId("log-viewer")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Resume" }),
    ).not.toBeInTheDocument();
  });

  it("says when the stream ends, and resumes from an empty view", async () => {
    const user = userEvent.setup();
    renderRow();
    await toggleLogs(user);
    await receive({ type: "line", text: "before\n" });
    await receive({ type: "end" });

    expect(screen.getByRole("status")).toHaveTextContent(
      "The log stream ended",
    );
    expect(screen.getByTestId("log-viewer").textContent).toBe("before\n");

    await user.click(screen.getByRole("button", { name: "Resume" }));
    await receive({ type: "line", text: "after\n" });

    expect(sockets).toHaveLength(2);
    expect(sockets[0]?.close).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByTestId("log-viewer").textContent).toBe("after\n");
  });

  // FRS-16, SRV-21: a connection cut by the gateway looked still live
  it("says the connection closed, with its reason, and offers to resume", async () => {
    const user = userEvent.setup();
    renderRow();
    await toggleLogs(user);
    await receive({ type: "line", text: "line 1\n" });

    act(() => lastSocket().onclose?.({ reason: "Going away" }));

    expect(screen.getByRole("status")).toHaveTextContent(
      "Connection closed (Going away). New lines are no longer shown.",
    );
    expect(screen.getByTestId("log-viewer").textContent).toBe("line 1\n");
    expect(screen.getByRole("button", { name: "Resume" })).toBeInTheDocument();
  });

  it("stops the spinner when the connection closes before any message", async () => {
    const user = userEvent.setup();
    renderRow();
    await toggleLogs(user);

    act(() => lastSocket().onclose?.({ reason: "" }));

    expect(screen.queryByText("Opening the logs")).not.toBeInTheDocument();
    expect(screen.getByText("No logs received.")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Connection closed. New lines are no longer shown.",
    );
  });

  it("shows a frame that is not a message of the socket as logs", async () => {
    const user = userEvent.setup();
    renderRow();
    await toggleLogs(user);

    await receive("plain text\n");

    expect(screen.getByTestId("log-viewer").textContent).toBe("plain text\n");
  });

  it("says when the socket cannot be opened", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    watchLogsSpy.mockImplementation(() => {
      throw new Error("blocked");
    });
    const user = userEvent.setup();
    renderRow();

    await toggleLogs(user);

    expect(screen.getByRole("status")).toHaveTextContent(
      "The logs could not be opened.",
    );
  });
});

describe("MicroServiceRowComponent action follow-up (EV-86 lot 3)", () => {
  const renderRow = (followUp?: FollowUp) =>
    render(
      <table>
        <tbody>
          <MicroServiceRowComponent
            microService={mockMicroservice}
            onMicroServiceStart={vi.fn()}
            onMicroServiceRestart={vi.fn()}
            onMicroServiceStop={vi.fn()}
            followUp={followUp}
          />
        </tbody>
      </table>,
    );

  it("shows a restart under way instead of the last status, and blocks the actions", () => {
    renderRow({ step: "restarting", since: Date.now() });

    expect(screen.getByText("RESTARTING")).toBeInTheDocument();
    expect(screen.queryByText("UP")).not.toBeInTheDocument();
    expect(screen.getByTitle("Restart Service")).toBeDisabled();
    expect(screen.getByTitle("Stop Service")).toBeDisabled();
  });

  it("shows a service not back, and lets the operator act again", () => {
    renderRow({ step: "failed", since: Date.now() });

    expect(screen.getByText("NOT BACK")).toBeInTheDocument();
    expect(screen.getByTitle("Restart Service")).toBeEnabled();
  });
});

describe("MicroServiceRowComponent latency", () => {
  it("shows the latency of a degraded service, which explains its status", () => {
    render(
      <table>
        <tbody>
          <MicroServiceRowComponent
            microService={{
              ...mockMicroservice,
              health: {
                status: "DEGRADED",
                serviceName: "test-micro",
                responseTimeMs: 2400,
              },
            }}
            onMicroServiceStart={vi.fn()}
            onMicroServiceRestart={vi.fn()}
            onMicroServiceStop={vi.fn()}
          />
        </tbody>
      </table>,
    );

    expect(screen.getByText("DEGRADED")).toBeInTheDocument();
    expect(screen.getByText("2400 ms")).toBeInTheDocument();
  });
});

describe("MicroServiceRowComponent CPU and memory (EV-86 lot 2)", () => {
  const MB = 1024 * 1024;
  const container = (cpuPercent: number | null) => ({
    id: "c1",
    name: "test-micro_1",
    state: "running",
    status: "Up 1 hour",
    created: new Date(),
    labels: {},
    resources: {
      cpuPercent,
      memoryUsedBytes: 152 * MB,
      memoryLimitBytes: 4096 * MB,
      sampledAt: new Date().toISOString(),
    },
  });
  const renderRow = (containers: MicroService["containers"]) =>
    render(
      <table>
        <tbody>
          <MicroServiceRowComponent
            microService={{ ...mockMicroservice, containers }}
            onMicroServiceStart={vi.fn()}
            onMicroServiceRestart={vi.fn()}
            onMicroServiceStop={vi.fn()}
          />
        </tbody>
      </table>,
    );

  it("shows the CPU and the memory used out of the limit", () => {
    renderRow([container(2.5)]);

    expect(screen.getByText("2.5 %")).toBeInTheDocument();
    expect(screen.getByText("152 MB")).toBeInTheDocument();
    expect(screen.getByText("/ 4.0 GB")).toBeInTheDocument();
  });

  it("says when the CPU comes, before the second sample", () => {
    renderRow([container(null)]);

    expect(
      screen.getByTitle(
        "Measured from the second sample, 30 s after the start",
      ),
    ).toHaveTextContent("—");
    expect(screen.getByText("152 MB")).toBeInTheDocument();
  });

  it("shows dashes for a service without sampled container", () => {
    renderRow([]);

    expect(screen.queryByText(/ %$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/ MB$/)).not.toBeInTheDocument();
  });
});
