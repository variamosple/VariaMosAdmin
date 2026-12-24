import { act, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { useRouter, useSession } from "@variamosple/variamos-components";
import { HttpResponse, http } from "msw";
import { MemoryRouter } from "react-router-dom";
import type { Credentials } from "@/features/user-management/domain/Entity/Credentials";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { pageLoader } from "@/shared/infrastructure/PageLoader";
import { server } from "@/shared/tests/mocks/server";
import { requestSignInMfa } from "../../api/MfaRepository";
import {
  dismissSessionEnd,
  noteSessionAnswer,
  sessionEndReason,
} from "../../domain/SessionEnd";
import { LoginPage } from "./index";

const apiTarget = (path: string) => {
  const base = AppConfig.ADMIN_API_URL || "";
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
};

// The zone of the machine would decide the country sent: a runner in UTC sends none
vi.mock("@/shared/domain/TimeZone", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/domain/TimeZone")>()),
  browserTimeZone: () => "America/Bogota",
}));

// Mock Subcomponents
vi.mock("../../components/GoogleLogin", async () => ({
  GoogleLogin: () => <div data-testid="mock-google-login">Google Login</div>,
}));

vi.mock("../../components/LoginForm", async () => ({
  LoginForm: ({
    onSignIn,
  }: {
    onSignIn: (
      credentials: import("@/features/user-management/domain/Entity/Credentials").Credentials,
    ) => void;
  }) => (
    <button
      type="button"
      data-testid="mock-login-form"
      onClick={() => {
        interface MockCredentialsShape {
          username: string;
          email?: string;
          password: string;
        }
        const payload = { username: "user", password: "pwd" };
        onSignIn(payload as MockCredentialsShape as Credentials);
      }}
    >
      Submit Login
    </button>
  ),
}));

