import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResponseModel } from "@variamosple/variamos-components";
import { LanguageFormModal } from "./index";

vi.mock("@variamosple/variamos-components", async () => {
  return {
    // The unsaved input and the discard confirmation of FormModal
    ...(await (
      await import("@/shared/tests/mocks/variamosComponents")
    ).formInput()),
    ResponseModel: class ResponseModel<T> {
      errorCode?: number;
      message?: string;
      data?: T;
      type: string;
      constructor(type: string) {
        this.type = type;
      }
    },
  };
});

describe("LanguageFormModal Component", () => {
  const mockOnClose = vi.fn();
  const mockOnSubmit = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the modal with fields and defaultValue", () => {
    const defaultValue = { id: 1, name: "DSL-1", stateAccept: "PENDING" };
    render(
      <LanguageFormModal
        modalTitle="Edit Language"
        showModal={true}
        onClose={mockOnClose}
        defaultValue={defaultValue}
        onLanguageSubmit={mockOnSubmit}
        isLoading={false}
      />,
    );

    expect(screen.getAllByText("Edit Language")).toHaveLength(2);
    expect(screen.getByPlaceholderText("Language name")).toBeInTheDocument();
    expect(screen.getByDisplayValue("DSL-1")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Pending")).toBeInTheDocument();
  });

  it("submits the form and calls onLanguageSubmit with inputs when valid", async () => {
    mockOnSubmit.mockResolvedValue(new ResponseModel("success"));

    render(
      <LanguageFormModal
        modalTitle="Create Language"
        showModal={true}
        onClose={mockOnClose}
        onLanguageSubmit={mockOnSubmit}
        isLoading={false}
      />,
    );

    const nameInput = screen.getByPlaceholderText("Language name");
    const user = userEvent.setup();
    await user.type(nameInput, "NewDSL");

    const submitButton = screen.getByText("Edit Language");
    await user.click(submitButton);

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "NewDSL",
          stateAccept: "ACTIVE", // default select value
        }),
      );
    });
  });

  it("triggers validation message when name is empty", async () => {
    const user = userEvent.setup();
    render(
      <LanguageFormModal
        modalTitle="Create Language"
        showModal={true}
        onClose={mockOnClose}
        onLanguageSubmit={mockOnSubmit}
        isLoading={false}
      />,
    );

    const submitButton = screen.getByText("Edit Language");
    await user.click(submitButton);

    expect(
      await screen.findByText("Language name is required"),
    ).toBeInTheDocument();
    expect(mockOnSubmit).not.toHaveBeenCalled();
  });

  it("refuses a name made of spaces, and sends the name trimmed (FEB-22)", async () => {
    mockOnSubmit.mockResolvedValue(new ResponseModel("success"));
    const user = userEvent.setup();
    render(
      <LanguageFormModal
        modalTitle="Create Language"
        showModal={true}
        onClose={mockOnClose}
        onLanguageSubmit={mockOnSubmit}
        isLoading={false}
      />,
    );
    const nameInput = screen.getByPlaceholderText("Language name");

    await user.type(nameInput, "   ");
    await user.click(screen.getByText("Edit Language"));
    expect(
      await screen.findByText("Language name is required"),
    ).toBeInTheDocument();
    expect(mockOnSubmit).not.toHaveBeenCalled();

    await user.type(nameInput, "DSL ");
    await user.click(screen.getByText("Edit Language"));
    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ name: "DSL" }),
      );
    });
  });

  it("keeps a state the menu does not offer, such as a draft (FEB-21)", async () => {
    mockOnSubmit.mockResolvedValue(new ResponseModel("success"));
    const user = userEvent.setup();
    render(
      <LanguageFormModal
        modalTitle="Edit Language"
        showModal={true}
        onClose={mockOnClose}
        defaultValue={{ id: 3, name: "DSL", stateAccept: "REQUEST_CHANGES" }}
        onLanguageSubmit={mockOnSubmit}
        isLoading={false}
      />,
    );

    expect(screen.getByLabelText("State")).toHaveValue("REQUEST_CHANGES");
    expect(
      screen.getByRole("option", { name: "Request changes (current)" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit Language" }));
    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ stateAccept: "REQUEST_CHANGES" }),
      );
    });
  });
});
