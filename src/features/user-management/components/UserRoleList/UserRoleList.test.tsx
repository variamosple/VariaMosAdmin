import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Role } from "@/features/role-management/domain/Entity/Role";
import { itemAt } from "@/shared/tests/itemAt";
import { UserRoleList } from "./index";

vi.mock("@variamosple/variamos-components", async () => {
  return {
    Paginator: () => <div data-testid="paginator">Paginator</div>,
  };
});

const mockRoles: Role[] = [
  { id: 1, name: "Admin" },
  { id: 2, name: "User" },
];

describe("UserRoleList Component", () => {
  const mockOnRoleDelete = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders user roles table correctly", () => {
    render(
      <UserRoleList
        items={mockRoles}
        currentPage={1}
        totalPages={1}
        onPageChange={vi.fn()}
        onRoleDelete={mockOnRoleDelete}
      />,
    );

    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(screen.getByText("User")).toBeInTheDocument();
  });

  it("triggers onRoleDelete when the delete button is clicked", async () => {
    const user = userEvent.setup();
    render(
      <UserRoleList
        items={mockRoles}
        currentPage={1}
        totalPages={1}
        onPageChange={vi.fn()}
        onRoleDelete={mockOnRoleDelete}
      />,
    );

    const deleteButtons = screen.getAllByTitle("Delete user role");
    await user.click(itemAt(deleteButtons, 0));

    expect(mockOnRoleDelete).toHaveBeenCalledWith(mockRoles[0]);
  });

  // ADR-0151: a role of the account whose stored name is outside the rule
  it("flags a role whose stored name is outside the rule", () => {
    render(
      <UserRoleList
        items={[
          { id: 1, name: "Admin", nameValid: true },
          { id: 7, name: "Student_x", nameValid: false },
        ]}
        currentPage={1}
        totalPages={1}
        onPageChange={vi.fn()}
      />,
    );

    const rows = screen.getAllByRole("row");
    expect(itemAt(rows, 1)).not.toHaveTextContent("Name outside the rule");
    expect(itemAt(rows, 2)).toHaveTextContent(
      "Student_x Name outside the rule",
    );
  });
});
