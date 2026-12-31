import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { useRouter } from "@variamosple/variamos-components";
import { HttpResponse, http } from "msw";
import type { ComponentType } from "react";
import { useParams } from "react-router-dom";
import type { Role } from "@/features/role-management/domain/Entity/Role";
import type { User } from "@/features/user-management/domain/Entity/User";
import type { UserRole } from "@/features/user-management/domain/Entity/UserRole";
import { usePagedList } from "@/shared/hooks/usePagedList";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { server } from "@/shared/tests/mocks/server";
import { renderWithQuery as render } from "@/shared/tests/queryTestUtils";
import { UserDetailsPage } from "./UserDetails";

vi.mock("@/shared/hooks/usePagedList", () => ({
  usePagedList: vi.fn(),
}));

// Mock router-related hooks & components
vi.mock("react-router-dom", async () => ({
  useParams: vi.fn(),
}));

const mockPushToast = vi.fn();
const mockRemoveToast = vi.fn();
vi.mock("@/shared/context/ToastContext", async () => ({
  useToast: () => ({
    pushToast: mockPushToast,
    removeToast: mockRemoveToast,
  }),
}));

// Mock @variamosple/variamos-components completely
// The rights of the signed-in account, changed by the tests (FEB-04)
const rights = vi.hoisted(() => ({
  permissions: ["users::query", "roles::assign"] as string[],
}));

vi.mock("@variamosple/variamos-components", async () => {
  return {
    withPageVisit: (component: ComponentType) => component,
    useSession: () => ({
      user: { id: "admin", permissions: rights.permissions },
    }),
    useRouter: vi.fn(),
    ResponseModel: class ResponseModel<T = undefined> {
      errorCode?: number | null;
      message?: string;
      data?: T;
      constructor(code?: number | null, msg?: string) {
        this.errorCode = code;
        this.message = msg;
      }
    },
  };
});

// Mock react-bootstrap components
vi.mock("react-bootstrap", async (importOriginal) => {
  const original = await importOriginal<typeof import("react-bootstrap")>();
  return {
    ...original,
    Spinner: (props: { animation?: string; variant?: string }) => (
      <div data-testid="spinner" {...props} />
    ),
  };
});

// Mock sub-components
vi.mock("@/features/user-management/components/UserDetails", async () => ({
  UserDetails: ({ user }: { user?: User }) => (
    <div data-testid="user-details">User: {user?.name}</div>
  ),
}));

vi.mock(
  "@/features/user-management/components/AccountMfaSection",
  async () => ({
    AccountMfaSection: ({ userId }: { userId: string }) => (
      <div data-testid="account-mfa">MFA of {userId}</div>
    ),
  }),
);

vi.mock("../components/UserRoleForm", async () => ({
  UserRoleForm: ({
    onUserRoleSubmit,
    isLoading,
  }: {
    onUserRoleSubmit: (role: UserRole) => void;
    isLoading: boolean;
  }) => (
    <div data-testid="user-role-form">
      <span>Role Form (Loading: {isLoading ? "true" : "false"})</span>
      <button
        type="button"
        onClick={() => {
          interface MockUserRoleShape {
            userId: string;
            roleId: string | number;
          }
          const payload = { userId: "user-123", roleId: "admin-role" };
          onUserRoleSubmit(payload as MockUserRoleShape as UserRole);
        }}
      >
        Assign Role
      </button>
    </div>
  ),
}));

vi.mock("../components/UserRoleList", async () => ({
  UserRoleList: ({
    items,
    onRoleDelete,
  }: {
    items?: Role[];
    onRoleDelete?: (role: Role) => void;
  }) => (
    <div data-testid="user-role-list">
      {items?.map((item) => (
        <div key={item.id} data-testid={`role-row-${item.id}`}>
          {item.name}
          {onRoleDelete ? (
            <button type="button" onClick={() => onRoleDelete(item)}>
              Delete {item.name}
            </button>
          ) : null}
        </div>
      ))}
    </div>
  ),
}));

vi.mock("@/shared/components/ConfirmationModal", async () => {
  return {
    __esModule: true,
    default: ({
      show,
      message,
      onConfirm,
      onCancel,
    }: {
      show: boolean;
      message: string;
      onConfirm: () => void;
      onCancel: () => void;
    }) => {
      if (!show) return null;
      return (
        <div data-testid="confirmation-modal">
          <span>{message}</span>
          <button type="button" onClick={onConfirm}>
            Confirm Action
          </button>
          <button type="button" onClick={onCancel}>
            Cancel Action
          </button>
        </div>
      );
    },
  };
});

