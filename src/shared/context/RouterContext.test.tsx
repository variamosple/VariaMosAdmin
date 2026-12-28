// Addresses that run a script once decoded
// cspell:ignore aalert
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useContext } from "react";
import "@testing-library/jest-dom/vitest";
import {
  Events,
  RouterContext,
  type RouterContextProps,
} from "@variamosple/variamos-components";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { RouterContextProvider } from "./RouterContext";

// Initialize a global listener array that doesn't suffer from lexical hoisting ReferenceErrors
// Initialize a global listener array that doesn't suffer from lexical hoisting ReferenceErrors
let mockNavigateListeners: ((event: { detail: string }) => void)[] = [];

// Mock react-router-dom hooks
vi.mock("react-router-dom", async () => ({
  useNavigate: vi.fn(),
  useParams: vi.fn(),
  useLocation: vi.fn(),
  useSearchParams: vi.fn(),
}));

// Mock @variamosple/variamos-components
vi.mock("@variamosple/variamos-components", async () => {
  const ReactContext = require("react").createContext(null);

  return {
    RouterContext: ReactContext,
    Events: {
      subscribe: vi.fn(
        (_event: string, callback: (event: { detail: string }) => void) => {
          mockNavigateListeners.push(callback);
        },
      ),
      unsubscribe: vi.fn(
        (_event: string, callback: (event: { detail: string }) => void) => {
          mockNavigateListeners = mockNavigateListeners.filter(
            (cb) => cb !== callback,
          );
        },
      ),
    },
    getBasePath: () => "/vms",
    // As the library since 0.16: a web address with a host (FRS-23)
    isAbsoluteUrl: (url: string) => /^https?:\/\/[^/]+/i.test(url),
  };
});

const ConsumerComponent = () => {
  const ctx = useContext(
    RouterContext as React.Context<RouterContextProps | null>,
  );
  if (!ctx) return null;
  return (
    <div>
      <span data-testid="pathname">{ctx.pathname}</span>
      <span data-testid="basePath">{ctx.basePath}</span>
      <button
        type="button"
        data-testid="navigate-btn"
        onClick={() => ctx.navigate("/home", { target: "_blank" })}
      >
        Go Home
      </button>
      <button
        type="button"
        data-testid="navigate-absolute"
        onClick={() => ctx.navigate("https://google.com", { target: "_blank" })}
      >
        Go Google
      </button>
    </div>
  );
};

const NavigateTo = ({ url }: { url: string }) => {
  const ctx = useContext(
    RouterContext as React.Context<RouterContextProps | null>,
  );
  return (
    <button type="button" onClick={() => ctx?.navigate(url, {})}>
      Go
    </button>
  );
};

// What ProtectedRoute of the library does on a refused page
const ReplaceTo = () => {
  const ctx = useContext(
    RouterContext as React.Context<RouterContextProps | null>,
  );
  return (
    <button
      type="button"
      onClick={() => ctx?.navigate("/403", { replace: true })}
    >
      Refuse
    </button>
  );
};

const ContextInspector = ({
  seen,
}: {
  seen: (RouterContextProps | null)[];
}) => {
  seen.push(
    useContext(RouterContext as React.Context<RouterContextProps | null>),
  );
  return null;
};