describe("LoginPage Page Component", () => {
  const mockNavigate = vi.fn();
  const mockSignIn = vi.fn();
  const mockSignInAsGuest = vi.fn();
  // The library sends the code, then loads the session (0.13.0)
  const mockVerifySecondFactor = vi.fn(requestSignInMfa);
  let mockQueryParams: URLSearchParams;

  beforeEach(() => {
    vi.clearAllMocks();
    mockQueryParams = new URLSearchParams();
    // Where the page lives: a 401 there is about the form, not a session
    window.location.hash = "#/login";

    (useRouter as import("vitest").Mock).mockReturnValue({
      queryParams: mockQueryParams,
      navigate: mockNavigate,
    });

    (useSession as import("vitest").Mock).mockReturnValue({
      signIn: mockSignIn,
      verifySecondFactor: mockVerifySecondFactor,
      signInAsGuest: mockSignInAsGuest,
      isLoading: false,
    });
  });

  afterEach(() => {
    window.location.hash = "";
  });

  const renderLoginPage = () =>
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

  it("renders LoginPage components correctly", () => {
    renderLoginPage();
    expect(screen.getByAltText("Variamos logo")).toBeInTheDocument();
    expect(screen.getByTestId("mock-login-form")).toBeInTheDocument();
    expect(screen.getByTestId("mock-google-login")).toBeInTheDocument();
    expect(screen.getByText("Continue as a Guest")).toBeInTheDocument();
    expect(screen.getByText("Sign up here")).toBeInTheDocument();
  });

  it("handles successful sign in and navigates to default home page", async () => {
    mockSignIn.mockResolvedValueOnce({ errorCode: null, data: {} });
    renderLoginPage();

    const user = userEvent.setup();
    await user.click(screen.getByTestId("mock-login-form"));

    await waitFor(() => {
      expect(mockSignIn).toHaveBeenCalledWith({
        username: "user",
        password: "pwd",
      });
    });
    expect(mockNavigate).toHaveBeenCalledWith(AppConfig.HOME_PAGE);
  });

  it("offers the country of the time zone before leaving the page (EV-90)", async () => {
    const sent: string[] = [];
    server.use(
      http.put(
        apiTarget("/auth/my-account/default-country"),
        async ({ request }) => {
          sent.push(await request.text());
          expect(mockNavigate).not.toHaveBeenCalled();
          return HttpResponse.json({ data: { saved: true } });
        },
      ),
    );
    mockSignIn.mockResolvedValueOnce({ errorCode: null, data: {} });
    renderLoginPage();

    await userEvent.setup().click(screen.getByTestId("mock-login-form"));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(AppConfig.HOME_PAGE);
    });
    expect(sent).toHaveLength(1);
  });

  describe("a session already open on arrival (FRS-02, FRS-03)", () => {
    const fullAccount = { id: "u1", permissions: ["my-account::update"] };
    const session = (user: object | null, isLoading = false) =>
      (useSession as import("vitest").Mock).mockReturnValue({
        signIn: mockSignIn,
        verifySecondFactor: mockVerifySecondFactor,
        signInAsGuest: mockSignInAsGuest,
        user,
        isLoading,
      });

    it("sends a full account to the home page", () => {
      session(fullAccount);
      renderLoginPage();

      expect(mockNavigate).toHaveBeenCalledTimes(1);
      expect(mockNavigate).toHaveBeenCalledWith(AppConfig.HOME_PAGE);
    });

    it("waits for the first check of the session before deciding", () => {
      session(null, true);
      const { rerender } = renderLoginPage();
      expect(mockNavigate).not.toHaveBeenCalled();

      session(fullAccount);
      rerender(
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>,
      );

      expect(mockNavigate).toHaveBeenCalledWith(AppConfig.HOME_PAGE);
    });

    it("lets a guest stay to sign in with an account", () => {
      session({ id: "guest", permissions: ["projects::query"] });
      renderLoginPage();

      expect(screen.getByTestId("mock-login-form")).toBeInTheDocument();
      expect(mockNavigate).not.toHaveBeenCalled();
    });

    // FRS-03: the sign-in made here leaves once, to the page asked for, even
    // when the country takes longer than the old 300 ms of the layout
    it("leaves once, to the page asked for, after a sign-in made here", async () => {
      server.use(
        http.put(apiTarget("/auth/my-account/default-country"), async () => {
          await new Promise((resolve) => {
            setTimeout(resolve, 500);
          });
          return HttpResponse.json({ data: { saved: true } });
        }),
      );
      session(null);
      const { rerender } = renderLoginPage();
      mockSignIn.mockImplementationOnce(() => {
        // The library opens the session before the answer comes back
        session(fullAccount);
        rerender(
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>,
        );
        return Promise.resolve({
          errorCode: null,
          data: { redirect: "https://variamos.example/#/users?page=2" },
        });
      });

      await userEvent.setup().click(screen.getByTestId("mock-login-form"));

      await waitFor(() =>
        expect(mockNavigate).toHaveBeenCalledWith(
          "https://variamos.example/#/users?page=2",
        ),
      );
      expect(mockNavigate).toHaveBeenCalledTimes(1);
    });

    it("lets the end of a Google sign-in leave by its own way", async () => {
      const load = vi.spyOn(pageLoader, "load").mockImplementation(() => {});
      mockQueryParams.set("signed-in", "google");
      session(fullAccount);

      renderLoginPage();

      await waitFor(() => {
        expect(load).toHaveBeenCalledWith(AppConfig.HOME_PAGE);
      });
      expect(mockNavigate).not.toHaveBeenCalled();
    });
  });

  describe("back from a Google sign-in of an account without a country (EV-90)", () => {
    beforeEach(() => {
      mockQueryParams.set("signed-in", "google");
    });

    it("offers the country of the time zone, then loads the home page", async () => {
      const load = vi.spyOn(pageLoader, "load").mockImplementation(() => {});
      const sent: string[] = [];
      server.use(
        http.put(
          apiTarget("/auth/my-account/default-country"),
          async ({ request }) => {
            sent.push(await request.text());
            expect(load).not.toHaveBeenCalled();
            return HttpResponse.json({ data: { saved: true } });
          },
        ),
      );

      renderLoginPage();

      expect(screen.getByRole("status")).toHaveTextContent("Signing in…");
      expect(screen.queryByTestId("mock-login-form")).not.toBeInTheDocument();
      await waitFor(() => {
        expect(load).toHaveBeenCalledWith(AppConfig.HOME_PAGE);
      });
      expect(sent).toEqual([JSON.stringify({ countryCode: "CO" })]);
    });

    it("still goes home when the country cannot be saved", async () => {
      const load = vi.spyOn(pageLoader, "load").mockImplementation(() => {});
      server.use(
        http.put(apiTarget("/auth/my-account/default-country"), () =>
          HttpResponse.json({ message: "down" }, { status: 503 }),
        ),
      );

      renderLoginPage();

      await waitFor(() => {
        expect(load).toHaveBeenCalledWith(AppConfig.HOME_PAGE);
      });
    });
  });

  it("handles failed sign in and displays error message", async () => {
    mockSignIn.mockResolvedValueOnce({
      errorCode: 401,
      message: "Invalid credentials",
    });
    renderLoginPage();

    const user = userEvent.setup();
    await user.click(screen.getByTestId("mock-login-form"));

    await waitFor(() => {
      expect(screen.getByText("Invalid credentials")).toBeInTheDocument();
    });

    // Close/dismiss alert
    await user.click(screen.getByLabelText("Close alert"));
    expect(screen.queryByText("Invalid credentials")).not.toBeInTheDocument();
  });

  it("handles successful guest sign in and navigates to redirect target", async () => {
    mockSignInAsGuest.mockResolvedValueOnce({
      errorCode: null,
      data: { redirect: "/dashboard" },
    });
    renderLoginPage();

    const user = userEvent.setup();
    await user.click(screen.getByText("Continue as a Guest"));

    await waitFor(() => {
      expect(mockSignInAsGuest).toHaveBeenCalledOnce();
    });
    expect(mockNavigate).toHaveBeenCalledWith("/dashboard");
  });

  it("handles guest sign in failure", async () => {
    mockSignInAsGuest.mockResolvedValueOnce({
      errorCode: 500,
      message: "Server error",
    });
    renderLoginPage();

    const user = userEvent.setup();
    await user.click(screen.getByText("Continue as a Guest"));

    await waitFor(() => {
      expect(screen.getByText("Server error")).toBeInTheDocument();
    });
  });

  it("shows the message of the reason in the address", () => {
    mockQueryParams.set("reason", "session-expired");
    renderLoginPage();
    expect(
      screen.getByText("Your session has ended. Please sign in again."),
    ).toBeInTheDocument();
  });

  // EV-163: why the admin ended the session, from data.reason
  describe("the end of a session", () => {
    // The page may still be shown: the change is applied as React expects
    afterEach(() => act(() => dismissSessionEnd()));

    it.each([
      ["session-expired", /Your session has expired/],
      ["session-too-old", /a session lasts at most 7 days/],
      ["session-ended", /Your session was ended: your password was changed/],
    ] as const)("says why for %s", (reason, message) => {
      noteSessionAnswer(reason);
      renderLoginPage();
      expect(screen.getByText(message)).toBeInTheDocument();
    });

    it("shows nothing when the admin gave no reason", () => {
      renderLoginPage();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("says it when the reason comes after the page is shown", () => {
      renderLoginPage();
      act(() => noteSessionAnswer("session-ended"));
      expect(screen.getByText(/Your session was ended/)).toBeInTheDocument();
    });

    it("takes the place of the generic message of the library", () => {
      mockQueryParams.set("reason", "session-expired");
      noteSessionAnswer("session-too-old");
      renderLoginPage();
      expect(
        screen.getByText(/a session lasts at most 7 days/),
      ).toBeInTheDocument();
      expect(
        screen.queryByText("Your session has ended. Please sign in again."),
      ).not.toBeInTheDocument();
    });

    it("gives way to an error of the form", async () => {
      noteSessionAnswer("session-ended");
      mockSignIn.mockResolvedValueOnce({
        errorCode: 401,
        message: "Invalid credentials",
      });
      renderLoginPage();

      const user = userEvent.setup();
      await user.click(screen.getByTestId("mock-login-form"));

      expect(await screen.findByText("Invalid credentials")).toBeVisible();
      expect(
        screen.queryByText(/Your session was ended/),
      ).not.toBeInTheDocument();
    });

    it("is forgotten once closed, with no request sent", async () => {
      let checks = 0;
      server.use(
        http.get(apiTarget("/auth/session-info"), () => {
          checks += 1;
          return HttpResponse.json({ data: { user: null } });
        }),
      );
      mockQueryParams.set("reason", "session-expired");
      noteSessionAnswer("session-ended");
      renderLoginPage();

      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: /close/i }));

      // Gone once faded out, and the generic message does not come back
      await waitFor(() =>
        expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
      );
      expect(sessionEndReason()).toBeNull();
      expect(checks).toBe(0);
    });
  });

  it("never shows a text read from the address", () => {
    mockQueryParams.set(
      "errorMessage",
      "Call +1 555 0100 to unlock your account",
    );
    renderLoginPage();
    expect(screen.queryByText(/555 0100/)).not.toBeInTheDocument();
    expect(
      screen.getByText("Sign-in failed. Please try again."),
    ).toBeInTheDocument();
  });

  it("registers redirect if queryParams contains redirectTo", async () => {
    let redirectUrlCalledWith: string | null = null;
    server.use(
      http.post(apiTarget("/auth/redirects"), async ({ request }) => {
        const body = (await request.json()) as { url: string };
        redirectUrlCalledWith = body.url;
        return HttpResponse.json({ errorCode: null });
      }),
    );

    mockQueryParams.set("redirectTo", "/my-target");
    renderLoginPage();

    await waitFor(() => {
      expect(redirectUrlCalledWith).toBe("/my-target");
    });
  });

  // FRS-08: the address as AuthWrapper of the library writes it, read as the
  // router reads it: decoded once, so that the page finds its own query again
  it.each([
    "https://h.example/app/#/projects/7?name=a%26b%3Dc",
    "https://h.example/app/?rate=100%25",
    "https://h.example/app/?next=https%3A%2F%2Fh.example%2F%3Fq%3D1",
    // Encoded once too many: not decoded again, the admin API refuses it
    // cspell:ignore Fapp
    "https%3A%2F%2Fh.example%2Fapp%2F",
  ])("registers the page %s as it was", async (page) => {
    let registered: string | null = null;
    server.use(
      http.post(apiTarget("/auth/redirects"), async ({ request }) => {
        registered = ((await request.json()) as { url: string }).url;
        return HttpResponse.json({ errorCode: null });
      }),
    );
    const written = new URLSearchParams({ redirectTo: page }).toString();
    const read = new URLSearchParams(written).get("redirectTo") ?? "";

    mockQueryParams.set("redirectTo", read);
    renderLoginPage();

    await waitFor(() => {
      expect(registered).toBe(page);
    });
  });

  // FRS-08: a lone "%" used to replace the page by "Something went wrong"
  it.each(["%", "%E0%A4%A", "http://[bad"])(
    "still shows the page when redirectTo is badly formed: %s",
    (value) => {
      mockQueryParams.set("redirectTo", value);

      renderLoginPage();

      expect(screen.getByTestId("mock-login-form")).toBeInTheDocument();
    },
  );

  it.each([
    "javascript:alert(1)",
    " JavaScript:alert(1)",
    "data:text/html,<p>x</p>",
    "http://[bad",
  ])("does not keep %s as the page to go back to", async (value) => {
    const registered = vi.fn();
    server.use(
      http.post(apiTarget("/auth/redirects"), () => {
        registered();
        return HttpResponse.json({ errorCode: null });
      }),
    );

    mockQueryParams.set("redirectTo", value);
    renderLoginPage();

    expect(
      await screen.findByRole("button", { name: "Continue as a Guest" }),
    ).toBeInTheDocument();
    expect(registered).not.toHaveBeenCalled();
  });

  it("goes home rather than to a script address after sign-in", async () => {
    mockSignInAsGuest.mockResolvedValueOnce({
      errorCode: null,
      data: { redirect: "javascript:alert(1)" },
    });
    renderLoginPage();

    await userEvent.click(screen.getByText("Continue as a Guest"));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(AppConfig.HOME_PAGE);
    });
  });

  describe("second factor", () => {
    const answerCode = (status: number, body: object) =>
      server.use(
        http.post(apiTarget("/auth/sign-in/mfa"), () =>
          HttpResponse.json(body, { status }),
        ),
      );

    const reachCodeStep = async (trustedDeviceDays = 0) => {
      mockSignIn.mockResolvedValueOnce({
        data: { mfaRequired: true, trustedDeviceDays, redirect: "" },
      });
      renderLoginPage();
      const user = userEvent.setup();
      await user.click(screen.getByTestId("mock-login-form"));
      await screen.findByLabelText("Authentication code");
      return user;
    };

    const typeCode = async (
      user: ReturnType<typeof userEvent.setup>,
      code: string,
    ) => {
      await user.type(screen.getByLabelText("Authentication code"), code);
      await user.click(screen.getByRole("button", { name: "Verify" }));
    };

    it("asks for the code after the password, without an error", async () => {
      await reachCodeStep();

      expect(screen.queryByTestId("mock-login-form")).toBeNull();
      expect(screen.queryByTestId("mock-google-login")).toBeNull();
      expect(screen.queryByText("Continue as a Guest")).toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(mockNavigate).not.toHaveBeenCalled();
    });

    it("goes on through the session once the code is right, without a reload", async () => {
      const load = vi.spyOn(pageLoader, "load").mockImplementation(() => {});
      answerCode(200, { data: { redirect: "https://app.example/home" } });
      const user = await reachCodeStep();

      await typeCode(user, "123456");

      await waitFor(() =>
        expect(mockNavigate).toHaveBeenCalledWith("https://app.example/home"),
      );
      expect(mockVerifySecondFactor).toHaveBeenCalledWith("123456", false);
      expect(load).not.toHaveBeenCalled();
    });

    it("goes home rather than to a script address", async () => {
      answerCode(200, { data: { redirect: "javascript:alert(1)" } });
      const user = await reachCodeStep();

      await typeCode(user, "123456");

      await waitFor(() =>
        expect(mockNavigate).toHaveBeenCalledWith(AppConfig.HOME_PAGE),
      );
    });

    it("asks for the password again when the session cannot be loaded", async () => {
      mockVerifySecondFactor.mockResolvedValueOnce({
        errorCode: 500,
        message: "Sign in error.",
      } as Awaited<ReturnType<typeof requestSignInMfa>>);
      const user = await reachCodeStep();

      await typeCode(user, "123456");

      expect(await screen.findByText("Sign in error.")).toBeInTheDocument();
      expect(screen.getByTestId("mock-login-form")).toBeInTheDocument();
      expect(mockNavigate).not.toHaveBeenCalled();
    });

    it("keeps the code step after a wrong code", async () => {
      answerCode(400, {
        errorCode: "INVALID_INPUT",
        message: "The code is incorrect.",
      });
      const user = await reachCodeStep();

      await typeCode(user, "000000");

      expect(
        await screen.findByText("The code is incorrect."),
      ).toBeInTheDocument();
      expect(screen.getByLabelText("Authentication code")).toBeInTheDocument();
    });

    it("asks for the password again when the sign-in has expired", async () => {
      answerCode(401, {
        errorCode: "UNAUTHORIZED_ACCESS",
        message: "Your sign-in has expired, please sign in again.",
      });
      const user = await reachCodeStep();

      await typeCode(user, "123456");

      expect(
        await screen.findByText(
          "Your sign-in has expired, please sign in again.",
        ),
      ).toBeInTheDocument();
      expect(screen.getByTestId("mock-login-form")).toBeInTheDocument();
    });

    it("goes back to the password on request", async () => {
      const user = await reachCodeStep();

      await user.click(screen.getByRole("button", { name: "Back to sign in" }));

      expect(screen.getByTestId("mock-login-form")).toBeInTheDocument();
    });

    const answerPendingSignIn = (status: number, body: object) =>
      server.use(
        http.get(apiTarget("/auth/sign-in/mfa"), () =>
          HttpResponse.json(body, { status }),
        ),
      );

    it("asks for the code after a Google sign-in, with the days of the admin", async () => {
      answerPendingSignIn(200, {
        data: { mfaRequired: true, trustedDeviceDays: 7 },
      });
      mockQueryParams.set("mfa", "required");

      renderLoginPage();

      expect(screen.getByLabelText("Authentication code")).toBeInTheDocument();
      expect(
        await screen.findByLabelText(
          "Don't ask for a code on this browser for 7 days",
        ),
      ).toBeInTheDocument();
    });

    // FRS-14: the address cannot make the page promise any duration
    it("ignores the days written in the address", async () => {
      answerPendingSignIn(200, {
        data: { mfaRequired: true, trustedDeviceDays: 14 },
      });
      mockQueryParams.set("mfa", "required");
      mockQueryParams.set("trustedDeviceDays", "1000000000");

      renderLoginPage();

      expect(
        await screen.findByLabelText(
          "Don't ask for a code on this browser for 14 days",
        ),
      ).toBeInTheDocument();
    });

    it("asks for the password again when no sign-in waits for a code", async () => {
      answerPendingSignIn(401, {
        errorCode: "UNAUTHORIZED_ACCESS",
        message: "No sign-in waits for a code.",
      });
      mockQueryParams.set("mfa", "required");

      renderLoginPage();

      expect(
        await screen.findByText(
          "Your sign-in has expired, please sign in again.",
        ),
      ).toBeInTheDocument();
      expect(screen.getByTestId("mock-login-form")).toBeInTheDocument();
    });

    it("keeps the code step without the choice when the days cannot be read", async () => {
      let read = false;
      server.use(
        http.get(apiTarget("/auth/sign-in/mfa"), () => {
          read = true;
          return HttpResponse.json(
            { errorCode: 500, message: "Internal error." },
            { status: 500 },
          );
        }),
      );
      mockQueryParams.set("mfa", "required");

      renderLoginPage();

      await waitFor(() => expect(read).toBe(true));
      expect(screen.getByLabelText("Authentication code")).toBeInTheDocument();
      expect(
        screen.queryByLabelText(/Don't ask for a code on this browser/),
      ).not.toBeInTheDocument();
    });

    it("sends the choice not to be asked again on this browser", async () => {
      let body: { code: string; rememberDevice: boolean } | undefined;
      server.use(
        http.post(apiTarget("/auth/sign-in/mfa"), async ({ request }) => {
          body = (await request.json()) as typeof body;
          return HttpResponse.json({ data: { redirect: "/" } });
        }),
      );
      const user = await reachCodeStep(14);

      await user.click(
        screen.getByLabelText(
          "Don't ask for a code on this browser for 14 days",
        ),
      );
      await typeCode(user, "123456");

      await waitFor(() =>
        expect(body).toEqual({ code: "123456", rememberDevice: true }),
      );
    });
  });
});
