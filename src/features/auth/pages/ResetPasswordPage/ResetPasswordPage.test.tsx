import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { HttpResponse, http } from "msw";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { server } from "@/shared/tests/mocks/server";
import { renderWithQuery as render } from "@/shared/tests/queryTestUtils";
import * as AuthRepository from "../../api/AuthRepository";
import { ResetPasswordPage } from "./index";

const apiTarget = (path: string) => {
  const base = AppConfig.ADMIN_API_URL || "";
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
};

// Mock react-router-dom hooks
vi.mock("react-router-dom", async () => ({
  useSearchParams: vi.fn(),
  useNavigate: vi.fn(),
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

// Mock components
vi.mock("../../components/ResetPasswordForm", async () => ({
  ResetPasswordForm: ({
    onSubmitPassword,
    isLoading,
  }: {
    onSubmitPassword: (password: string) => void;
    isLoading: boolean;
  }) => (
    <div>
      <span>Loading: {isLoading ? "Yes" : "No"}</span>
      <button
        type="button"
        data-testid="mock-reset-form"
        onClick={() => onSubmitPassword("NewPassword123!")}
      >
        Submit Reset
      </button>
    </div>
  ),
}));

describe("ResetPasswordPage Component", () => {
  const mockNavigate = vi.fn();
  let mockSearchParams: URLSearchParams;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockSearchParams = new URLSearchParams();
    (useSearchParams as import("vitest").Mock).mockReturnValue([
      mockSearchParams,
    ]);
    (useNavigate as import("vitest").Mock).mockReturnValue(mockNavigate);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows invalid token message if token is missing in URL", async () => {
    render(<ResetPasswordPage />);

    await screen.findByText(/This password reset link is invalid/i);
    expect(screen.getByText("Request a new link")).toBeInTheDocument();
  });

  it("shows invalid token message if token verification fails", async () => {
    let verifyTokenCalledWith: string | null = null;
    server.use(
      http.post(apiTarget("/auth/verify-token"), async ({ request }) => {
        expect(new URL(request.url).search).toBe("");
        verifyTokenCalledWith = ((await request.json()) as { token: string })
          .token;
        return HttpResponse.json({ errorCode: 400 });
      }),
    );

    mockSearchParams.set("token", "invalid-token");

    render(<ResetPasswordPage />);

    await screen.findByText(/This password reset link is invalid/i);
    expect(verifyTokenCalledWith).toBe("invalid-token");
  });

  // FRS-05: a check that throws says nothing about the link
  it("offers to check again when the verification throws", async () => {
    const verifySpy = vi
      .spyOn(AuthRepository, "verifyPasswordResetToken")
      .mockRejectedValue(new Error("Token validation failed"));

    mockSearchParams.set("token", "error-token");

    try {
      render(<ResetPasswordPage />);

      await screen.findByRole("button", { name: "Retry" });
      expect(verifySpy).toHaveBeenCalledWith("error-token");
      expect(
        screen.queryByText(/This password reset link is invalid/i),
      ).not.toBeInTheDocument();
    } finally {
      verifySpy.mockRestore();
    }
  });

  // FRS-05: a restart or a lost network is not a dead link
  it.each([
    ["a server error", 500],
    ["too many requests", 429],
    ["no answer", 503],
  ])(
    "offers Retry, not a dead link, on %s, and shows the form after it",
    async (_case, status) => {
      let calls = 0;
      server.use(
        http.post(apiTarget("/auth/verify-token"), () => {
          calls += 1;
          return calls === 1
            ? new HttpResponse(null, { status })
            : HttpResponse.json({ errorCode: null });
        }),
      );
      mockSearchParams.set("token", "valid-token");

      render(<ResetPasswordPage />);

      const retry = await screen.findByRole("button", { name: "Retry" });
      expect(
        screen.queryByText(/This password reset link is invalid/i),
      ).not.toBeInTheDocument();
      expect(screen.queryByText("Request a new link")).not.toBeInTheDocument();

      await userEvent.click(retry);

      await screen.findByTestId("mock-reset-form");
      expect(calls).toBe(2);
    },
  );

  it.each([
    ["INVALID_INPUT", 400],
    ["ENTITY_NOT_FOUND", 404],
  ])(
    "still calls the link dead when the admin refuses it (%s)",
    async (errorCode, status) => {
      server.use(
        http.post(apiTarget("/auth/verify-token"), () =>
          HttpResponse.json(
            { errorCode, message: "Invalid token." },
            { status },
          ),
        ),
      );
      mockSearchParams.set("token", "used-token");

      render(<ResetPasswordPage />);

      await screen.findByText(/This password reset link is invalid/i);
      expect(
        screen.queryByRole("button", { name: "Retry" }),
      ).not.toBeInTheDocument();
    },
  );

  it("renders form when token is successfully verified", async () => {
    server.use(
      http.post(apiTarget("/auth/verify-token"), () => {
        return HttpResponse.json({ errorCode: null });
      }),
    );

    mockSearchParams.set("token", "valid-token");

    render(<ResetPasswordPage />);

    await screen.findByTestId("mock-reset-form");
    expect(
      screen.getByText(
        "Enter your new password to reset your account credentials.",
      ),
    ).toBeInTheDocument();
  });

  it("handles successful password reset submit and redirects after timeout", async () => {
    let resetPasswordPayload: { token?: string; password?: string } | null =
      null;
    server.use(
      http.post(apiTarget("/auth/verify-token"), () => {
        return HttpResponse.json({ errorCode: null });
      }),
      http.post(apiTarget("/auth/reset-password"), async ({ request }) => {
        resetPasswordPayload = (await request.json()) as {
          token?: string;
          password?: string;
        };
        return HttpResponse.json({ errorCode: null });
      }),
    );

    mockSearchParams.set("token", "valid-token");

    render(<ResetPasswordPage />);

    await screen.findByTestId("mock-reset-form");
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      delay: null,
    });
    await user.click(screen.getByTestId("mock-reset-form"));

    expect(
      await screen.findByText(/Your password has been reset successfully/i),
    ).toBeInTheDocument();
    expect(resetPasswordPayload).toEqual({
      token: "valid-token",
      password: "NewPassword123!",
    });

    // Fast-forward 3 seconds for the navigate redirection timer
    vi.advanceTimersByTime(3000);
    expect(mockNavigate).toHaveBeenCalledWith("/login");
  });

  // FRS-05: a page left within the 3 seconds does not pull back to sign in
  it("drops the way back to sign in when the page is left", async () => {
    server.use(
      http.post(apiTarget("/auth/verify-token"), () =>
        HttpResponse.json({ errorCode: null }),
      ),
      http.post(apiTarget("/auth/reset-password"), () =>
        HttpResponse.json({ errorCode: null }),
      ),
    );
    mockSearchParams.set("token", "valid-token");

    const { unmount } = render(<ResetPasswordPage />);
    await screen.findByTestId("mock-reset-form");
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      delay: null,
    });
    await user.click(screen.getByTestId("mock-reset-form"));
    await screen.findByText(/Your password has been reset successfully/i);

    unmount();
    vi.advanceTimersByTime(3000);

    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("decides from the code, not from the text of the message", async () => {
    server.use(
      http.post(apiTarget("/auth/verify-token"), () => {
        return HttpResponse.json({ errorCode: null });
      }),
      http.post(apiTarget("/auth/reset-password"), () => {
        return HttpResponse.json(
          {
            errorCode: "INVALID_INPUT",
            message: "New password cannot be the same as the old password.",
          },
          { status: 400 },
        );
      }),
    );

    mockSearchParams.set("token", "valid-token");

    render(<ResetPasswordPage />);

    await screen.findByTestId("mock-reset-form");
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      delay: null,
    });
    await user.click(screen.getByTestId("mock-reset-form"));

    expect(
      await screen.findByText(
        "New password cannot be the same as the old password.",
      ),
    ).toBeInTheDocument();
  });

  it("shows its own message for PASSWORD_REUSED", async () => {
    server.use(
      http.post(apiTarget("/auth/verify-token"), () => {
        return HttpResponse.json({ errorCode: null });
      }),
      http.post(apiTarget("/auth/reset-password"), () => {
        return HttpResponse.json(
          {
            errorCode: "PASSWORD_REUSED",
            message: "New password cannot be the same as the old password.",
          },
          { status: 400 },
        );
      }),
    );

    mockSearchParams.set("token", "valid-token");

    render(<ResetPasswordPage />);

    await screen.findByTestId("mock-reset-form");
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      delay: null,
    });
    await user.click(screen.getByTestId("mock-reset-form"));

    expect(
      await screen.findByText(
        "New password must be different from the current one.",
      ),
    ).toBeInTheDocument();
  });

  it("handles generic failed password reset submit error", async () => {
    server.use(
      http.post(apiTarget("/auth/verify-token"), () => {
        return HttpResponse.json({ errorCode: null });
      }),
      http.post(apiTarget("/auth/reset-password"), () => {
        return HttpResponse.json({
          errorCode: 400,
          message: "Generic error",
        });
      }),
    );

    mockSearchParams.set("token", "valid-token");

    render(<ResetPasswordPage />);

    await screen.findByTestId("mock-reset-form");
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      delay: null,
    });
    await user.click(screen.getByTestId("mock-reset-form"));

    expect(await screen.findByText("Generic error")).toBeInTheDocument();
  });

  it("handles exception thrown by resetPassword", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const resetSpy = vi
      .spyOn(AuthRepository, "resetPassword")
      .mockRejectedValue(new Error("Reset password failed"));

    server.use(
      http.post(apiTarget("/auth/verify-token"), () => {
        return HttpResponse.json({ errorCode: null });
      }),
    );

    mockSearchParams.set("token", "valid-token");

    render(<ResetPasswordPage />);

    await screen.findByTestId("mock-reset-form");
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      delay: null,
    });
    await user.click(screen.getByTestId("mock-reset-form"));

    expect(
      await screen.findByText("Error modifying password. Please try again."),
    ).toBeInTheDocument();

    consoleSpy.mockRestore();
    resetSpy.mockRestore();
  });
});
