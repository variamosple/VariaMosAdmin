import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InfiniteSelect } from "./index";
import type { SelectOptionProps } from "./index.types";

const mockOptions: SelectOptionProps<string>[] = [
  { label: "Option 1", value: "val-1" },
  { label: "Option 2", value: "val-2" },
  { label: "Option 3", value: "val-3" },
];

describe("InfiniteSelect Component", () => {
  const mockHandleSelect = vi.fn();
  const mockSetSearchInput = vi.fn();
  const mockLastOptionRef = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderSelect = (
    props: Partial<Parameters<typeof InfiniteSelect<string>>[0]> = {},
  ) =>
    render(
      <>
        <InfiniteSelect
          options={mockOptions}
          isFetchingOptions={false}
          lastOptionRef={mockLastOptionRef}
          isSearchable={false}
          placeholder="Choose language"
          handleSelect={mockHandleSelect}
          {...props}
        />
        <button type="button">Elsewhere</button>
      </>,
    );

  it("should render placeholder when no option is selected", () => {
    renderSelect();

    expect(
      screen.getByRole("combobox", { name: "Choose language" }),
    ).toHaveAttribute("placeholder", "Choose language");
  });

  it("shows the chosen option in a field that is not searchable", () => {
    renderSelect({ selected: mockOptions[1] });

    expect(screen.getByRole("combobox")).toHaveValue("Option 2");
    expect(screen.getByRole("combobox")).toHaveAttribute("readonly");
  });

  // FEB-13: a field in error is marked as such, as Bootstrap's isInvalid
  it("marks the field in error only when told to", () => {
    const { rerender } = render(
      <InfiniteSelect
        options={mockOptions}
        placeholder="Choose language"
        handleSelect={mockHandleSelect}
      />,
    );
    const field = screen.getByRole("combobox", { name: "Choose language" });
    expect(field).not.toHaveClass("is-invalid");
    expect(field).not.toHaveAttribute("aria-invalid");

    rerender(
      <InfiniteSelect
        options={mockOptions}
        placeholder="Choose language"
        handleSelect={mockHandleSelect}
        isInvalid
      />,
    );
    expect(field).toHaveClass("is-invalid");
    expect(field).toHaveAttribute("aria-invalid", "true");
  });

  it("should toggle dropdown and render options on click", async () => {
    renderSelect();
    const user = userEvent.setup();
    const field = screen.getByRole("combobox");

    await user.click(field);

    expect(field).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Option 1",
      "Option 2",
      "Option 3",
    ]);
  });

  // FRS-18: the field was outside the "inside" zone, so its click closed
  // the list and opened it again at once
  it("closes the list on a second click on the field", async () => {
    renderSelect();
    const user = userEvent.setup();
    const field = screen.getByRole("combobox");

    await user.click(field);
    await user.click(field);

    expect(field).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("closes the list on a click outside", async () => {
    renderSelect();
    const user = userEvent.setup();

    await user.click(screen.getByRole("combobox"));
    await user.click(screen.getByRole("button", { name: "Elsewhere" }));

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("should call handleSelect and close dropdown when an option is clicked", async () => {
    renderSelect();
    const user = userEvent.setup();
    await user.click(screen.getByRole("combobox"));

    await user.click(screen.getByRole("option", { name: "Option 2" }));

    expect(mockHandleSelect).toHaveBeenCalledWith({
      label: "Option 2",
      value: "val-2",
    });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("chooses an option with the arrow keys and Enter", async () => {
    renderSelect();
    const user = userEvent.setup();
    const field = screen.getByRole("combobox");
    await user.click(field);

    await user.keyboard("{ArrowDown}{ArrowDown}");

    expect(field).toHaveAttribute(
      "aria-activedescendant",
      screen.getByRole("option", { name: "Option 2" }).id,
    );
    await user.keyboard("{Enter}");

    expect(mockHandleSelect).toHaveBeenCalledWith(mockOptions[1]);
    expect(field).toHaveAttribute("aria-expanded", "false");
  });

  it("closes the list on Escape, keeping the focus in the field", async () => {
    renderSelect();
    const user = userEvent.setup();
    const field = screen.getByRole("combobox");
    await user.click(field);

    await user.keyboard("{Escape}");

    expect(field).toHaveAttribute("aria-expanded", "false");
    expect(field).toHaveFocus();
  });

  it("should render spinner when isFetchingOptions is true and options are empty", async () => {
    renderSelect({ options: [], isFetchingOptions: true });

    await userEvent.setup().click(screen.getByRole("combobox"));

    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("should render 'No options available' when list is empty and not loading", async () => {
    renderSelect({ options: [] });

    await userEvent.setup().click(screen.getByRole("combobox"));

    expect(screen.getByText("No options available")).toBeInTheDocument();
  });

  // FRS-19: a failed page is not an empty list
  it("says why the options could not be loaded", async () => {
    renderSelect({
      options: [],
      optionsError: "The permissions could not be loaded.",
    });

    await userEvent.setup().click(screen.getByRole("combobox"));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The permissions could not be loaded.",
    );
    expect(screen.queryByText("No options available")).not.toBeInTheDocument();
  });

  it("should support searchable input field and call setSearchInput on change", () => {
    renderSelect({
      isSearchable: true,
      searchInput: "test-query",
      setSearchInput: mockSetSearchInput,
    });

    const input = screen.getByRole("combobox", { name: "Choose language" });
    expect(input).toHaveValue("test-query");
    expect(input).not.toHaveAttribute("readonly");

    fireEvent.change(input, { target: { value: "new-query" } });
    expect(mockSetSearchInput).toHaveBeenCalledWith("new-query");
    expect(input).toHaveAttribute("aria-expanded", "true");
  });

  it("should attach lastOptionRef to the last option element", async () => {
    renderSelect();

    await userEvent.setup().click(screen.getByRole("combobox"));

    expect(mockLastOptionRef).toHaveBeenCalledWith(
      screen.getByRole("option", { name: "Option 3" }),
    );
  });
});
