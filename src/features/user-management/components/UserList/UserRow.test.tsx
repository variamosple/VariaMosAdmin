import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { useQuery } from "@variamosple/variamos-components";
import { HttpResponse, http } from "msw";
import type { User } from "@/features/user-management/domain/Entity/User";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { server } from "@/shared/tests/mocks/server";
import { UserRowComponent } from "./UserRow";

// Mock router and query hooks from variamos-components
const mockNavigate = vi.fn();
const mockLoadData = vi.fn();

vi.mock("@variamosple/variamos-components", async () => {
  return {
    useRouter: () => ({
      navigate: mockNavigate,
    }),
    useQuery: vi.fn(),
  };
});

const apiTarget = (path: string) => {
  const base = AppConfig.ADMIN_API_URL || "";
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
};

describe("UserRowComponent", () => {
  const useQueryMock = useQuery as import("vitest").Mock;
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

    useQueryMock.mockReturnValue({
      loadData: mockLoadData,
      isLoading: false,
      data: [
        {
          id: 10,
          name: "Admin Role",
          permissions: [{ id: 101, name: "ALL_PRIVILEGES" }],
        },
      ],
      filter: {},
      isLoaded: true,
    });

    server.use(
      http.get(apiTarget("/v1/users/:userId/roles/details"), () => {
        return HttpResponse.json({
          data: [
            {
              id: 10,
              name: "Admin Role",
              permissions: [{ id: 101, name: "ALL_PRIVILEGES" }],
            },
          ],
        });
      }),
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

  // EV-29: the list shows such a row instead of failing the page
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
    // Initially not showing accordion
    expect(screen.queryByText("Role: Admin Role")).not.toBeInTheDocument();

    // Toggle to show
    await user.click(toggleBtn);
    expect(screen.getByText("Role: Admin Role")).toBeInTheDocument();
    expect(screen.getByText("ALL_PRIVILEGES")).toBeInTheDocument();

    // Toggle to hide
    await user.click(toggleBtn);
    expect(screen.queryByText("Role: Admin Role")).not.toBeInTheDocument();
  });

  // ADR-0151, variamos_ms_admin #371: the role details carry nameValid
  it("flags in the accordion a role name stored outside the rule", async () => {
    const user = userEvent.setup();
    useQueryMock.mockReturnValue({
      loadData: mockLoadData,
      isLoading: false,
      data: [
        { id: 10, name: "Admin", nameValid: true, permissions: [] },
        { id: 17, name: "Student_x", nameValid: false, permissions: [] },
      ],
      filter: {},
      isLoaded: true,
    });
    render(
      <table>
        <tbody>
          <UserRowComponent {...defaultProps} user={mockUserActive} />
        </tbody>
      </table>,
    );

    await user.click(screen.getByTitle("Show/Hide permissions"));

    // The words of the flag are part of the name a screen reader reads
    expect(
      screen.getByRole("button", {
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

  it("should show Spinner when isLoading is true and details are toggled open", async () => {
    const user = userEvent.setup();
    useQueryMock.mockReturnValue({
      loadData: mockLoadData,
      isLoading: true,
      data: [],
      filter: {},
      isLoaded: false,
    });

    render(
      <table>
        <tbody>
          <UserRowComponent {...defaultProps} user={mockUserActive} />
        </tbody>
      </table>,
    );

    const toggleBtn = screen.getByTitle("Show/Hide permissions");
    await user.click(toggleBtn);

    // Should render a spinner
    const spinner = screen.getAllByTestId("loading-spinner");
    expect(spinner).not.toHaveLength(0);
  });

  it("should render 'No roles found' when user has no roles", async () => {
    const user = userEvent.setup();
    useQueryMock.mockReturnValue({
      loadData: mockLoadData,
      isLoading: false,
      data: [],
      filter: {},
      isLoaded: true,
    });

    render(
      <table>
        <tbody>
          <UserRowComponent {...defaultProps} user={mockUserActive} />
        </tbody>
      </table>,
    );

    const toggleBtn = screen.getByTitle("Show/Hide permissions");
    await user.click(toggleBtn);

    expect(screen.getByText("No roles found")).toBeInTheDocument();
  });

  it("loads the roles of the account when its details open", async () => {
    const user = userEvent.setup();
    const existingFilter = { userId: "some-other-id" };
    useQueryMock.mockReturnValue({
      loadData: mockLoadData,
      isLoading: false,
      data: [],
      filter: existingFilter,
      isLoaded: false,
    });

    render(
      <table>
        <tbody>
          <UserRowComponent {...defaultProps} user={mockUserActive} />
        </tbody>
      </table>,
    );

    const toggleBtn = screen.getByTitle("Show/Hide permissions");
    await user.click(toggleBtn);

    expect(mockLoadData).toHaveBeenCalledWith(
      expect.objectContaining({ userId: mockUserActive.id }),
    );
  });

  it("shows a failed read of the roles with Retry, not 'No roles found' (FEB-11)", async () => {
    const user = userEvent.setup();
    useQueryMock.mockReturnValue({
      loadData: mockLoadData,
      isLoading: false,
      data: undefined,
      filter: {},
      isLoaded: true,
      error: "The roles could not be read.",
    });

    render(
      <table>
        <tbody>
          <UserRowComponent {...defaultProps} user={mockUserActive} />
        </tbody>
      </table>,
    );
    await user.click(screen.getByTitle("Show/Hide permissions"));

    expect(
      screen.getByText("The roles could not be read."),
    ).toBeInTheDocument();
    expect(screen.queryByText("No roles found")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mockLoadData).toHaveBeenCalledWith(
      expect.objectContaining({ userId: mockUserActive.id }),
    );
  });
});
