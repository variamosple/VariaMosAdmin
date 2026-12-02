import { ModelsFilter } from "@/features/model-management/domain/Entity/ModelFilter";
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
// Wrapper helper to use act in newer React Testing Library setups
import { act } from "react";
import { ModelSearchForm } from "./index";

// Mock @variamosple/variamos-components before any other imports that might use it
vi.mock("@variamosple/variamos-components", async () => {
  return {};
});

describe("ModelSearchForm Component", () => {
  const mockOnSubmit = vi.fn();
  const mockOnSearchReset = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders correctly with initial values", () => {
    render(
      <ModelSearchForm
        onSubmit={mockOnSubmit}
        isLoading={false}
        onSearchReset={mockOnSearchReset}
      />,
    );

    expect(screen.getByLabelText("Name")).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("Search by model name or project name"),
    ).toBeInTheDocument();
    expect(screen.getByTitle("Clear results")).toBeInTheDocument();
  });

  it("disables clear button when loading", () => {
    render(
      <ModelSearchForm
        onSubmit={mockOnSubmit}
        isLoading={true}
        onSearchReset={mockOnSearchReset}
      />,
    );

    expect(screen.getByTitle("Clear results")).toBeDisabled();
  });

  it("calls onSearchReset and resets name filter when clear button is clicked", async () => {
    render(
      <ModelSearchForm
        onSubmit={mockOnSubmit}
        isLoading={false}
        onSearchReset={mockOnSearchReset}
      />,
    );

    const input = screen.getByPlaceholderText(
      "Search by model name or project name",
    );
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      delay: null,
    });
    await user.type(input, "Test Query");
    expect(input).toHaveValue("Test Query");

    const clearBtn = screen.getByTitle("Clear results");
    await user.click(clearBtn);

    expect(input).toHaveValue("");
    expect(mockOnSearchReset).toHaveBeenCalledTimes(1);
  });

  it("debounces submission on input changes", async () => {
    render(
      <ModelSearchForm
        onSubmit={mockOnSubmit}
        isLoading={false}
        onSearchReset={mockOnSearchReset}
      />,
    );

    const input = screen.getByPlaceholderText(
      "Search by model name or project name",
    );

    // Change input
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      delay: null,
    });
    await user.type(input, "A");
    // Fast-forward 200ms
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(mockOnSubmit).not.toHaveBeenCalled();

    // Change input again
    await user.type(input, "B"); // Since we type B, it appends to A -> AB
    // Fast-forward another 300ms
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(mockOnSubmit).not.toHaveBeenCalled();

    // Fast-forward another 200ms (total 500ms from last change)
    act(() => {
      vi.advanceTimersByTime(200);
    });

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ name: "AB" }),
      );
    });
    // "Not deleted", the default of the service, is no filter (FEB-16)
    expect(mockOnSubmit.mock.lastCall?.[0]).toMatchObject({
      isDeleted: undefined,
      includeDeleted: undefined,
    });
  });

  it("starts from the search of the address (UX-26)", () => {
    render(
      <ModelSearchForm
        onSubmit={vi.fn()}
        isLoading={false}
        onSearchReset={vi.fn()}
        defaultFilter={
          new ModelsFilter({
            name: "m",
            modelLevel: "domain",
            includeDeleted: true,
            isPublic: false,
          })
        }
      />,
    );

    expect(screen.getByLabelText("Level")).toHaveValue("domain");
    expect(screen.getByLabelText("Access level")).toHaveValue("false");
    expect(screen.getByLabelText("Status")).toHaveValue("all");
  });
});
