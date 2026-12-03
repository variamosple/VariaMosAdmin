import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import type { Model } from "@/features/model-management/domain/Entity/Model";
import { ModelRowComponent } from "./ModelRow";

// Mock the shared ConfirmationModal; like the real modal, it renders outside
// the table, in a portal
vi.mock("@/shared/components/ConfirmationModal", async () => {
  const { createPortal } = await import("react-dom");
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
      return createPortal(
        <div data-testid="confirm-modal">
          <span>{message}</span>
          <button type="button" onClick={onConfirm}>
            Confirm Delete
          </button>
          <button type="button" onClick={onCancel}>
            Cancel Delete
          </button>
        </div>,
        document.body,
      );
    },
  };
});

describe("ModelRowComponent", () => {
  const mockOnModelEdit = vi.fn();
  const mockOnModelDelete = vi.fn();
  const mockOnModelToggleLevel = vi.fn();
  const mockOnModelToggleVisibility = vi.fn();

  const sampleModel: Model = {
    id: "model-1",
    projectId: "project-123",
    projectName: "Awesome Project",
    engineeringType: "Domain Engineering",
    name: "Standard Model",
    type: "Core",
    description: "A very descriptive model description",
    author: "Jane Doe",
    source: "External source",
    owners: [
      { id: "owner-1", name: "Alice", email: "alice@example.com" },
      { id: "owner-2", name: "Bob", email: "bob@example.com" },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderComponent = (model: Model = sampleModel) => {
    return render(
      <table>
        <tbody>
          <ModelRowComponent
            model={model}
            onModelEdit={mockOnModelEdit}
            onModelDelete={mockOnModelDelete}
            onModelToggleLevel={mockOnModelToggleLevel}
            onModelToggleVisibility={mockOnModelToggleVisibility}
          />
        </tbody>
      </table>,
    );
  };

  it("renders the model attributes correctly in the table row", () => {
    renderComponent();

    expect(screen.getByText("Standard Model")).toBeInTheDocument();
    expect(
      screen.getByText("A very descriptive model description"),
    ).toBeInTheDocument();
    expect(screen.getByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText("External source")).toBeInTheDocument();
    expect(screen.getByText("Domain Engineering")).toBeInTheDocument();
    expect(screen.getByText("Awesome Project")).toBeInTheDocument();
  });

  it("toggles the model details view on clicking show/hide button", async () => {
    const user = userEvent.setup();
    renderComponent();

    // Details should not be present initially
    expect(screen.queryByText("Owners")).not.toBeInTheDocument();

    const toggleBtn = screen.getByTitle("Show/Hide model details");

    // Open Details
    await user.click(toggleBtn);
    expect(screen.getByText("Owners")).toBeInTheDocument();
    expect(
      screen.getByText("Alice (alice@example.com), Bob (bob@example.com)"),
    ).toBeInTheDocument();

    // Close Details
    await user.click(toggleBtn);
    expect(screen.queryByText("Owners")).not.toBeInTheDocument();
  });

  it("handles empty or missing owners gracefully when details are shown", async () => {
    const user = userEvent.setup();
    const modelNoOwners: Model = {
      ...sampleModel,
      owners: undefined,
    };

    renderComponent(modelNoOwners);

    const toggleBtn = screen.getByTitle("Show/Hide model details");
    await user.click(toggleBtn);

    // Owners title is rendered, but content description is empty
    expect(screen.getByText("Owners")).toBeInTheDocument();
  });

  it("renders quick action buttons for active models and opens confirmation dialogs", async () => {
    const user = userEvent.setup();
    renderComponent();

    const levelBtn = screen.getByTitle(
      "Toggle model level (Domain/Application)",
    );
    const visibilityBtn = screen.getByTitle(
      "Toggle model visibility (Public/Private)",
    );

    expect(levelBtn).toBeInTheDocument();
    expect(visibilityBtn).toBeInTheDocument();

    // Test Level Toggle
    await user.click(levelBtn);
    expect(
      screen.getByText(/Change the level of the model/i),
    ).toBeInTheDocument();

    // Confirm Level Toggle
    const confirmLevelBtn = screen.getByRole("button", { name: /confirm/i });
    await user.click(confirmLevelBtn);
    expect(mockOnModelToggleLevel).toHaveBeenCalledWith(sampleModel);

    // Test Visibility Toggle
    await user.click(visibilityBtn);
    expect(
      screen.getByText(/Make the model .* (private|public)\?/i),
    ).toBeInTheDocument();

    // Confirm Visibility Toggle
    const confirmVisibilityBtn = screen.getByRole("button", {
      name: /confirm/i,
    });
    await user.click(confirmVisibilityBtn);
    expect(mockOnModelToggleVisibility).toHaveBeenCalledWith(sampleModel);
  });

  it("does not render quick action buttons when the model is deleted", () => {
    const deletedModel: Model = {
      ...sampleModel,
      isDeleted: true,
    };
    renderComponent(deletedModel);

    expect(
      screen.queryByTitle("Toggle model level (Domain/Application)"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTitle("Toggle model visibility (Public/Private)"),
    ).not.toBeInTheDocument();
    // Deleting it again would do nothing (FEB-14)
    expect(screen.queryByTitle("Delete model")).not.toBeInTheDocument();
    expect(screen.getByTitle("Edit model")).toBeInTheDocument();
  });

  it("names a model stored without a name (FEB-09)", () => {
    renderComponent({ ...sampleModel, name: "" });

    expect(screen.getByText("(unnamed)")).toBeInTheDocument();
  });
});
