import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectsFilter } from "@/features/project-management/domain/Entity/ProjectFilter";
import { ProjectSearchForm } from "./index";

// Mock the variamos-components library which is imported by ProjectsFilter
vi.mock("@variamosple/variamos-components", async () => {
  return {};
});

describe("ProjectSearchForm Component", () => {
  const mockOnSubmit = vi.fn();
  const mockOnSearchReset = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders form fields correctly", () => {
    render(
      <ProjectSearchForm
        onSubmit={mockOnSubmit}
        isLoading={false}
        onSearchReset={mockOnSearchReset}
      />,
    );

    expect(screen.getByLabelText("Name")).toBeInTheDocument();
    expect(screen.getByLabelText("Access level")).toBeInTheDocument();
    expect(screen.getByTitle("Clear results")).toBeInTheDocument();
  });

  it("submits the form when values change after 500ms debounce", async () => {
    render(
      <ProjectSearchForm
        onSubmit={mockOnSubmit}
        isLoading={false}
        onSearchReset={mockOnSearchReset}
      />,
    );

    const nameInput = screen.getByLabelText("Name");
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      delay: null,
    });
    await user.type(nameInput, "My Project");

    // Since we are changing values, we must trigger form state isDirty by typing
    // Let's check: the useEffect depends on values, isDirty, handleSubmit, submit.
    // Jest timer should be advanced.
    vi.advanceTimersByTime(500);

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "My Project",
        }),
      );
    });
    // "Not deleted", the default of the service, is no filter (FEB-16)
    expect(mockOnSubmit.mock.lastCall?.[0]).toMatchObject({
      isDeleted: undefined,
      includeDeleted: undefined,
    });
  });

  it("handles dropdown change and triggers onSubmit", async () => {
    render(
      <ProjectSearchForm
        onSubmit={mockOnSubmit}
        isLoading={false}
        onSearchReset={mockOnSearchReset}
      />,
    );

    const select = screen.getByLabelText("Access level");
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      delay: null,
    });
    await user.selectOptions(select, "true");

    vi.advanceTimersByTime(500);

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          isTemplate: true,
        }),
      );
    });
  });

  it("calls onSearchReset and resets fields when reset button is clicked", async () => {
    render(
      <ProjectSearchForm
        onSubmit={mockOnSubmit}
        isLoading={false}
        onSearchReset={mockOnSearchReset}
      />,
    );

    const nameInput = screen.getByLabelText("Name") as HTMLInputElement;
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      delay: null,
    });
    await user.type(nameInput, "Dirty Value");

    const resetButton = screen.getByTitle("Clear results");
    await user.click(resetButton);

    expect(mockOnSearchReset).toHaveBeenCalledTimes(1);
    expect(nameInput.value).toBe("");
  });

  it.each([
    [
      new ProjectsFilter({
        name: "demo",
        isTemplate: true,
        isDeleted: true,
        includeDeleted: true,
      }),
      "true",
      "true",
    ],
    [
      new ProjectsFilter({
        isTemplate: false,
        includeDeleted: true,
      }),
      "false",
      "all",
    ],
    [new ProjectsFilter(), "all", "false"],
  ])(
    "starts from the search of the address (UX-26)",
    (filter, access, status) => {
      render(
        <ProjectSearchForm
          onSubmit={mockOnSubmit}
          isLoading={false}
          onSearchReset={mockOnSearchReset}
          defaultFilter={filter}
        />,
      );

      expect(screen.getByLabelText("Access level")).toHaveValue(access);
      expect(screen.getByLabelText("Status")).toHaveValue(status);
      expect(mockOnSubmit).not.toHaveBeenCalled();
    },
  );
});
