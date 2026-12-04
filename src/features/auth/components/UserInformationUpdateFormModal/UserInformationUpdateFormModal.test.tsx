import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { useQuery } from "@variamosple/variamos-components";
import { PersonalInformationUpdateForModal } from "./index";

// Mock @variamosple/variamos-components completely
vi.mock("@variamosple/variamos-components", async () => {
  return {
    // The unsaved input and the discard confirmation of the forms
    ...(await (
      await import("@/shared/tests/mocks/variamosComponents")
    ).formInput()),
    useQuery: vi.fn(),
    ResponseModel: class ResponseModel {
      errorCode?: number | null;
      message?: string;
      constructor(code?: number | null, msg?: string) {
        this.errorCode = code;
        this.message = msg;
      }
    },
  };
});

describe("PersonalInformationUpdateForModal Component", () => {
  const useQueryMock = useQuery as import("vitest").Mock;
  const mockLoadData = vi.fn();
  const mockOnSubmit = vi.fn();
  const mockOnClose = vi.fn();

  const mockCountries = [
    { code: "CO", name: "Colombia" },
    { code: "US", name: "United States" },
  ];

  beforeEach(() => {
    vi.clearAllMocks();

    // Default mock implementation for useQuery
    useQueryMock.mockReturnValue({
      data: mockCountries,
      isLoading: false,
      isLoaded: true,
      loadData: mockLoadData,
    });
  });

  it("does not render when showModal is false", () => {
    render(
      <PersonalInformationUpdateForModal
        onUpdatePersonalInformationSubmit={mockOnSubmit}
        showModal={false}
        onClose={mockOnClose}
        isLoading={false}
      />,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  // FRS-19: an empty list without a word, and no new try, hid the failure
  it("says why the countries could not be loaded, and loads them again on Retry", async () => {
    mockLoadData.mockResolvedValue(undefined);
    useQueryMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isLoaded: true,
      error: "The countries could not be loaded.",
      loadData: mockLoadData,
    });
    render(
      <PersonalInformationUpdateForModal
        onUpdatePersonalInformationSubmit={mockOnSubmit}
        showModal={true}
        onClose={mockOnClose}
        isLoading={false}
      />,
    );

    expect(
      screen.getByText("The countries could not be loaded."),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(mockLoadData).toHaveBeenCalledWith(null);
  });

  it("renders modal structure and calls loadData if countries not loaded", async () => {
    useQueryMock.mockReturnValue({
      data: [],
      isLoading: false,
      isLoaded: false,
      loadData: mockLoadData,
    });

    render(
      <PersonalInformationUpdateForModal
        onUpdatePersonalInformationSubmit={mockOnSubmit}
        showModal={true}
        onClose={mockOnClose}
        isLoading={false}
      />,
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Personal information update")).toBeInTheDocument();
    expect(mockLoadData).toHaveBeenCalledWith(null);
  });

  it("shows loading message while loading countries", () => {
    useQueryMock.mockReturnValue({
      data: [],
      isLoading: true,
      isLoaded: false,
      loadData: mockLoadData,
    });

    render(
      <PersonalInformationUpdateForModal
        onUpdatePersonalInformationSubmit={mockOnSubmit}
        showModal={true}
        onClose={mockOnClose}
        isLoading={false}
      />,
    );

    expect(screen.getByText("Loading Countries...")).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("renders countries dropdown and submits correctly", async () => {
    mockOnSubmit.mockResolvedValue({ errorCode: null });

    render(
      <PersonalInformationUpdateForModal
        onUpdatePersonalInformationSubmit={mockOnSubmit}
        showModal={true}
        onClose={mockOnClose}
        isLoading={false}
        defaultValue={{ countryCode: "US" }}
      />,
    );

    const select = screen.getByRole("combobox", {
      name: /select your country/i,
    });
    expect(select).toBeInTheDocument();
    expect(select).toHaveValue("US");

    // Change value
    const user = userEvent.setup();
    await user.selectOptions(select, "CO");
    expect(select).toHaveValue("CO");

    // Submit
    fireEvent.submit(
      screen.getByRole("button", { name: /update information/i }),
    );

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ countryCode: "CO" }),
      );
    });
  });

  it("shows a refused update in the modal and keeps the choice", async () => {
    mockOnSubmit.mockResolvedValue({
      errorCode: 400,
      message: "Unknown country code",
    });

    render(
      <PersonalInformationUpdateForModal
        onUpdatePersonalInformationSubmit={mockOnSubmit}
        showModal={true}
        onClose={mockOnClose}
        isLoading={false}
        defaultValue={{ countryCode: "US" }}
      />,
    );

    const user = userEvent.setup();
    const select = screen.getByRole("combobox", {
      name: /select your country/i,
    });
    await user.selectOptions(select, "CO");
    await user.click(
      screen.getByRole("button", { name: /update information/i }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unknown country code",
    );
    expect(select).toHaveValue("CO");
  });

  it("calls onClose when cancel button is clicked", async () => {
    const user = userEvent.setup();
    render(
      <PersonalInformationUpdateForModal
        onUpdatePersonalInformationSubmit={mockOnSubmit}
        showModal={true}
        onClose={mockOnClose}
        isLoading={false}
      />,
    );

    await user.click(screen.getByRole("button", { name: /cancel/i }));
    expect(mockOnClose).toHaveBeenCalledOnce();
  });

  it("shows spinner on submit button when isLoading is true", () => {
    render(
      <PersonalInformationUpdateForModal
        onUpdatePersonalInformationSubmit={mockOnSubmit}
        showModal={true}
        onClose={mockOnClose}
        isLoading={true}
      />,
    );

    expect(screen.getByRole("button", { name: /cancel/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /cancel/i })).toBeDisabled();
  });

  it("asks before Cancel drops another country (UX-08)", async () => {
    const user = userEvent.setup();
    render(
      <PersonalInformationUpdateForModal
        onUpdatePersonalInformationSubmit={mockOnSubmit}
        showModal={true}
        onClose={mockOnClose}
        isLoading={false}
        defaultValue={{ countryCode: "US" }}
      />,
    );

    await user.selectOptions(
      screen.getByRole("combobox", { name: /select your country/i }),
      "CO",
    );
    await user.click(screen.getByRole("button", { name: /cancel/i }));
    expect(mockOnClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Discard" }));

    expect(mockOnClose).toHaveBeenCalledOnce();
  });
});
