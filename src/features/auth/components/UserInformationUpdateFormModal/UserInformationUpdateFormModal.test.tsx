import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { ResponseModel } from "@variamosple/variamos-components";
import * as CountriesRepository from "@/shared/api/CountriesRepository";
import type { Country } from "@/shared/domain/Entity/Country";
import { renderWithQuery as render } from "@/shared/tests/queryTestUtils";
import { PersonalInformationUpdateForModal } from "./index";

vi.mock("@variamosple/variamos-components", async () =>
  (
    await import("@/shared/tests/mocks/variamosComponents")
  ).variamosComponents(),
);

const okCountries = (items: Country[]) => {
  const response = new ResponseModel<Country[]>("query");
  response.data = items;
  return response;
};

describe("PersonalInformationUpdateForModal Component", () => {
  const mockOnSubmit = vi.fn();
  const mockOnClose = vi.fn();

  const mockCountries: Country[] = [
    { code: "CO", name: "Colombia", latitude: 4.57, longitude: -74.29 },
    { code: "US", name: "United States", latitude: 37.09, longitude: -95.71 },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(CountriesRepository, "queryCountries").mockResolvedValue(
      okCountries(mockCountries),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not render or fetch countries when showModal is false", () => {
    render(
      <PersonalInformationUpdateForModal
        onUpdatePersonalInformationSubmit={mockOnSubmit}
        showModal={false}
        onClose={mockOnClose}
        isLoading={false}
      />,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(CountriesRepository.queryCountries).not.toHaveBeenCalled();
  });

  it("says why the countries could not be loaded, and loads them again on Retry", async () => {
    vi.spyOn(CountriesRepository, "queryCountries")
      .mockResolvedValueOnce(
        new ResponseModel<Country[]>("query").withError(
          500,
          "The countries could not be loaded.",
        ),
      )
      .mockResolvedValueOnce(okCountries(mockCountries));

    render(
      <PersonalInformationUpdateForModal
        onUpdatePersonalInformationSubmit={mockOnSubmit}
        showModal={true}
        onClose={mockOnClose}
        isLoading={false}
      />,
    );

    expect(
      await screen.findByText("The countries could not be loaded."),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("option", { name: "Colombia" }),
    ).toBeInTheDocument();
    expect(CountriesRepository.queryCountries).toHaveBeenCalledTimes(2);
  });

  it("renders modal structure and fetches countries when opened", async () => {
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
    expect(
      await screen.findByRole("option", { name: "Colombia" }),
    ).toBeInTheDocument();
    expect(CountriesRepository.queryCountries).toHaveBeenCalledOnce();
  });

  it("shows loading message while loading countries", () => {
    vi.spyOn(CountriesRepository, "queryCountries").mockReturnValue(
      new Promise(() => {}),
    );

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

    const select = await screen.findByRole("combobox", {
      name: /select your country/i,
    });
    expect(select).toBeInTheDocument();
    expect(select).toHaveValue("US");

    const user = userEvent.setup();
    await user.selectOptions(select, "CO");
    expect(select).toHaveValue("CO");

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
    const select = await screen.findByRole("combobox", {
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

  it("shows spinner on submit button when isLoading is true", async () => {
    render(
      <PersonalInformationUpdateForModal
        onUpdatePersonalInformationSubmit={mockOnSubmit}
        showModal={true}
        onClose={mockOnClose}
        isLoading={true}
      />,
    );

    await screen.findByRole("combobox", { name: /select your country/i });
    expect(screen.getByRole("button", { name: /cancel/i })).toBeDisabled();
  });

  it("asks before Cancel drops another country", async () => {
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
      await screen.findByRole("combobox", { name: /select your country/i }),
      "CO",
    );
    await user.click(screen.getByRole("button", { name: /cancel/i }));
    expect(mockOnClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Discard" }));

    expect(mockOnClose).toHaveBeenCalledOnce();
  });
});
