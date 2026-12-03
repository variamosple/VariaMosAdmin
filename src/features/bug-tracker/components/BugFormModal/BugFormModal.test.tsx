import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { BugFormModal } from "./index";

describe("BugFormModal Component", () => {
  const mockOnHide = vi.fn();
  const mockOnSubmit = vi.fn();
  const sampleRepos = ["repo1", "repo2"];
  const sampleCategories = ["UI", "Backend", "Other"];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders nothing when show is false", () => {
    render(
      <BugFormModal
        show={false}
        onHide={mockOnHide}
        onSubmit={mockOnSubmit}
        repos={sampleRepos}
        categories={sampleCategories}
        isSubmitting={false}
      />,
    );
    expect(screen.queryByText("Report a New Bug")).not.toBeInTheDocument();
  });

  it("renders correctly in user mode", () => {
    render(
      <BugFormModal
        show={true}
        onHide={mockOnHide}
        onSubmit={mockOnSubmit}
        repos={sampleRepos}
        categories={sampleCategories}
        isSubmitting={false}
        mode="user"
      />,
    );
    expect(screen.getByText("Report a New Bug")).toBeInTheDocument();
    expect(screen.getByLabelText(/Title \*/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Description \*/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Category \*/i)).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Target Repository/i),
    ).not.toBeInTheDocument();
  });

  it("renders correctly in admin mode", () => {
    render(
      <BugFormModal
        show={true}
        onHide={mockOnHide}
        onSubmit={mockOnSubmit}
        repos={sampleRepos}
        categories={sampleCategories}
        isSubmitting={false}
        mode="admin"
      />,
    );
    expect(screen.getByText("Report a GitHub Bug")).toBeInTheDocument();
    expect(screen.getByLabelText(/Title \*/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Description \*/i)).toBeInTheDocument();
    expect(
      screen.getByLabelText(/Target Repository \(GitHub\) \*/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Priority \*/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Category \*/i)).not.toBeInTheDocument();
  });

  it("shows validation errors for required fields in user mode", async () => {
    render(
      <BugFormModal
        show={true}
        onHide={mockOnHide}
        onSubmit={mockOnSubmit}
        repos={sampleRepos}
        categories={sampleCategories}
        isSubmitting={false}
        mode="user"
      />,
    );

    fireEvent.submit(screen.getByRole("button", { name: "Report Bug" }));

    expect(await screen.findByText("Title is required")).toBeInTheDocument();
    expect(
      await screen.findByText("Description is required"),
    ).toBeInTheDocument();
    expect(mockOnSubmit).not.toHaveBeenCalled();
  });

  it("shows validation errors for required fields in admin mode", async () => {
    render(
      <BugFormModal
        show={true}
        onHide={mockOnHide}
        onSubmit={mockOnSubmit}
        repos={sampleRepos}
        categories={sampleCategories}
        isSubmitting={false}
        mode="admin"
      />,
    );

    fireEvent.submit(
      screen.getByRole("button", { name: "Create public GitHub issue" }),
    );

    expect(await screen.findByText("Title is required")).toBeInTheDocument();
    expect(
      await screen.findByText("Description is required"),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Target repository is required"),
    ).toBeInTheDocument();
    expect(mockOnSubmit).not.toHaveBeenCalled();
  });

  it("submits valid form data in user mode", async () => {
    render(
      <BugFormModal
        show={true}
        onHide={mockOnHide}
        onSubmit={mockOnSubmit}
        repos={sampleRepos}
        categories={sampleCategories}
        isSubmitting={false}
        mode="user"
      />,
    );

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Title \*/i), "Test Bug Title");
    await user.type(
      screen.getByLabelText(/Description \*/i),
      "Test Description content",
    );
    await user.selectOptions(screen.getByLabelText(/Category \*/i), "Backend");
    await user.selectOptions(
      screen.getByLabelText("Component"),
      "microservice",
    );

    fireEvent.submit(screen.getByRole("button", { name: "Report Bug" }));

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Test Bug Title",
          description: "Test Description content",
          category: "Backend",
          component: "microservice",
        }),
        undefined,
      );
    });
  });

  it("submits valid form data with file attachment", async () => {
    render(
      <BugFormModal
        show={true}
        onHide={mockOnHide}
        onSubmit={mockOnSubmit}
        repos={sampleRepos}
        categories={sampleCategories}
        isSubmitting={false}
        mode="user"
      />,
    );

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Title \*/i), "Test Bug Title");
    await user.type(
      screen.getByLabelText(/Description \*/i),
      "Test Description content",
    );

    const file = new File(["dummy content"], "screenshot.png", {
      type: "image/png",
    });
    const fileInput = screen.getByLabelText(/Attachment \(Optional\)/i);

    // Simulate file upload
    await user.upload(fileInput, file);

    fireEvent.submit(screen.getByRole("button", { name: "Report Bug" }));

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Test Bug Title",
          description: "Test Description content",
        }),
        file,
      );
    });
  });

  it("shows the chosen file and lets the user remove it", async () => {
    render(
      <BugFormModal
        show={true}
        onHide={mockOnHide}
        onSubmit={mockOnSubmit}
        repos={sampleRepos}
        categories={sampleCategories}
        isSubmitting={false}
        mode="user"
      />,
    );

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Title \*/i), "Title");
    await user.type(screen.getByLabelText(/Description \*/i), "Content");
    const fileInput = screen.getByLabelText(
      /Attachment \(Optional\)/i,
    ) as HTMLInputElement;
    await user.upload(
      fileInput,
      new File(["x"], "screenshot.png", { type: "image/png" }),
    );

    expect(
      screen.getByText("Selected file: screenshot.png"),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Remove the file screenshot.png" }),
    );
    expect(
      screen.queryByText("Selected file: screenshot.png"),
    ).not.toBeInTheDocument();
    expect(fileInput.value).toBe("");

    fireEvent.submit(screen.getByRole("button", { name: "Report Bug" }));
    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Title" }),
        undefined,
      );
    });
  });

  it("keeps no file the service would refuse, and says why (FEA-18)", async () => {
    render(
      <BugFormModal
        show={true}
        onHide={mockOnHide}
        onSubmit={mockOnSubmit}
        repos={sampleRepos}
        categories={sampleCategories}
        isSubmitting={false}
        mode="user"
      />,
    );
    const fileInput = screen.getByLabelText(/Attachment \(Optional\)/i);
    expect(fileInput).toHaveAttribute(
      "accept",
      expect.stringContaining(".png"),
    );

    const big = new File(["x"], "capture.png", { type: "image/png" });
    Object.defineProperty(big, "size", { value: 6 * 1024 * 1024 });
    await userEvent.upload(fileInput, big);

    expect(
      screen.getByText("The file exceeds the 5 MB limit."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Selected file/)).not.toBeInTheDocument();
  });

  it("shows the error of the last submission inside the form", () => {
    render(
      <BugFormModal
        show={true}
        onHide={mockOnHide}
        onSubmit={mockOnSubmit}
        repos={sampleRepos}
        categories={sampleCategories}
        isSubmitting={false}
        error="Creation failed"
      />,
    );
    expect(screen.getByRole("dialog")).toHaveTextContent("Creation failed");
  });

  it("calls onHide when Cancel button is clicked", async () => {
    render(
      <BugFormModal
        show={true}
        onHide={mockOnHide}
        onSubmit={mockOnSubmit}
        repos={sampleRepos}
        categories={sampleCategories}
        isSubmitting={false}
      />,
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mockOnHide).toHaveBeenCalledTimes(1);
  });

  describe("closing (UX-08)", () => {
    const renderOpen = (isSubmitting = false) =>
      render(
        <BugFormModal
          show={true}
          onHide={mockOnHide}
          onSubmit={mockOnSubmit}
          repos={sampleRepos}
          categories={sampleCategories}
          isSubmitting={isSubmitting}
        />,
      );

    it("closes at once on Escape when nothing was typed", async () => {
      renderOpen();

      await userEvent.keyboard("{Escape}");

      expect(mockOnHide).toHaveBeenCalledOnce();
    });

    it("asks before Cancel drops a written report", async () => {
      renderOpen();
      await userEvent.type(screen.getByLabelText(/Title \*/i), "Crash");

      await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(mockOnHide).not.toHaveBeenCalled();
      await userEvent.click(
        screen.getByRole("button", { name: "Keep editing" }),
      );

      expect(mockOnHide).not.toHaveBeenCalled();
      expect(screen.getByLabelText(/Title \*/i)).toHaveValue("Crash");
    });

    it("cannot be closed while sending", async () => {
      renderOpen(true);

      await userEvent.keyboard("{Escape}");

      expect(mockOnHide).not.toHaveBeenCalled();
    });
  });
});
