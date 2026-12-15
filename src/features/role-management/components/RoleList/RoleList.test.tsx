import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { itemAt } from "@/shared/tests/itemAt";
import type { Role } from "../../domain/Entity/Role";
import { RoleList } from "./index";

const mockNavigate = vi.fn();

// Mock the variamos-components library completely
vi.mock("@variamosple/variamos-components", async () => {
  return {
    Paginator: ({
      currentPage,
      totalPages,
      onPageChange,
    }: {
      currentPage: number;
      totalPages: number;
      onPageChange: (page: number) => void;
    }) => (
      <div data-testid="mock-paginator">
        <span>
          Page: {currentPage} / {totalPages}
        </span>
        <button type="button" onClick={() => onPageChange(currentPage + 1)}>
          Next
        </button>
      </div>
    ),
    useRouter: () => ({
      navigate: mockNavigate,
    }),
  };
});

describe("RoleList Component", () => {
  const mockOnRoleEdit = vi.fn();
  const mockOnRoleDelete = vi.fn();
  const mockOnPageChange = vi.fn();

  const mockRoles: Role[] = [
    { id: 1, name: "Administrator" },
    { id: 2, name: "Editor" },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderComponent = (items: Role[] = mockRoles) => {
    return render(
      <RoleList
        items={items}
        currentPage={1}
        totalPages={3}
        onPageChange={mockOnPageChange}
        onRoleEdit={mockOnRoleEdit}
        onRoleDelete={mockOnRoleDelete}
      />,
    );
  };

  it("renders the table headers and list of roles", () => {
    renderComponent();

    // Table headers
    expect(screen.getByText("ID")).toBeInTheDocument();
    expect(screen.getByText("Name")).toBeInTheDocument();
    expect(screen.getByText("Actions")).toBeInTheDocument();

    // Roles details
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText("Administrator")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("Editor")).toBeInTheDocument();
  });

  it("triggers navigate when see details button is clicked", async () => {
    const user = userEvent.setup();
    renderComponent();

    const detailButtons = screen.getAllByTitle("See role details");
    await user.click(itemAt(detailButtons, 0));

    expect(mockNavigate).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith("/roles/1");
  });

  it("triggers onRoleEdit when edit button is clicked", async () => {
    const user = userEvent.setup();
    renderComponent();

    const editButtons = screen.getAllByTitle("Edit role");
    await user.click(itemAt(editButtons, 1)); // Editor role

    expect(mockOnRoleEdit).toHaveBeenCalledTimes(1);
    expect(mockOnRoleEdit).toHaveBeenCalledWith(mockRoles[1]);
  });

  it("triggers onRoleDelete when delete button is clicked", async () => {
    const user = userEvent.setup();
    renderComponent();

    const deleteButtons = screen.getAllByTitle("Delete role");
    await user.click(itemAt(deleteButtons, 0)); // Administrator role

    expect(mockOnRoleDelete).toHaveBeenCalledTimes(1);
    expect(mockOnRoleDelete).toHaveBeenCalledWith(mockRoles[0]);
  });

  it("renders two Paginators and triggers onPageChange when page changes", async () => {
    const user = userEvent.setup();
    renderComponent();

    const paginators = screen.getAllByTestId("mock-paginator");
    expect(paginators).toHaveLength(2);

    const nextButtons = screen.getAllByRole("button", { name: "Next" });
    await user.click(itemAt(nextButtons, 0));

    expect(mockOnPageChange).toHaveBeenCalledTimes(1);
    expect(mockOnPageChange).toHaveBeenCalledWith(2);
  });

  it("sorts from the ID and Name headers, and says which one is sorted (EV-95)", async () => {
    const onSort = vi.fn();
    const user = userEvent.setup();
    render(
      <RoleList
        items={mockRoles}
        currentPage={1}
        totalPages={1}
        onPageChange={mockOnPageChange}
        onRoleEdit={mockOnRoleEdit}
        onRoleDelete={mockOnRoleDelete}
        sort={{ by: "id", order: "asc" }}
        onSort={onSort}
      />,
    );

    expect(screen.getByRole("columnheader", { name: "ID" })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    expect(screen.getByRole("columnheader", { name: "Name" })).toHaveAttribute(
      "aria-sort",
      "none",
    );

    await user.click(screen.getByRole("button", { name: "Name" }));
    expect(onSort).toHaveBeenCalledWith("name");
  });

  // ADR-0151: listed as stored, flagged in words, and still editable
  it("flags only the role whose stored name is outside the rule", () => {
    renderComponent([
      { id: 1, name: "Administrator", nameValid: true },
      { id: 7, name: "Student_x", nameValid: false },
    ]);

    const rows = screen.getAllByRole("row");
    expect(itemAt(rows, 1)).not.toHaveTextContent("Name outside the rule");
    expect(itemAt(rows, 2)).toHaveTextContent("Student_x");
    expect(itemAt(rows, 2)).toHaveTextContent("Name outside the rule");
    expect(screen.getAllByText("Name outside the rule")).toHaveLength(1);
  });
});
