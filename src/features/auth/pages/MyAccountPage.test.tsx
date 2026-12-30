import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { useSession } from "@variamosple/variamos-components";
import { HttpResponse, http } from "msw";
import { MemoryRouter } from "react-router-dom";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { server } from "@/shared/tests/mocks/server";
import { renderWithQuery as render } from "@/shared/tests/queryTestUtils";
import { MyAccountPage } from "./MyAccountPage";

const pushToast = vi.fn();
vi.mock("@/shared/context/ToastContext", () => ({
  useToast: () => ({ pushToast, removeToast: vi.fn() }),
}));

const apiTarget = (path: string) => {
  const base = AppConfig.ADMIN_API_URL || "";
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
};

// Mock sub-components
vi.mock("../components/PasswordUpdateForm", async () => ({
  PasswordUpdateForm: ({
    showModal,
    onClose,
    onUpdatePasswordSubmit,
    isLoading,
  }: {
    showModal: boolean;
    onClose: () => void;
    onUpdatePasswordSubmit: (data: {
      currentPassword: string;
      newPassword: string;
    }) => Promise<
      import("@variamosple/variamos-components").ResponseModel<void>
    >;
    isLoading: boolean;
  }) => {
    if (!showModal) return null;
    return (
      <div data-testid="password-update-form">
        <span>Loading: {isLoading ? "Yes" : "No"}</span>
        <button
          type="button"
          onClick={() =>
            onUpdatePasswordSubmit({
              currentPassword: "123",
              newPassword: "456",
            })
          }
        >
          Submit Password Update
        </button>
        <button type="button" onClick={onClose}>
          Close Password Modal
        </button>
      </div>
    );
  },
}));

vi.mock(
  "@/features/auth/components/UserInformationUpdateFormModal",
  async () => ({
    PersonalInformationUpdateForModal: ({
      showModal,
      onClose,
      onUpdatePersonalInformationSubmit,
      defaultValue,
      isLoading,
    }: {
      showModal: boolean;
      onClose: () => void;
      onUpdatePersonalInformationSubmit: (data: {
        countryCode: string;
      }) => Promise<
        import("@variamosple/variamos-components").ResponseModel<void>
      >;
      defaultValue?: { countryCode?: string };
      isLoading: boolean;
    }) => {
      if (!showModal) return null;
      return (
        <div data-testid="info-update-form">
          <span>Loading: {isLoading ? "Yes" : "No"}</span>
          <span>Country: {defaultValue?.countryCode}</span>
          <button
            type="button"
            onClick={() =>
              onUpdatePersonalInformationSubmit({ countryCode: "FR" })
            }
          >
            Submit Info Update
          </button>
          <button type="button" onClick={onClose}>
            Close Info Modal
          </button>
        </div>
      );
    },
  }),
);

