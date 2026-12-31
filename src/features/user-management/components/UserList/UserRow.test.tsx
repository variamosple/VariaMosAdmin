import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { HttpResponse, http } from "msw";
import type { User } from "@/features/user-management/domain/Entity/User";
import { SYSTEM_ERROR_MESSAGE } from "@/shared/api/errorMessages";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { server } from "@/shared/tests/mocks/server";
import { renderWithQuery as render } from "@/shared/tests/queryTestUtils";
import { UserRowComponent } from "./UserRow";

const mockNavigate = vi.fn();

vi.mock("@variamosple/variamos-components", async () => ({
  useRouter: () => ({
    navigate: mockNavigate,
  }),
  ResponseModel: class ResponseModel<T = undefined> {
    errorCode?: number;
    message?: string;
    data?: T;
    type: string;
    constructor(type = "success") {
      this.type = type;
    }
    withError(code: number, msg: string) {
      this.errorCode = code;
      this.message = msg;
      return this;
    }
  },
}));

const apiTarget = (path: string) => {
  const base = AppConfig.ADMIN_API_URL || "";
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
};

describe("UserRowComponent", () => {
  const mockOnUserResetLink = vi.fn();
  const mockOnUserDisable = vi.fn();
  const mockOnUserEnable = vi.fn();
  const mockOnUserDelete = vi.fn();

  const mockUserActive: User = {
    id: "1",
    user: "john_doe",
    name: "John Doe",
    email: "john@example.com",
    isEnabled: true,
    isDeleted: false,
    createdAt: new Date("2026-07-17T12:00:00Z"),
    lastLogin: new Date("2026-07-17T14:00:00Z"),
  };

  const defaultProps = {
    onUserResetLink: mockOnUserResetLink,
    onUserDisable: mockOnUserDisable,
    onUserEnable: mockOnUserEnable,
    onUserDelete: mockOnUserDelete,
  };

  beforeEach(() => {
    vi.clearAllMocks();

    server.use(
      http.get(apiTarget("/v1/users/:userId/roles/details"), () =>
        HttpResponse.json({
          data: [
            {
              id: 10,
              name: "Admin Role",
              permissions: [{ id: 101, name: "ALL_PRIVILEGES" }],
            },
          ],
        }),
      ),
    );
  });

  it("should render active user details correctly", () => {
    render(
      <table>
        <tbody>
          <UserRowComponent {...defaultProps} user={mockUserActive} />
        </tbody>
      </table>,
    );

    expect(screen.getByText("john_doe")).toBeInTheDocument();
    expect(screen.getByText("John Doe")).toBeInTheDocument();
    expect(screen.getByText("john@example.com")).toBeInTheDocument();
    expect(screen.getByText("active")).toBeInTheDocument();
  });

  it("flags an address that is not well formed, and only that one", () => {
    const { rerender } = render(
      <table>
        <tbody>
          <UserRowComponent
            {...defaultProps}
            user={{
              ...mockUserActive,
              email: "old-address",
              emailValid: false,
            }}
          />
        </tbody>
      </table>,
    );

    expect(screen.getByText("old-address")).toBeInTheDocument();
    expect(screen.getByText("Address not well formed")).toBeInTheDocument();

    rerender(
      <table>
        <tbody>
          <UserRowComponent {...defaultProps} user={mockUserActive} />
        </tbody>
      </table>,
    );
    expect(
      screen.queryByText("Address not well formed"),
    ).not.toBeInTheDocument();
  });

  it("should navigate to details page when search button is clicked", async () => {
    const user = userEvent.setup();
    render(
      <table>
        <tbody>
          <UserRowComponent {...defaultProps} user={mockUserActive} />
        </tbody>
      </table>,
    );

    const searchBtn = screen.getByTitle("See user details");
    await user.click(searchBtn);

    expect(mockNavigate).toHaveBeenCalledWith("/users/1");
  });

  it("should toggle roles accordion details when clicking toggle permissions button", async () => {
    const user = userEvent.setup();
    render(
      <table>
        <tbody>
          <UserRowComponent {...defaultProps} user={mockUserActive} />
        </tbody>
      </table>,
    );

    const toggleBtn = screen.getByTitle("Show/Hide permissions");
    expect(screen.queryByText("Role: Admin Role")).not.toBeInTheDocument();

    await user.click(toggleBtn);
    expect(await screen.findByText("Role: Admin Role")).toBeInTheDocument();
    expect(screen.getByText("ALL_PRIVILEGES")).toBeInTheDocument();

    await user.click(toggleBtn);
    expect(screen.queryByText("Role: Admin Role")).not.toBeInTheDocument();
  });

  it("flags in the accordion a role name stored outside the rule", async () => {
    const user = userEvent.setup();
    server.use(
      http.get(apiTarget("/v1/users/:userId/roles/details"), () =>
        HttpResponse.json({
          data: [
            { id: 10, name: "Admin", nameValid: true, permissions: [] },
            { id: 17, name: "Student_x", nameValid: false, permissions: [] },
          ],
        }),
      ),
    );
    render(
      <table>
        <tbody>
          <UserRowComponent {...defaultProps} user={mockUserActive} />
        </tbody>
      </table>,
    );

    await user.click(screen.getByTitle("Show/Hide permissions"));

    expect(
      await screen.findByRole("button", {
        name: "Role: Student_x Name outside the rule",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Role: Admin" }),
    ).toHaveTextContent(/^Role: Admin$/);
    expect(screen.getAllByText("Name outside the rule")).toHaveLength(1);
  });

  it("should render deleted user details correctly and hide action buttons", () => {
    const mockUserDeleted: User = {
      ...mockUserActive,
      isDeleted: true,
    };
    render(
      <table>
        <tbody>
          <UserRowComponent {...defaultProps} user={mockUserDeleted} />
        </tbody>
      </table>,
    );

    expect(screen.getByText("deleted")).toBeInTheDocument();
    expect(
      screen.queryByTitle("Generate password reset link"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTitle("Disable user")).not.toBeInTheDocument();
    expect(screen.queryByTitle("Enable user")).not.toBeInTheDocument();
    expect(screen.queryByTitle("Delete user")).not.toBeInTheDocument();
  });

  it("should show Spinner while loading roles when details are toggled open", async () => {
    const user = userEvent.setup();
    server.use(
      http.get(
        apiTarget("/v1/users/:userId/roles/details"),
        () => new Promise(() => {}),
      ),
    );

    render(
      <table>
        <tbody>
          <UserRowComponent {...defaultProps} user={mockUserActive} />
        </tbody>
      </table>,
    );

    await user.click(screen.getByTitle("Show/Hide permissions"));

    const spinner = await screen.findAllByTestId("loading-spinner");
    expect(spinner).not.toHaveLength(0);
  });

  it("should render 'No roles found' when user has no roles", async () => {
    const user = userEvent.setup();
    server.use(
      http.get(apiTarget("/v1/users/:userId/roles/details"), () =>
        HttpResponse.json({ data: [] }),
      ),
    );

    render(
      <table>
        <tbody>
          <UserRowComponent {...defaultProps} user={mockUserActive} />
        </tbody>
      </table>,
    );

    await user.click(screen.getByTitle("Show/Hide permissions"));

    expect(await screen.findByText("No roles found")).toBeInTheDocument();
  });

  it("loads the roles of the account when its details open", async () => {
    const user = userEvent.setup();
    const requested: string[] = [];
    server.use(
      http.get(apiTarget("/v1/users/:userId/roles/details"), ({ params }) => {
        requested.push(String(params.userId));
        return HttpResponse.json({ data: [] });
      }),
    );

    render(
      <table>
        <tbody>
          <UserRowComponent {...defaultProps} user={mockUserActive} />
        </tbody>
      </table>,
    );

    expect(requested).toEqual([]);
    await user.click(screen.getByTitle("Show/Hide permissions"));

    expect(await screen.findByText("No roles found")).toBeInTheDocument();
    expect(requested).toEqual([mockUserActive.id]);
  });

  it("shows a failed read of the roles with Retry, not 'No roles found'", async () => {
    const user = userEvent.setup();
    let calls = 0;
    server.use(
      http.get(apiTarget("/v1/users/:userId/roles/details"), () => {
        calls += 1;
        if (calls === 1) {
          return HttpResponse.json(
            { errorCode: 500, message: "The roles could not be read." },
            { status: 500 },
          );
        }
        return HttpResponse.json({
          data: [{ id: 10, name: "Admin Role", permissions: [] }],
        });
      }),
    );

    render(
      <table>
        <tbody>
          <UserRowComponent {...defaultProps} user={mockUserActive} />
        </tbody>
      </table>,
    );
    await user.click(screen.getByTitle("Show/Hide permissions"));

    expect(await screen.findByText(SYSTEM_ERROR_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByText("No roles found")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Role: Admin Role")).toBeInTheDocument();
    expect(calls).toBe(2);
  });
});
