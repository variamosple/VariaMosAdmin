import { screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { useSession } from "@variamosple/variamos-components";
import { HttpResponse, http } from "msw";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { server } from "@/shared/tests/mocks/server";
import { renderWithQuery as render } from "@/shared/tests/queryTestUtils";
import { SignOutEverywhere } from "./index";

const pushToast = vi.fn();
vi.mock("@/shared/context/ToastContext", () => ({
  useToast: () => ({ pushToast, removeToast: vi.fn() }),
}));

const apiTarget = (path: string) => {
  const base = AppConfig.ADMIN_API_URL || "";
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
};

/** Counts the calls of POST /auth/sign-out-everywhere, answered as given. */
const answerSignOutEverywhere = (status: number, body: object) => {
  const calls = { count: 0 };
  server.use(
    http.post(apiTarget("/auth/sign-out-everywhere"), () => {
      calls.count += 1;
      return HttpResponse.json(body, { status });
    }),
  );
  return calls;
};

describe("SignOutEverywhere", () => {
  const logout = vi.fn();
  const checkSession = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    logout.mockResolvedValue(true);
    checkSession.mockResolvedValue(false);
    vi.mocked(useSession).mockReturnValue({
      logout,
      checkSession,
    } as never);
  });

  const openConfirmation = async () => {
    const user = userEvent.setup();
    render(<SignOutEverywhere />);
    await user.click(
      screen.getByRole("button", { name: "Sign out everywhere" }),
    );
    return user;
  };

  // The action of the dialog, behind which the button of the page is hidden
  const confirmButton = () =>
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Sign out everywhere",
    });

  it("asks before signing out, and does nothing when cancelled", async () => {
    const calls = answerSignOutEverywhere(200, {
      transactionId: "signOutEverywhere",
    });
    const user = await openConfirmation();

    const dialog = screen.getByRole("dialog", { name: "Sign out everywhere" });
    expect(dialog).toHaveTextContent(/this one included/);

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(calls.count).toBe(0);
    expect(logout).not.toHaveBeenCalled();
  });

  it("ends every session, then signs this browser out", async () => {
    const calls = answerSignOutEverywhere(200, {
      transactionId: "signOutEverywhere",
    });
    const user = await openConfirmation();

    await user.click(confirmButton());

    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
    expect(calls.count).toBe(1);
    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: "success" }),
    );
    expect(checkSession).not.toHaveBeenCalled();
  });

  it("checks the session when the sign out of this browser fails", async () => {
    answerSignOutEverywhere(200, { transactionId: "signOutEverywhere" });
    logout.mockResolvedValue(false);
    const user = await openConfirmation();

    await user.click(confirmButton());

    await waitFor(() => expect(checkSession).toHaveBeenCalledTimes(1));
  });

  it("says a refusal and keeps the session", async () => {
    answerSignOutEverywhere(403, {
      errorCode: "FORBIDDEN",
      message: "You may not do this.",
    });
    const user = await openConfirmation();

    await user.click(confirmButton());

    expect(await screen.findByText(/not allowed|may not/i)).toBeVisible();
    expect(logout).not.toHaveBeenCalled();
    expect(pushToast).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Sign out everywhere" }),
    ).toBeEnabled();
  });
});
