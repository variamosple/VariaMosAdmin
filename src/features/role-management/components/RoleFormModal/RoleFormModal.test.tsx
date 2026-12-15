import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import type { Role } from "@/features/role-management/domain/Entity/Role";
import { RoleFormModal } from "./index";

vi.mock("@variamosple/variamos-components", async () => {
  return {
    // The unsaved input and the discard confirmation of FormModal
    ...(await (
      await import("@/shared/tests/mocks/variamosComponents")
    ).formInput()),
    ResponseModel: class ResponseModel<T> {
      errorCode?: number | null = null;
      message?: string;
      data?: T;
      type: string;
      constructor(type: string) {
        this.type = type;
      }
    },
  };
});

describe("RoleFormModal Component", () => {
  const mockOnClose = vi.fn();
  const mockOnRoleSubmit = vi.fn();
  const defaultRole: Role = { id: 1, name: "Admin" };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders correctly when showModal is true", () => {
    render(
      <RoleFormModal
        modalTitle="Create New Role"
        showModal={true}
        onClose={mockOnClose}
        onRoleSubmit={mockOnRoleSubmit}
        isLoading={false}
      />,
    );

    expect(screen.getByText("Create New Role")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Role name")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Cancel/i })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Create role/i }),
    ).toBeInTheDocument();
  });

  it("does not render when showModal is false", () => {
    render(
      <RoleFormModal
        modalTitle="Create New Role"
        showModal={false}
        onClose={mockOnClose}
        onRoleSubmit={mockOnRoleSubmit}
        isLoading={false}
      />,
    );

    expect(screen.queryByText("Create New Role")).not.toBeInTheDocument();
  });

  it("calls onClose when Cancel button is clicked", async () => {
    const user = userEvent.setup();
    render(
      <RoleFormModal
        modalTitle="Create New Role"
        showModal={true}
        onClose={mockOnClose}
        onRoleSubmit={mockOnRoleSubmit}
        isLoading={false}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Cancel/i }));
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it("shows validation error if Role Name is submitted empty", async () => {
    const user = userEvent.setup();
    render(
      <RoleFormModal
        modalTitle="Create New Role"
        showModal={true}
        onClose={mockOnClose}
        onRoleSubmit={mockOnRoleSubmit}
        isLoading={false}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Create role/i }));

    expect(
      await screen.findByText("Role name is required"),
    ).toBeInTheDocument();
    expect(mockOnRoleSubmit).not.toHaveBeenCalled();
  });

  it("calls onRoleSubmit with the input value on valid submission", async () => {
    mockOnRoleSubmit.mockResolvedValue({ errorCode: null });

    render(
      <RoleFormModal
        modalTitle="Create New Role"
        showModal={true}
        onClose={mockOnClose}
        onRoleSubmit={mockOnRoleSubmit}
        isLoading={false}
      />,
    );

    const user = userEvent.setup();
    await user.type(screen.getByPlaceholderText("Role name"), "Manager");

    await user.click(screen.getByRole("button", { name: /Create role/i }));

    await waitFor(() => {
      expect(mockOnRoleSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Manager" }),
      );
    });
  });

  it("populates form with defaultValue when provided", () => {
    render(
      <RoleFormModal
        modalTitle="Edit Role"
        showModal={true}
        onClose={mockOnClose}
        defaultValue={defaultRole}
        onRoleSubmit={mockOnRoleSubmit}
        isLoading={false}
      />,
    );

    expect(screen.getByPlaceholderText("Role name")).toHaveValue("Admin");
  });

  it("displays spinner and disables buttons when isLoading is true", () => {
    render(
      <RoleFormModal
        modalTitle="Create New Role"
        showModal={true}
        onClose={mockOnClose}
        onRoleSubmit={mockOnRoleSubmit}
        isLoading={true}
      />,
    );

    expect(screen.getByRole("button", { name: /Cancel/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: "" })).toBeDisabled(); // Spinner button doesn't have text
  });

  it("refuses a name with a capital after the first word, under the field (EV-31)", async () => {
    const user = userEvent.setup();
    render(
      <RoleFormModal
        modalTitle="Create New Role"
        showModal={true}
        onClose={mockOnClose}
        onRoleSubmit={mockOnRoleSubmit}
        isLoading={false}
      />,
    );

    await user.type(screen.getByPlaceholderText("Role name"), "Test Role");
    await user.click(screen.getByRole("button", { name: /Create role/i }));

    expect(
      await screen.findByText(/lowercase words separated by single spaces/),
    ).toBeInTheDocument();
    expect(mockOnRoleSubmit).not.toHaveBeenCalled();
  });

  // ADR-0151: a name stored outside the rule is renamed to a valid one
  describe("a role whose stored name is outside the rule", () => {
    const outside: Role = { id: 7, name: "Student_x", nameValid: false };
    const renderRename = () =>
      render(
        <RoleFormModal
          modalTitle="Edit Role"
          showModal={true}
          onClose={mockOnClose}
          defaultValue={outside}
          onRoleSubmit={mockOnRoleSubmit}
          isLoading={false}
          submitText="Update role"
        />,
      );

    it("says why, and refuses to save the stored name again", async () => {
      const user = userEvent.setup();
      renderRename();

      expect(
        screen.getByText(/The stored name would be refused today/),
      ).toBeInTheDocument();
      expect(screen.getByPlaceholderText("Role name")).toHaveValue("Student_x");

      await user.click(screen.getByRole("button", { name: /Update role/i }));

      expect(
        await screen.findByText(/Start with a capital letter/),
      ).toBeInTheDocument();
      expect(mockOnRoleSubmit).not.toHaveBeenCalled();
    });

    it("sends the valid name, without the flag read from the server", async () => {
      mockOnRoleSubmit.mockResolvedValue({ errorCode: null });
      const user = userEvent.setup();
      renderRename();

      const field = screen.getByPlaceholderText("Role name");
      await user.clear(field);
      await user.type(field, "Student");
      await user.click(screen.getByRole("button", { name: /Update role/i }));

      await waitFor(() => {
        expect(mockOnRoleSubmit).toHaveBeenCalledWith({
          id: 7,
          name: "Student",
        });
      });
      expect(mockOnRoleSubmit.mock.calls[0]?.[0]).not.toHaveProperty(
        "nameValid",
      );
    });
  });

  it("says nothing about the rule for a role whose name follows it", () => {
    render(
      <RoleFormModal
        modalTitle="Edit Role"
        showModal={true}
        onClose={mockOnClose}
        defaultValue={{ ...defaultRole, nameValid: true }}
        onRoleSubmit={mockOnRoleSubmit}
        isLoading={false}
      />,
    );

    expect(
      screen.queryByText(/The stored name would be refused today/),
    ).not.toBeInTheDocument();
  });
});
