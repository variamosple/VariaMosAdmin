import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { GOOGLE_SIGN_IN_SCRIPT } from "./googleSignInScript";
import { GoogleLogin } from "./index";

const googleScripts = () =>
  document.head.querySelectorAll(`script[src="${GOOGLE_SIGN_IN_SCRIPT}"]`);

const builtClientId = AppConfig.GOOGLE.CLIENT_ID;

describe("GoogleLogin Component", () => {
  let mockInitialize: import("vitest").Mock;
  let mockRenderButton: import("vitest").Mock;

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockInitialize = vi.fn();
    mockRenderButton = vi.fn();
    // Google sign-in on, whatever the build of the machine running the tests
    AppConfig.GOOGLE.CLIENT_ID = "test-client-id";
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    for (const script of googleScripts()) script.remove();
    AppConfig.GOOGLE.CLIENT_ID = builtClientId;
  });

  // FRS-12: the development kit turns Google sign-in off by an empty id
  it("draws nothing and loads no script when Google sign-in is off", () => {
    AppConfig.GOOGLE.CLIENT_ID = "";
    vi.stubGlobal("google", undefined);

    const { container } = render(<GoogleLogin />);

    expect(container).toBeEmptyDOMElement();
    expect(googleScripts()).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("renders the sign-in container div", () => {
    render(<GoogleLogin />);
    const container = screen.getByTestId("google-signin-container");
    expect(container).toBeInTheDocument();
  });

  // The button of Google appears later: its place is kept so the form does
  // not move under a click
  it("keeps the height of the Google button before it renders", () => {
    vi.stubGlobal("google", undefined);

    render(<GoogleLogin />);

    expect(screen.getByTestId("google-signin-container")).toHaveStyle({
      minHeight: "40px",
    });
  });

  it("initializes Google Sign-In and renders button immediately if window.google is defined", () => {
    vi.stubGlobal("google", {
      accounts: {
        id: {
          initialize: mockInitialize,
          renderButton: mockRenderButton,
        },
      },
    });

    render(<GoogleLogin text="signup_with" />);

    expect(mockInitialize).toHaveBeenCalledWith({
      client_id: "test-client-id",
      context: "signin",
      ux_mode: "redirect",
      login_uri: AppConfig.GOOGLE.REDIRECT_URI,
    });

    expect(mockRenderButton).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({
        theme: "outline",
        type: "standard",
        text: "signup_with",
        shape: "rectangular",
        size: "large",
        width: "300",
        locale: "en",
        logo_alignment: "left",
      }),
    );
  });

  // FRS-12: the button waits for the load of the script, not a timer
  it("draws the button when the Google script has loaded", () => {
    vi.stubGlobal("google", undefined);

    render(<GoogleLogin text="signin_with" />);

    expect(mockInitialize).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);

    vi.stubGlobal("google", {
      accounts: {
        id: {
          initialize: mockInitialize,
          renderButton: mockRenderButton,
        },
      },
    });
    googleScripts()[0]?.dispatchEvent(new Event("load"));

    expect(mockInitialize).toHaveBeenCalledWith(
      expect.objectContaining({ client_id: "test-client-id" }),
    );
    expect(mockRenderButton).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ text: "signin_with" }),
    );
  });

  it("stops waiting for the Google script when the page is left", () => {
    vi.stubGlobal("google", undefined);
    const { unmount } = render(<GoogleLogin />);

    // The script loads after the page was left: nothing is drawn
    unmount();
    vi.stubGlobal("google", {
      accounts: {
        id: { initialize: mockInitialize, renderButton: mockRenderButton },
      },
    });
    googleScripts()[0]?.dispatchEvent(new Event("load"));

    expect(mockInitialize).not.toHaveBeenCalled();
  });

  // A script added by an earlier page, still loading, is waited for too
  it("waits for a script added by an earlier page", () => {
    vi.stubGlobal("google", undefined);
    render(<GoogleLogin />).unmount();
    render(<GoogleLogin text="signup_with" />);

    vi.stubGlobal("google", {
      accounts: {
        id: { initialize: mockInitialize, renderButton: mockRenderButton },
      },
    });
    googleScripts()[0]?.dispatchEvent(new Event("load"));

    expect(googleScripts()).toHaveLength(1);
    expect(mockRenderButton).toHaveBeenCalledTimes(1);
    expect(mockRenderButton).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ text: "signup_with" }),
    );
  });

  // ADM-N45: the script is no longer in index.html, for every page
  it("adds the Google script once, from the page that shows the button", () => {
    vi.stubGlobal("google", undefined);

    const first = render(<GoogleLogin />);
    first.unmount();
    render(<GoogleLogin text="signup_with" />);

    const scripts = googleScripts();
    expect(scripts).toHaveLength(1);
    expect(scripts[0]).toHaveProperty("async", true);
  });

  it("adds no script when Google is already loaded", () => {
    vi.stubGlobal("google", {
      accounts: {
        id: { initialize: mockInitialize, renderButton: mockRenderButton },
      },
    });

    render(<GoogleLogin />);

    expect(googleScripts()).toHaveLength(0);
  });
});
