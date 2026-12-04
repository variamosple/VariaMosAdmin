import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SearchForm } from "./index";

describe("SearchForm Component", () => {
  const mockOnSubmit = vi.fn();
  const mockOnSearchReset = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders with correct placeholder", () => {
    render(
      <SearchForm
        onSubmit={mockOnSubmit}
        onSearchReset={mockOnSearchReset}
        isLoading={false}
        placeholder="Filter list"
      />,
    );

    expect(screen.getByPlaceholderText("Filter list")).toBeInTheDocument();
  });

  it("triggers onSubmit with a 500ms debounce when user types", async () => {
    render(
      <SearchForm
        onSubmit={mockOnSubmit}
        onSearchReset={mockOnSearchReset}
        isLoading={false}
      />,
    );

    const input = screen.getByPlaceholderText("Search");
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      delay: null,
    });

    await user.type(input, "react");

    expect(mockOnSubmit).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    expect(mockOnSubmit).toHaveBeenCalledWith("react");
  });

  it("resets filter values and calls onSearchReset when trash button is clicked", async () => {
    render(
      <SearchForm
        onSubmit={mockOnSubmit}
        onSearchReset={mockOnSearchReset}
        isLoading={false}
      />,
    );

    const input = screen.getByPlaceholderText("Search");
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      delay: null,
    });
    await user.type(input, "delete-me");

    const clearButton = screen.getByTitle("Clear results");
    await user.click(clearButton);

    expect(mockOnSearchReset).toHaveBeenCalledTimes(1);
    expect((input as HTMLInputElement).value).toBe("");
  });

  // FRS-20: the pause follows the keys. The timer was armed at the first
  // key only, and sent "adm", then the rest, in four requests
  it("searches once for a word typed with short pauses", async () => {
    render(
      <SearchForm
        onSubmit={mockOnSubmit}
        onSearchReset={mockOnSearchReset}
        isLoading={false}
      />,
    );
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      delay: 400,
    });

    await user.type(screen.getByPlaceholderText("Search"), "administrator");
    expect(mockOnSubmit).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    expect(mockOnSubmit).toHaveBeenCalledTimes(1);
    expect(mockOnSubmit).toHaveBeenCalledWith("administrator");
  });

  it("does not search again after the reset of the field", async () => {
    render(
      <SearchForm
        onSubmit={mockOnSubmit}
        onSearchReset={mockOnSearchReset}
        isLoading={false}
      />,
    );
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      delay: null,
    });
    await user.type(screen.getByPlaceholderText("Search"), "abc");
    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    await user.click(screen.getByTitle("Clear results"));
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });

    expect(mockOnSubmit).toHaveBeenCalledTimes(1);
    expect(mockOnSearchReset).toHaveBeenCalledTimes(1);
  });

  it("searches at once on Enter, and not again after the pause", async () => {
    render(
      <SearchForm
        onSubmit={mockOnSubmit}
        onSearchReset={mockOnSearchReset}
        isLoading={false}
      />,
    );
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      delay: null,
    });

    await user.type(screen.getByPlaceholderText("Search"), "abc{Enter}");
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });

    expect(mockOnSubmit).toHaveBeenCalledTimes(1);
    expect(mockOnSubmit).toHaveBeenCalledWith("abc");
  });
});
