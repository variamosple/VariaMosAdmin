import { screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { itemAt } from "@/shared/tests/itemAt";
import { server } from "@/shared/tests/mocks/server";
import { renderPage } from "@/shared/tests/render";
import { UserListPage } from "./index";

const mockNavigate = vi.fn();

import type { ComponentType } from "react";
import { SYSTEM_ERROR_MESSAGE } from "@/shared/api/errorMessages";
import { lastOf } from "../../../../shared/tests/lastOf";
import type { User } from "../../domain/Entity/User";
import type { UsersFilter } from "../../domain/Entity/UsersFilter";

// Mock @variamosple/variamos-components to avoid ESM import errors
// The rights of the signed-in account, changed by the tests (FEB-04)
const rights = vi.hoisted(() => ({
  permissions: ["users::update", "users::delete"] as string[],
}));

vi.mock("@variamosple/variamos-components", async () => {
  const React = require("react") as typeof import("react");
  const { useState, useCallback } = React;
  return {
    withPageVisit: (component: ComponentType) => component,
    useSession: () => ({
      user: { id: "admin", permissions: rights.permissions },
    }),
    useRouter: () => ({
      navigate: mockNavigate,
    }),
    ResponseModel: class ResponseModel<T = undefined> {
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
    Paginator: () => <div data-testid="paginator">Paginator</div>,
    usePaginatedQuery: ({
      queryFunction,
      initialFilter,
    }: {
      queryFunction: (
        filter: UsersFilter,
      ) => Promise<{ data?: User[]; errorCode?: number; message?: string }>;
      initialFilter: UsersFilter;
    }) => {
      const [data, setData] = useState<User[]>([]);
      const [currentPage, setCurrentPage] = useState(1);
      const [totalPages, setTotalPages] = useState(1);
      const [isLoading, setIsLoading] = useState(false);
      // As the library since 0.14: the error of the latest answer
      const [error, setError] = useState<string | null>(null);

      const loadData = useCallback(
        async (filter: UsersFilter) => {
          setIsLoading(true);
          const response = await queryFunction(filter);
          setError(response.errorCode ? response.message || null : null);
          if (!response.errorCode) {
            setData(response.data ?? []);
            setTotalPages(1);
          }
          setIsLoading(false);
          return response;
        },
        [queryFunction],
      );

      const onPageChange = useCallback(
        (page: number) => {
          setCurrentPage(page);
          loadData({ ...initialFilter, page } as UsersFilter);
        },
        [loadData, initialFilter],
      );

      return {
        data,
        currentPage,
        loadData,
        isLoading,
        error,
        totalPages,
        onPageChange,
      };
    },
    useQuery: ({
      queryFunction,
      initialFilter,
    }: {
      queryFunction: (
        filter: UsersFilter,
      ) => Promise<{ data?: User[]; errorCode?: number; message?: string }>;
      initialFilter: UsersFilter;
    }) => {
      const [data, setData] = useState<User[]>([]);
      const [isLoading, setIsLoading] = useState(false);
      const [isLoaded, setIsLoaded] = useState(false);

      const loadData = useCallback(
        async (filter: UsersFilter) => {
          setIsLoading(true);
          const response = await queryFunction(filter);
          if (!response.errorCode) {
            setData(response.data ?? []);
            setIsLoaded(true);
          }
          setIsLoading(false);
          return response;
        },
        [queryFunction],
      );

      return {
        loadData,
        isLoading,
        data,
        filter: initialFilter,
        isLoaded,
      };
    },
  };
});

describe("UserListPage Integration", () => {
  beforeEach(() => {
    rights.permissions = ["users::update", "users::delete"];
    vi.clearAllMocks();

    server.use(
      http.get("*/v1/users", () => {
        return HttpResponse.json({
          data: [
            {
              id: "1",
              user: "admin_user",
              name: "Admin User",
              email: "admin@variamos.com",
              isEnabled: true,
              isDeleted: false,
              createdAt: "2026-07-20T22:00:00.000Z",
            },
            {
              id: "2",
              user: "normal_user",
              name: "Normal User",
              email: "user@variamos.com",
              isEnabled: false,
              isDeleted: false,
              createdAt: "2026-07-20T22:00:00.000Z",
            },
          ],
        });
      }),
      http.get("*/v1/users/:userId/roles/details", () => {
        return HttpResponse.json({
          data: [
            {
              id: 1,
              name: "Admin",
              permissions: [{ id: 10, name: "READ_PRIVILEGES" }],
            },
          ],
        });
      }),
      http.post("*/v1/users/:userId/recovery-link", () => {
        return HttpResponse.json({
          data: { recoveryUrl: "http://recovery-url-test" },
        });
      }),
      http.put("*/v1/users/:userId/disable", () => {
        return HttpResponse.json({ data: null });
      }),
      http.put("*/v1/users/:userId/enable", () => {
        return HttpResponse.json({ data: null });
      }),
      http.delete("*/v1/users/:userId", () => {
        return HttpResponse.json({ data: null });
      }),
    );
  });

  it("searches what the address says, and shows it in the field (UX-26)", async () => {
    const searches: (string | null)[] = [];
    server.use(
      http.get("*/v1/users", ({ request }) => {
        searches.push(new URL(request.url).searchParams.get("search"));
        return HttpResponse.json({ data: [] });
      }),
    );

    renderPage(<UserListPage />, { route: "/users?search=jane" });

    await waitFor(() => expect(searches).toEqual(["jane"]));
    expect(
      screen.getByPlaceholderText("Search by user name or email"),
    ).toHaveValue("jane");
  });

  it("renders page components correctly", async () => {
    renderPage(<UserListPage />, { route: "/users" });
    expect(screen.getByText("Users list")).toBeInTheDocument();

    // Wait for the MSW handlers to return users
    expect(await screen.findByText("Admin User")).toBeInTheDocument();
    expect(screen.getByText("Normal User")).toBeInTheDocument();
  });

  it("renders RecoveryLinkModal when reset link button is clicked and user generates link", async () => {
    const { user } = renderPage(<UserListPage />, { route: "/users" });
    expect(await screen.findByText("Admin User")).toBeInTheDocument();

    // Click Reset Password key icon for Admin User (first active user)
    const resetKeyButtons = screen.getAllByTitle(
      "Generate password reset link",
    );
    await user.click(itemAt(resetKeyButtons, 0));

    // Modal should show
    expect(screen.getByText("Generate Recovery Link")).toBeInTheDocument();

    // Click generate button
    const generateBtn = screen.getByRole("button", {
      name: "Generate Secure Link",
    });
    await user.click(generateBtn);

    // Wait for link generation to output the value
    expect(
      await screen.findByDisplayValue("http://recovery-url-test"),
    ).toBeInTheDocument();

    // Close modal
    const closeButtons = screen.getAllByRole("button", { name: "Close" });
    await user.click(lastOf(closeButtons));

    await waitFor(() => {
      expect(
        screen.queryByText("Generate Recovery Link"),
      ).not.toBeInTheDocument();
    });
  });

  it("renders and handles disable confirmation modal", async () => {
    const { user } = renderPage(<UserListPage />, { route: "/users" });
    expect(await screen.findByText("Admin User")).toBeInTheDocument();

    // Click disable button (Ban icon)
    const disableButtons = screen.getAllByTitle("Disable user");
    await user.click(itemAt(disableButtons, 0));

    const dialog = screen.getByRole("dialog", { name: "Disable user" });

    // Confirm with the action button
    await user.click(
      within(dialog).getByRole("button", { name: "Disable user" }),
    );

    // Verify modal closes
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("renders and handles enable confirmation modal", async () => {
    const { user } = renderPage(<UserListPage />, { route: "/users" });
    expect(await screen.findByText("Normal User")).toBeInTheDocument();

    // Click enable button (CheckCircle icon - only available on disabled users)
    const enableButtons = screen.getAllByTitle("Enable user");
    await user.click(itemAt(enableButtons, 0));

    const dialog = screen.getByRole("dialog", { name: "Enable user" });

    // Confirm with the action button
    await user.click(
      within(dialog).getByRole("button", { name: "Enable user" }),
    );

    // Verify modal closes
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("renders and handles delete confirmation modal", async () => {
    const { user } = renderPage(<UserListPage />, { route: "/users" });
    expect(await screen.findByText("Admin User")).toBeInTheDocument();

    // Click delete user button (Trash icon)
    const deleteButtons = screen.getAllByTitle("Delete user");
    await user.click(itemAt(deleteButtons, 0));

    const dialog = screen.getByRole("dialog", { name: "Delete user" });

    // Confirm with the action button
    await user.click(
      within(dialog).getByRole("button", { name: "Delete user" }),
    );

    // Verify modal closes
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("displays empty list when API returns no users", async () => {
    server.use(
      http.get("*/v1/users", () => {
        return HttpResponse.json({ data: [] });
      }),
    );

    renderPage(<UserListPage />, { route: "/users" });
    expect(screen.getByText("Users list")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.queryByText("Admin User")).not.toBeInTheDocument();
    });
    expect(screen.queryByText("Normal User")).not.toBeInTheDocument();
  });

  it("shows a failed load of the users in the table", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(
      http.get("*/v1/users", () => {
        return HttpResponse.json(
          { errorCode: 500, message: "Network/communication error." },
          { status: 500 },
        );
      }),
    );

    renderPage(<UserListPage />, { route: "/users" });
    // In the table, with Retry, and not repeated in a toast (UX-23)
    const table = await screen.findByRole("table");
    expect(
      await within(table).findByText(SYSTEM_ERROR_MESSAGE),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("button", { name: "Retry" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(SYSTEM_ERROR_MESSAGE)).toHaveLength(1);
    consoleSpy.mockRestore();
  });

  // FEB-04: the server refuses these actions to a read-only account
  it("offers no change to an account that may only read", async () => {
    rights.permissions = ["users::query"];
    renderPage(<UserListPage />);

    expect(await screen.findByText("Admin User")).toBeInTheDocument();
    expect(
      screen.queryByTitle("Generate password reset link"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTitle("Disable user")).not.toBeInTheDocument();
    expect(screen.queryByTitle("Enable user")).not.toBeInTheDocument();
    expect(screen.queryByTitle("Delete user")).not.toBeInTheDocument();
    expect(screen.getAllByTitle("See user details").length).toBeGreaterThan(0);
  });
});
