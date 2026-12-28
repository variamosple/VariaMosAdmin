import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ConfirmationModal from "./index";

describe("ConfirmationModal Component", () => {
  const mockOnConfirm = vi.fn();
  const mockOnCancel = vi.fn();

  const renderModal = () =>
    render(
      <ConfirmationModal
        show={true}
        onConfirm={mockOnConfirm}
        onCancel={mockOnCancel}
        title="Delete role"
        message='Delete the role "Editors"?'
        confirmLabel="Delete role"
      />,
    );

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("is a dialog named by its title, with the action as its button", () => {
    renderModal();

    expect(
      screen.getByRole("dialog", { name: "Delete role" }),
    ).toBeInTheDocument();
    expect(screen.getByText('Delete the role "Editors"?')).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Delete role" }),
    ).toBeInTheDocument();
  });

  it("confirms with the action button", async () => {
    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole("button", { name: "Delete role" }));
    expect(mockOnConfirm).toHaveBeenCalledTimes(1);
    expect(mockOnCancel).not.toHaveBeenCalled();
  });

  it("cancels with Cancel or the close button", async () => {
    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(mockOnCancel).toHaveBeenCalledTimes(2);
    expect(mockOnConfirm).not.toHaveBeenCalled();
  });

  it("blocks duplicate clicks while isBusy is true", async () => {
    const user = userEvent.setup();
    render(
      <ConfirmationModal
        show={true}
        onConfirm={mockOnConfirm}
        onCancel={mockOnCancel}
        title="Delete role"
        message='Delete the role "Editors"?'
        confirmLabel="Delete role"
        isBusy={true}
      />,
    );

    const confirmBtn = screen.getByRole("button", { name: "Delete role" });
    const cancelBtn = screen.getByRole("button", { name: "Cancel" });
    expect(confirmBtn).toBeDisabled();
    expect(cancelBtn).toBeDisabled();

    await user.click(confirmBtn);
    expect(mockOnConfirm).not.toHaveBeenCalled();
  });

  it("ignores rapid double-clicks on an async confirmation until it settles", async () => {
    const user = userEvent.setup();
    let resolveConfirm!: () => void;
    const asyncConfirm = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveConfirm = resolve;
        }),
    );

    render(
      <ConfirmationModal
        show={true}
        onConfirm={asyncConfirm}
        onCancel={mockOnCancel}
        title="Delete role"
        message='Delete the role "Editors"?'
        confirmLabel="Delete role"
      />,
    );

    const confirmBtn = screen.getByRole("button", { name: "Delete role" });
    await user.click(confirmBtn);
    expect(confirmBtn).toBeDisabled();
    await user.click(confirmBtn);
    expect(asyncConfirm).toHaveBeenCalledOnce();

    await act(async () => {
      resolveConfirm();
      await Promise.resolve();
    });
    expect(confirmBtn).toBeEnabled();
  });

  it("ignores a second synchronous click before the modal closes and resets on reopen", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <ConfirmationModal
        show={true}
        onConfirm={mockOnConfirm}
        onCancel={mockOnCancel}
        title="Delete role"
        message='Delete the role "Editors"?'
        confirmLabel="Delete role"
      />,
    );

    const confirmBtn = screen.getByRole("button", { name: "Delete role" });
    await user.click(confirmBtn);
    await user.click(confirmBtn);
    expect(mockOnConfirm).toHaveBeenCalledOnce();

    rerender(
      <ConfirmationModal
        show={false}
        onConfirm={mockOnConfirm}
        onCancel={mockOnCancel}
        title="Delete role"
        message='Delete the role "Editors"?'
        confirmLabel="Delete role"
      />,
    );
    rerender(
      <ConfirmationModal
        show={true}
        onConfirm={mockOnConfirm}
        onCancel={mockOnCancel}
        title="Delete role"
        message='Delete the role "Editors"?'
        confirmLabel="Delete role"
      />,
    );

    await user.click(screen.getByRole("button", { name: "Delete role" }));
    expect(mockOnConfirm).toHaveBeenCalledTimes(2);
  });
});