describe("MyAccountPage Component", () => {
  const mockUser = {
    id: "1",
    name: "John Doe",
    user: "johndoe",
    email: "john@example.com",
    countryCode: "US",
    countryName: "United States",
    isEnabled: true,
    isDeleted: false,
    createdAt: "2026-07-20T22:00:00.000Z",
  };

  beforeEach(() => {
    pushToast.mockClear();
    vi.mocked(useSession).mockReturnValue({
      user: {
        id: "1",
        permissions: ["my-account::query", "my-account::update"],
      },
    } as never);
    server.use(
      http.get(apiTarget("/auth/my-account"), () => {
        return HttpResponse.json({ data: mockUser });
      }),
      http.put(apiTarget("/auth/my-account/information"), () => {
        return HttpResponse.json({ errorCode: null });
      }),
      http.put(apiTarget("/auth/password-update"), () => {
        return HttpResponse.json({ errorCode: null });
      }),
    );
  });

  it("renders loader initially then queries user account info", async () => {
    // Create a promise we control to inspect loading state
    let resolvePromise!: () => void;
    const promise = new Promise<void>((resolve) => {
      resolvePromise = resolve;
    });

    server.use(
      http.get(apiTarget("/auth/my-account"), async () => {
        await promise;
        return HttpResponse.json({ data: mockUser });
      }),
    );

    render(<MyAccountPage />);

    expect(screen.getByTestId("loading-spinner")).toBeInTheDocument(); // Loader Spinner

    resolvePromise();

    await screen.findByText("My account");
    expect(screen.getByText("John Doe")).toBeInTheDocument();
    expect(screen.getByText("johndoe")).toBeInTheDocument();
    expect(screen.getByText("john@example.com")).toBeInTheDocument();
    expect(screen.getByText("United States")).toBeInTheDocument();
  });

  it("handles password update form submission successfully", async () => {
    let updatePasswordPayload: {
      currentPassword?: string;
      newPassword?: string;
    } | null = null;
    server.use(
      http.put(apiTarget("/auth/password-update"), async ({ request }) => {
        updatePasswordPayload = (await request.json()) as {
          currentPassword?: string;
          newPassword?: string;
        };
        return HttpResponse.json({ errorCode: null });
      }),
    );

    render(<MyAccountPage />);

    await screen.findByText("My account");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /update/i }));
    expect(screen.getByTestId("password-update-form")).toBeInTheDocument();

    await user.click(screen.getByText("Submit Password Update"));

    await waitFor(() => {
      expect(updatePasswordPayload).toEqual({
        currentPassword: "123",
        newPassword: "456",
      });
    });
    expect(
      screen.queryByTestId("password-update-form"),
    ).not.toBeInTheDocument();
    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Password updated",
        variant: "success",
      }),
    );
  });

  it("keeps the password modal open, without a toast, when the update is refused", async () => {
    server.use(
      http.put(apiTarget("/auth/password-update"), () =>
        HttpResponse.json(
          { errorCode: 400, message: "Current password is incorrect" },
          { status: 400 },
        ),
      ),
    );

    render(<MyAccountPage />);
    await screen.findByText("My account");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /update/i }));
    await user.click(screen.getByText("Submit Password Update"));

    await waitFor(() => {
      expect(screen.getByText("Loading: No")).toBeInTheDocument();
    });
    expect(screen.getByTestId("password-update-form")).toBeInTheDocument();
    expect(pushToast).not.toHaveBeenCalled();
  });

  it("handles personal information update submission successfully", async () => {
    let updatePersonalInformationPayload: { countryCode?: string } | null =
      null;
    let getMyAccountCalledCount = 0;
    server.use(
      http.get(apiTarget("/auth/my-account"), () => {
        getMyAccountCalledCount++;
        return HttpResponse.json({ data: mockUser });
      }),
      http.put(
        apiTarget("/auth/my-account/information"),
        async ({ request }) => {
          updatePersonalInformationPayload = (await request.json()) as {
            countryCode?: string;
          };
          return HttpResponse.json({ errorCode: null });
        },
      ),
    );

    render(<MyAccountPage />);

    await screen.findByText("My account");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /edit information/i }));
    expect(screen.getByTestId("info-update-form")).toBeInTheDocument();
    expect(screen.getByText("Country: US")).toBeInTheDocument();

    await user.click(screen.getByText("Submit Info Update"));

    await waitFor(() => {
      expect(updatePersonalInformationPayload).toEqual({ countryCode: "FR" });
    });
    expect(screen.queryByTestId("info-update-form")).not.toBeInTheDocument();
    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Information updated",
        variant: "success",
      }),
    );
    await waitFor(() => {
      expect(getMyAccountCalledCount).toBe(2); // Initial query + query after update
    });
  });

  // FRS-19: read again after "Edit information", the page stays mounted;
  // the loading page unmounted the time zone and its unsaved choice
  it("reads the account again without unmounting the page", async () => {
    let reads = 0;
    server.use(
      http.get(apiTarget("/auth/my-account"), () => {
        reads++;
        return HttpResponse.json({ data: mockUser });
      }),
    );
    render(<MyAccountPage />);
    const heading = await screen.findByRole("heading", { name: "My account" });

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /edit information/i }));
    await user.click(screen.getByText("Submit Info Update"));
    await waitFor(() => expect(reads).toBe(2));

    expect(heading.isConnected).toBe(true);
    expect(screen.getByRole("heading", { name: "My account" })).toBe(heading);
  });

  it("keeps the account shown when it cannot be read again", async () => {
    let reads = 0;
    server.use(
      http.get(apiTarget("/auth/my-account"), () => {
        reads++;
        return reads === 1
          ? HttpResponse.json({ data: mockUser })
          : HttpResponse.json({ errorCode: "SYSTEM_ERROR" }, { status: 500 });
      }),
    );
    render(<MyAccountPage />);
    await screen.findByText("John Doe");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /edit information/i }));
    await user.click(screen.getByText("Submit Info Update"));

    expect(
      await screen.findByRole("button", { name: "Retry" }),
    ).toBeInTheDocument();
    expect(screen.getByText("John Doe")).toBeInTheDocument();
  });

  it("closes modals on cancel/close click", async () => {
    render(<MyAccountPage />);

    await screen.findByText("My account");

    const user = userEvent.setup();
    // Test password modal close
    await user.click(screen.getByRole("button", { name: /update/i }));
    await user.click(screen.getByText("Close Password Modal"));
    expect(
      screen.queryByTestId("password-update-form"),
    ).not.toBeInTheDocument();

    // Test info modal close
    await user.click(screen.getByRole("button", { name: /edit information/i }));
    await user.click(screen.getByText("Close Info Modal"));
    expect(screen.queryByTestId("info-update-form")).not.toBeInTheDocument();
  });

  it("shows a failed read with Retry instead of empty fields (UX-24)", async () => {
    let calls = 0;
    server.use(
      http.get(apiTarget("/auth/my-account"), () => {
        calls++;
        return calls === 1
          ? HttpResponse.json({ errorCode: "SYSTEM_ERROR" }, { status: 500 })
          : HttpResponse.json({ data: mockUser });
      }),
    );
    render(<MyAccountPage />);

    const retry = await screen.findByRole("button", { name: "Retry" });
    expect(screen.queryByText("Edit information")).not.toBeInTheDocument();

    await userEvent.click(retry);

    expect(await screen.findByText("John Doe")).toBeInTheDocument();
  });

  // FRS-13: every change of the account needs my-account::update
  it("shows the account without any change to an account that may only read it", async () => {
    vi.mocked(useSession).mockReturnValue({
      user: { id: "1", permissions: ["my-account::query"] },
    } as never);
    render(<MyAccountPage />);

    expect(await screen.findByText("John Doe")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Edit information" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Update" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Change" }),
    ).not.toBeInTheDocument();
  });

  // EV-162: an account created through Google has no password to change
  describe("an account without a password", () => {
    beforeEach(() => {
      server.use(
        http.get(apiTarget("/auth/my-account"), () =>
          HttpResponse.json({ data: { ...mockUser, hasPassword: false } }),
        ),
      );
    });

    it("offers to set one with the reset link, not to change it", async () => {
      render(
        <MemoryRouter>
          <MyAccountPage />
        </MemoryRouter>,
      );

      expect(
        await screen.findByText("none, you sign in with Google"),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Update" }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Set a password" }),
      ).toHaveAttribute("href", "/forgot-password");
      // The time zone stays editable
      expect(
        screen.getByRole("button", { name: "Change" }),
      ).toBeInTheDocument();
    });

    it("offers nothing to a session that may only read the account", async () => {
      vi.mocked(useSession).mockReturnValue({
        user: { id: "1", permissions: ["my-account::query"] },
      } as never);
      render(
        <MemoryRouter>
          <MyAccountPage />
        </MemoryRouter>,
      );

      expect(
        await screen.findByText("none, you sign in with Google"),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: "Set a password" }),
      ).not.toBeInTheDocument();
    });
  });

  it("offers the change when the account says it has a password", async () => {
    server.use(
      http.get(apiTarget("/auth/my-account"), () =>
        HttpResponse.json({ data: { ...mockUser, hasPassword: true } }),
      ),
    );
    render(<MyAccountPage />);

    expect(
      await screen.findByRole("button", { name: "Update" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("none, you sign in with Google"),
    ).not.toBeInTheDocument();
  });

  // FRS-13: a guest has no account to read; the server would refuse it
  it("tells a session without an account where to sign in, and reads nothing", async () => {
    let reads = 0;
    server.use(
      http.get(apiTarget("/auth/my-account"), () => {
        reads += 1;
        return HttpResponse.json({ data: mockUser });
      }),
    );
    vi.mocked(useSession).mockReturnValue({
      user: { id: "guest", permissions: ["languages::query"] },
    } as never);
    render(
      <MemoryRouter>
        <MyAccountPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/lacks my-account::query/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "sign in" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(screen.getByRole("link", { name: "create one" })).toHaveAttribute(
      "href",
      "/sign-up",
    );
    expect(reads).toBe(0);
  });

  // EV-163: only a session that may change its account may end them all
  it("offers to sign out everywhere with my-account::update", async () => {
    render(<MyAccountPage />);
    expect(
      await screen.findByRole("button", { name: "Sign out everywhere" }),
    ).toBeInTheDocument();
  });

  it("hides sign out everywhere from a session that may not update", async () => {
    vi.mocked(useSession).mockReturnValue({
      user: { id: "1", permissions: ["my-account::query"] },
    } as never);
    render(<MyAccountPage />);

    await screen.findByText("John Doe");
    expect(
      screen.queryByRole("button", { name: "Sign out everywhere" }),
    ).not.toBeInTheDocument();
  });

  it("hides sign out everywhere from a guest", () => {
    vi.mocked(useSession).mockReturnValue({
      user: { id: "guest", permissions: [] },
    } as never);
    // The page then only says it may not read an account, with links
    render(
      <MemoryRouter>
        <MyAccountPage />
      </MemoryRouter>,
    );

    expect(
      screen.queryByRole("button", { name: "Sign out everywhere" }),
    ).not.toBeInTheDocument();
  });
});