describe("RouterContext & RouterContextProvider", () => {
  const mockNavigate = vi.fn();
  const mockLocation = { pathname: "/current-page" };
  const mockParams = { id: "123" };
  const mockSearchParams = [new URLSearchParams("?q=test")];

  beforeEach(() => {
    vi.clearAllMocks();
    mockNavigateListeners = [];

    (Events.subscribe as import("vitest").Mock).mockImplementation(
      (_event: string, callback: (event: { detail: string }) => void) => {
        mockNavigateListeners.push(callback);
      },
    );

    (Events.unsubscribe as import("vitest").Mock).mockImplementation(
      (_event: string, callback: (event: { detail: string }) => void) => {
        mockNavigateListeners = mockNavigateListeners.filter(
          (cb) => cb !== callback,
        );
      },
    );

    (useNavigate as import("vitest").Mock).mockReturnValue(mockNavigate);
    (useLocation as import("vitest").Mock).mockReturnValue(mockLocation);
    (useParams as import("vitest").Mock).mockReturnValue(mockParams);
    (useSearchParams as import("vitest").Mock).mockReturnValue(
      mockSearchParams,
    );

    vi.stubGlobal("open", vi.fn());
    vi.stubGlobal("location", { origin: "http://localhost:3000" });
  });

  it("provides RouterContext values to consumer components", () => {
    render(
      <RouterContextProvider>
        <ConsumerComponent />
      </RouterContextProvider>,
    );

    expect(screen.getByTestId("pathname")).toHaveTextContent("/current-page");
    expect(screen.getByTestId("basePath")).toHaveTextContent("/vms");
  });

  it("navigates to relative path inside VariaMos application", async () => {
    const user = userEvent.setup();
    render(
      <RouterContextProvider>
        <ConsumerComponent />
      </RouterContextProvider>,
    );

    await user.click(screen.getByTestId("navigate-btn"));
    expect(mockNavigate).toHaveBeenCalledWith("/home", { target: "_blank" });
  });

  // ProtectedRoute of the library asks { replace: true } since 0.16: "Back"
  // from the refused page must not come back to it
  it("gives replace to the router", async () => {
    const user = userEvent.setup();
    render(
      <RouterContextProvider>
        <ReplaceTo />
      </RouterContextProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Refuse" }));
    expect(mockNavigate).toHaveBeenCalledWith("/403", { replace: true });
  });

  it("opens absolute URL in new window/tab if not in same origin", async () => {
    const user = userEvent.setup();
    render(
      <RouterContextProvider>
        <ConsumerComponent />
      </RouterContextProvider>,
    );

    await user.click(screen.getByTestId("navigate-absolute"));
    expect(window.open).toHaveBeenCalledWith(
      "https://google.com/",
      "_blank",
      "noopener,noreferrer",
    );
  });

  // The menu sends the admin addresses from the base path (getBasePath is
  // "/vms" here); they stay routes of the application
  it.each([
    ["/vms/#/my-account", "/my-account"],
    ["/vms/#/", "/"],
    ["/vms/", "/"],
    ["http://localhost:3000/vms/#/users", "/users"],
    ["#/journal", "/journal"],
  ])("routes %s inside the application as %s", async (url, route) => {
    const user = userEvent.setup();
    render(
      <RouterContextProvider>
        <NavigateTo url={url} />
      </RouterContextProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Go" }));

    expect(mockNavigate).toHaveBeenCalledWith(route, {});
    expect(window.open).not.toHaveBeenCalled();
  });

  it.each([
    "https://app.variamos.com/variamos_languages/",
    "http://localhost:3000/vmsother/#/x",
  ])("opens %s, outside the application, in the browser", async (url) => {
    const user = userEvent.setup();
    render(
      <RouterContextProvider>
        <NavigateTo url={url} />
      </RouterContextProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Go" }));

    expect(window.open).toHaveBeenCalledWith(url, "_self");
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  // FRS-23: javascript:// runs its script; none of these is a route either
  it.each([
    "javascript://x%0aalert(1)",
    "javascript:alert(1)",
    "JavaScript://x%0aalert(1)",
    "data://text/html,x",
    "vbscript://x",
  ])("opens nothing for %s, which is not a web address", async (url) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const user = userEvent.setup();
    render(
      <RouterContextProvider>
        <NavigateTo url={url} />
      </RouterContextProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Go" }));

    expect(window.open).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith("Navigation refused: not a web address");
    warn.mockRestore();
  });

  it("refuses a malformed http URL before calling window.open", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const user = userEvent.setup();
    render(
      <RouterContextProvider>
        <NavigateTo url="https://[invalid-host" />
      </RouterContextProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Go" }));

    expect(window.open).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith("Navigation refused: not a web address");
    warn.mockRestore();
  });

  it("subscribes to variamosNavigate event on mount and unsubscribes on unmount", () => {
    const { unmount } = render(
      <RouterContextProvider>
        <ConsumerComponent />
      </RouterContextProvider>,
    );

    expect(Events.subscribe).toHaveBeenCalledWith(
      "variamosNavigate",
      expect.any(Function),
    );

    // Trigger event using the global listeners list
    act(() => {
      mockNavigateListeners.forEach((cb) => {
        try {
          cb({ detail: "/somewhere-else" });
        } catch {
          // ignore or handle
        }
      });
    });
    expect(mockNavigate).toHaveBeenCalledWith("/somewhere-else", {});

    // Unmount
    unmount();
    expect(Events.unsubscribe).toHaveBeenCalledWith(
      "variamosNavigate",
      expect.any(Function),
    );
  });

  it("keeps the same context value reference when router inputs do not change", () => {
    const seen: (RouterContextProps | null)[] = [];

    const { rerender } = render(
      <RouterContextProvider>
        <ContextInspector seen={seen} />
      </RouterContextProvider>,
    );
    rerender(
      <RouterContextProvider>
        <ContextInspector seen={seen} />
      </RouterContextProvider>,
    );

    expect(seen).toHaveLength(2);
    expect(seen[0]).toBe(seen[1]);
  });
});