const apiTarget = (path: string) => {
  const base = AppConfig.ADMIN_API_URL || "";
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
};

describe("UserDetailsPage Component", () => {
  const usePaginatedQueryMock = usePagedList as import("vitest").Mock;
  const useRouterMock = useRouter as import("vitest").Mock;
  const useParamsMock = useParams as import("vitest").Mock;

  const mockNavigate = vi.fn();
  const mockLoadUserRoles = vi.fn();
  const mockOnUserRolesPageChange = vi.fn();

  const basePaginatedState = {
    data: [{ id: "role-1", name: "Administrator" }],
    currentPage: 1,
    loadData: mockLoadUserRoles,
    totalItems: 1,
    totalPages: 1,
    isLoading: false,
    error: null,
    filter: {} as never,
    onPageChange: mockOnUserRolesPageChange,
    dataUpdatedAt: 0,
    isRefetchError: false,
    listState: {
      isLoading: false,
      error: null,
      onRetry: vi.fn(),
      isFiltered: false,
    },
  };

  let resolveUserPromise: (value: Response) => void;
  let delayUserQuery = false;
  let createUserRoleCalled = 0;
  let deleteUserRoleCalled = 0;
  let createUserRolePayload: UserRole | null = null;
  let deleteUserRoleParams: Record<string, string | readonly string[]> | null =
    null;

  beforeEach(() => {
    vi.clearAllMocks();
    rights.permissions = ["users::query", "roles::assign"];
    delayUserQuery = false;
    createUserRoleCalled = 0;
    deleteUserRoleCalled = 0;
    createUserRolePayload = null;
    deleteUserRoleParams = null;

    useParamsMock.mockReturnValue({ userId: "user-123" });
    useRouterMock.mockReturnValue({ navigate: mockNavigate });
    usePaginatedQueryMock.mockReturnValue(basePaginatedState);

    server.use(
      http.get(apiTarget("/v1/users/:userId"), () => {
        if (delayUserQuery) {
          return new Promise((resolve) => {
            resolveUserPromise = resolve;
          });
        }
        return HttpResponse.json({
          data: {
            id: "user-123",
            user: "john",
            name: "John Doe",
            email: "john@doe.com",
            isEnabled: true,
            isDeleted: false,
            createdAt: "2026-07-20T22:00:00.000Z",
          },
        });
      }),
      http.post(apiTarget("/v1/users/:userId/roles"), async ({ request }) => {
        createUserRoleCalled++;
        createUserRolePayload = (await request.json()) as UserRole;
        return HttpResponse.json({
          data: { userId: "user-123", roleId: 1 },
        });
      }),
      http.delete(
        apiTarget("/v1/users/:userId/roles/:roleId"),
        ({ params }) => {
          deleteUserRoleCalled++;
          deleteUserRoleParams = params as Record<
            string,
            string | readonly string[]
          >;
          return HttpResponse.json({ errorCode: null });
        },
      ),
    );
  });

  it("renders loader initially if details are loading", async () => {
    delayUserQuery = true;
    render(<UserDetailsPage />);
    expect(await screen.findByTestId("spinner")).toBeInTheDocument();

    // Clean up
    await act(async () => {
      resolveUserPromise(
        HttpResponse.json({
          data: {
            id: "user-123",
            user: "john",
            name: "John Doe",
            email: "john@doe.com",
            isEnabled: true,
            isDeleted: false,
            createdAt: "2026-07-20T22:00:00.000Z",
          },
        }),
      );
    });
  });

  it("renders user information and role components correctly", async () => {
    render(<UserDetailsPage />);

    await waitFor(() => {
      expect(screen.getByTestId("user-details")).toHaveTextContent(
        "User: John Doe",
      );
    });

    expect(screen.getByTestId("user-role-form")).toBeInTheDocument();
    expect(screen.getByTestId("user-role-list")).toBeInTheDocument();
    expect(screen.getByTestId("role-row-role-1")).toHaveTextContent(
      "Administrator",
    );
    // The browser tab names the user once it is read (UX-35); the title is
    // set by an effect, which runs after the text is on screen
    await waitFor(() => {
      expect(document.title).toBe("User John Doe — VariaMos");
    });
  });

  it("reads the roles once, though every load gives a new filter (FEB-12)", async () => {
    usePaginatedQueryMock.mockImplementation(() => ({
      ...basePaginatedState,
      filter: {},
    }));
    render(<UserDetailsPage />);

    await waitFor(() => {
      expect(screen.getByTestId("user-details")).toHaveTextContent(
        "User: John Doe",
      );
    });
    expect(mockLoadUserRoles).toHaveBeenCalledOnce();
    expect(mockLoadUserRoles).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user-123", pageNumber: 1 }),
    );
  });

  // FEB-04: roles are given and taken with roles::assign, which the server
  // asks for, not with users::update
  it("shows the roles without changing them to an account that may only read", async () => {
    rights.permissions = ["users::query", "users::update"];
    render(<UserDetailsPage />);

    expect(await screen.findByTestId("role-row-role-1")).toHaveTextContent(
      "Administrator",
    );
    expect(screen.queryByTestId("user-role-form")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Delete Administrator" }),
    ).not.toBeInTheDocument();
  });

  it("handles back to user list click", async () => {
    const user = userEvent.setup();
    render(<UserDetailsPage />);

    const backBtn = await screen.findByRole("button", {
      name: /back to user list/i,
    });
    await user.click(backBtn);
    expect(mockNavigate).toHaveBeenCalledWith("/users");
  });

  it("handles role assignment successfully", async () => {
    const user = userEvent.setup();
    render(<UserDetailsPage />);

    await waitFor(() => {
      expect(screen.getByTestId("user-details")).toBeInTheDocument();
    });

    const assignBtn = screen.getByRole("button", { name: /assign role/i });
    await user.click(assignBtn);

    // An assignment is announced as such, not as a deletion (UX-37)
    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Role assignment",
        message: "Assigning role...",
      }),
    );
    await waitFor(() => {
      expect(createUserRoleCalled).toBe(1);
    });
    expect(createUserRolePayload).toEqual({
      roleId: "admin-role",
      userId: "user-123",
    });
    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Role assignment", variant: "success" }),
    );
  });

  it("handles role deletion confirmation & perform deletion", async () => {
    const user = userEvent.setup();
    render(<UserDetailsPage />);

    await waitFor(() => {
      expect(screen.getByTestId("role-row-role-1")).toBeInTheDocument();
    });

    const deleteBtn = screen.getByRole("button", {
      name: /delete administrator/i,
    });
    await user.click(deleteBtn);

    expect(screen.getByTestId("confirmation-modal")).toBeInTheDocument();
    expect(
      screen.getByText(/^Remove the role "Administrator" from /),
    ).toBeInTheDocument();

    const confirmBtn = screen.getByRole("button", { name: /confirm action/i });
    await user.click(confirmBtn);

    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Role removal" }),
    );
    await waitFor(() => {
      expect(deleteUserRoleCalled).toBe(1);
    });
    expect(deleteUserRoleParams).toEqual(
      expect.objectContaining({ userId: "user-123", roleId: "role-1" }),
    );
    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Role removal", variant: "success" }),
    );
    expect(mockOnUserRolesPageChange).toHaveBeenCalledWith(1);
  });

  it("says the user does not exist instead of an empty page (UX-24)", async () => {
    server.use(
      http.get(apiTarget("/v1/users/:userId"), () =>
        HttpResponse.json(
          { errorCode: "ENTITY_NOT_FOUND", message: "User not found" },
          { status: 404 },
        ),
      ),
    );
    render(<UserDetailsPage />);

    expect(
      await screen.findByText("This user does not exist, or it was deleted."),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("user-role-form")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Retry" }),
    ).not.toBeInTheDocument();
  });

  it("offers Retry when the user could not be read", async () => {
    let calls = 0;
    server.use(
      http.get(apiTarget("/v1/users/:userId"), () => {
        calls++;
        return calls === 1
          ? HttpResponse.json({ errorCode: "SYSTEM_ERROR" }, { status: 500 })
          : HttpResponse.json({
              data: {
                id: "user-123",
                user: "john",
                name: "John Doe",
                email: "john@doe.com",
                isEnabled: true,
                isDeleted: false,
                createdAt: "2026-07-20T22:00:00.000Z",
              },
            });
      }),
    );
    render(<UserDetailsPage />);

    await userEvent.click(await screen.findByRole("button", { name: "Retry" }));

    expect(await screen.findByTestId("user-details")).toHaveTextContent(
      "User: John Doe",
    );
    expect(
      screen.queryByRole("button", { name: "Retry" }),
    ).not.toBeInTheDocument();
  });
});
