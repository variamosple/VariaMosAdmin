import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { HttpResponse, http } from "msw";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { server } from "@/shared/tests/mocks/server";
import * as BugRepository from "../../api/BugRepository";
import type { Bug } from "../../domain/Bug";
import { BugApprovalModal } from "./index";

// Mock @variamosple/variamos-components to avoid ESM import errors when BugRepository is loaded
vi.mock("@variamosple/variamos-components", async () => {
  return {
    // The unsaved input and the discard confirmation of the forms
    ...(await (
      await import("@/shared/tests/mocks/variamosComponents")
    ).formInput()),
    withPageVisit: <T,>(component: T) => component,
    ResponseModel: class ResponseModel<T> {
      errorCode?: number;
      message?: string;
      data?: T;
      type: string;
      constructor(type: string) {
        this.type = type;
      }
      withError(code: number, msg: string) {
        this.errorCode = code;
        this.message = msg;
        return this;
      }
    },
  };
});

const apiTarget = (path: string) => {
  const base = AppConfig.ADMIN_API_URL || "";
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
};

describe("BugApprovalModal Component", () => {
  const mockOnConfirmApprove = vi.fn();
  const mockOnHide = vi.fn();
  const sampleRepos = ["repo1", "repo2"];
  const sampleCategories = ["UI", "Backend", "Other"];

  const sampleBug: Bug = {
    id: "bug-123",
    title: "Old Title",
    description: "Old Description",
    priority: "low",
    category: "UI",
    githubRepo: "repo1",
    attachments: [
      {
        id: 1,
        filePath: "/path/to/att1.jpg",
        fileType: "image/jpeg",
        bugId: "bug-123",
      },
    ],
  };

  let uploadAttachmentParams: { bugId: string }[] = [];
  let deleteAttachmentParams: string[] = [];

  beforeEach(() => {
    vi.clearAllMocks();
    uploadAttachmentParams = [];
    deleteAttachmentParams = [];

    server.use(
      http.post(apiTarget("/bugs/:bugId/attachments"), ({ params }) => {
        uploadAttachmentParams.push({ bugId: params.bugId as string });
        return HttpResponse.json({
          data: {
            id: 2,
            filePath: "/path/to/att2.png",
            fileType: "image/png",
            bugId: params.bugId as string,
          },
        });
      }),
      http.delete(
        apiTarget("/bugs/attachments/:attachmentId"),
        ({ params }) => {
          deleteAttachmentParams.push(params.attachmentId as string);
          return HttpResponse.json({ data: null });
        },
      ),
    );
  });

  it("renders nothing when bug is null", () => {
    render(
      <BugApprovalModal
        show={true}
        bug={null}
        onHide={mockOnHide}
        onConfirmApprove={mockOnConfirmApprove}
        repos={sampleRepos}
        categories={sampleCategories}
      />,
    );
    expect(
      screen.queryByText("Review and Approve Local Bug"),
    ).not.toBeInTheDocument();
  });

  it("renders nothing when show is false", () => {
    render(
      <BugApprovalModal
        show={false}
        bug={sampleBug}
        onHide={mockOnHide}
        onConfirmApprove={mockOnConfirmApprove}
        repos={sampleRepos}
        categories={sampleCategories}
      />,
    );
    expect(
      screen.queryByText("Review and Approve Local Bug"),
    ).not.toBeInTheDocument();
  });

  it("renders correctly with bug details", () => {
    render(
      <BugApprovalModal
        show={true}
        bug={sampleBug}
        onHide={mockOnHide}
        onConfirmApprove={mockOnConfirmApprove}
        repos={sampleRepos}
        categories={sampleCategories}
      />,
    );

    expect(
      screen.getByText("Review and Approve Local Bug"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Title \*/i)).toHaveValue("Old Title");
    expect(screen.getByLabelText(/Description \*/i)).toHaveValue(
      "Old Description",
    );
    expect(screen.getByLabelText(/Target Repository/i)).toHaveValue("repo1");
    expect(screen.getByLabelText(/Priority \*/i)).toHaveValue("low");
    expect(screen.getByLabelText(/Category \*/i)).toHaveValue("UI");

    // Check attachment rendered
    expect(screen.getByText("att1.jpg (image/jpeg)")).toBeInTheDocument();
  });

  it("requires title, description, and githubRepo on submit", async () => {
    render(
      <BugApprovalModal
        show={true}
        bug={sampleBug}
        onHide={mockOnHide}
        onConfirmApprove={mockOnConfirmApprove}
        repos={sampleRepos}
        categories={sampleCategories}
      />,
    );

    // Empty fields
    const user = userEvent.setup();
    await user.clear(screen.getByLabelText(/Title \*/i));
    await user.clear(screen.getByLabelText(/Description \*/i));
    await user.selectOptions(screen.getByLabelText(/Target Repository/i), "");

    fireEvent.submit(
      screen.getByRole("button", { name: "Approve & Send to GitHub" }),
    );

    expect(await screen.findByText("Title is required")).toBeInTheDocument();
    expect(
      await screen.findByText("Description is required"),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("GitHub repository is required"),
    ).toBeInTheDocument();
    expect(mockOnConfirmApprove).not.toHaveBeenCalled();
  });

  it("submits the form successfully and calls onConfirmApprove", async () => {
    mockOnConfirmApprove.mockResolvedValueOnce(undefined);

    render(
      <BugApprovalModal
        show={true}
        bug={sampleBug}
        onHide={mockOnHide}
        onConfirmApprove={mockOnConfirmApprove}
        repos={sampleRepos}
        categories={sampleCategories}
      />,
    );

    // Update some values
    const user = userEvent.setup();
    await user.clear(screen.getByLabelText(/Title \*/i));
    await user.type(screen.getByLabelText(/Title \*/i), "Approved Title");
    await user.type(
      screen.getByLabelText(/Status Change Comment/i),
      "Review note",
    );
    await user.selectOptions(screen.getByLabelText(/Priority \*/i), "critical");
    await user.selectOptions(screen.getByLabelText("Component"), "model");

    fireEvent.submit(
      screen.getByRole("button", { name: "Approve & Send to GitHub" }),
    );

    // Nothing is published before the explicit confirmation
    const publishBtn = await screen.findByRole("button", {
      name: "Publish to GitHub",
    });
    expect(mockOnConfirmApprove).not.toHaveBeenCalled();
    expect(screen.getByText(/visible to anyone/i)).toHaveTextContent("repo1");
    expect(screen.getByLabelText(/Title \*/i)).toBeDisabled();
    await user.click(publishBtn);

    await waitFor(() => {
      expect(mockOnConfirmApprove).toHaveBeenCalledWith("bug-123", {
        status: "open",
        comment: "Review note",
        title: "Approved Title",
        description: "Old Description",
        priority: "critical",
        category: "UI",
        githubRepo: "repo1",
        component: "model",
      });
    });

    await waitFor(() => {
      expect(mockOnHide).toHaveBeenCalledTimes(1);
    });
  });

  it("handles file upload successfully", async () => {
    render(
      <BugApprovalModal
        show={true}
        bug={sampleBug}
        onHide={mockOnHide}
        onConfirmApprove={mockOnConfirmApprove}
        repos={sampleRepos}
        categories={sampleCategories}
      />,
    );

    const file = new File(["foo"], "att2.png", { type: "image/png" });
    const fileInput = screen.getByLabelText(
      /Add attachment/i,
    ) as HTMLInputElement;

    // Trigger upload
    const user = userEvent.setup();
    await user.upload(fileInput, file);

    expect(uploadAttachmentParams[0]).toEqual({ bugId: "bug-123" });

    // New attachment should appear in document
    await screen.findByText("att2.png (image/png)");
  });

  it("handles file deletion successfully", async () => {
    render(
      <BugApprovalModal
        show={true}
        bug={sampleBug}
        onHide={mockOnHide}
        onConfirmApprove={mockOnConfirmApprove}
        repos={sampleRepos}
        categories={sampleCategories}
      />,
    );

    const user = userEvent.setup();

    // First click asks; "Keep" cancels without a request
    await user.click(
      screen.getByRole("button", { name: "Delete attachment att1.jpg" }),
    );
    await user.click(screen.getByRole("button", { name: "Keep" }));
    expect(deleteAttachmentParams).toEqual([]);

    await user.click(
      screen.getByRole("button", { name: "Delete attachment att1.jpg" }),
    );
    await user.click(
      screen.getByRole("button", { name: /^Delete attachment$/ }),
    );

    expect(deleteAttachmentParams[0]).toBe("1");

    await waitFor(() => {
      expect(
        screen.queryByText("att1.jpg (image/jpeg)"),
      ).not.toBeInTheDocument();
    });
  });

  it("opens the file picker from a keyboard-reachable button", async () => {
    render(
      <BugApprovalModal
        show={true}
        bug={sampleBug}
        onHide={mockOnHide}
        onConfirmApprove={mockOnConfirmApprove}
        repos={sampleRepos}
        categories={sampleCategories}
      />,
    );

    const input = screen.getByLabelText(/Add attachment/i) as HTMLInputElement;
    const pickerSpy = vi.spyOn(input, "click");
    screen.getByRole("button", { name: /Add attachment/i }).focus();

    const user = userEvent.setup();
    await user.keyboard("{Enter}");

    expect(pickerSpy).toHaveBeenCalledTimes(1);
  });

  it("shows error alert if upload or deletion fails", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    server.use(
      http.post(apiTarget("/bugs/:bugId/attachments"), () => {
        return HttpResponse.json(
          { errorCode: 400, message: "Server error occurred" },
          { status: 400 },
        );
      }),
    );

    render(
      <BugApprovalModal
        show={true}
        bug={sampleBug}
        onHide={mockOnHide}
        onConfirmApprove={mockOnConfirmApprove}
        repos={sampleRepos}
        categories={sampleCategories}
      />,
    );

    const file = new File(["foo"], "att2.png", { type: "image/png" });
    const fileInput = screen.getByLabelText(
      /Add attachment/i,
    ) as HTMLInputElement;

    const user = userEvent.setup();
    await user.upload(fileInput, file);

    expect(
      await screen.findByText("Server error occurred"),
    ).toBeInTheDocument();

    consoleErrorSpy.mockRestore();
  });

  it("shows the message of an approval that threw", async () => {
    mockOnConfirmApprove.mockRejectedValueOnce(new Error("Approval refused"));

    render(
      <BugApprovalModal
        show={true}
        bug={sampleBug}
        onHide={mockOnHide}
        onConfirmApprove={mockOnConfirmApprove}
        repos={sampleRepos}
        categories={sampleCategories}
      />,
    );

    fireEvent.submit(
      screen.getByRole("button", { name: "Approve & Send to GitHub" }),
    );
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Publish to GitHub" }),
    );

    expect(await screen.findByText("Approval refused")).toBeInTheDocument();
    expect(mockOnHide).not.toHaveBeenCalled();
  });

  it("shows a fallback text when an upload throws something else than an error", async () => {
    const uploadSpy = vi
      .spyOn(BugRepository, "uploadAttachment")
      .mockRejectedValueOnce("not an error");

    render(
      <BugApprovalModal
        show={true}
        bug={sampleBug}
        onHide={mockOnHide}
        onConfirmApprove={mockOnConfirmApprove}
        repos={sampleRepos}
        categories={sampleCategories}
      />,
    );

    const file = new File(["foo"], "att2.png", { type: "image/png" });
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText(/Add attachment/i), file);

    expect(await screen.findByText("Upload error")).toBeInTheDocument();
    uploadSpy.mockRestore();
  });

  it("shows the message of a deletion that threw", async () => {
    const deleteSpy = vi
      .spyOn(BugRepository, "deleteAttachment")
      .mockRejectedValueOnce(new Error("Disk full"));

    render(
      <BugApprovalModal
        show={true}
        bug={sampleBug}
        onHide={mockOnHide}
        onConfirmApprove={mockOnConfirmApprove}
        repos={sampleRepos}
        categories={sampleCategories}
      />,
    );

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: "Delete attachment att1.jpg" }),
    );
    await user.click(
      screen.getByRole("button", { name: /^Delete attachment$/ }),
    );

    expect(await screen.findByText("Disk full")).toBeInTheDocument();
    expect(screen.getByText("att1.jpg (image/jpeg)")).toBeInTheDocument();
    deleteSpy.mockRestore();
  });

  describe("closing (UX-08)", () => {
    const renderOpen = () =>
      render(
        <BugApprovalModal
          show={true}
          bug={sampleBug}
          onHide={mockOnHide}
          onConfirmApprove={mockOnConfirmApprove}
          repos={sampleRepos}
          categories={sampleCategories}
        />,
      );

    it("reads the list again after an attachment changed, even on cancel (FEA-17)", async () => {
      const onAttachmentsChanged = vi.fn();
      render(
        <BugApprovalModal
          show={true}
          bug={sampleBug}
          onHide={mockOnHide}
          onAttachmentsChanged={onAttachmentsChanged}
          onConfirmApprove={mockOnConfirmApprove}
          repos={sampleRepos}
          categories={sampleCategories}
        />,
      );
      await userEvent.upload(
        screen.getByLabelText(/Add attachment/i),
        new File(["foo"], "att2.png", { type: "image/png" }),
      );
      await screen.findByText("att2.png (image/png)");

      await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

      expect(onAttachmentsChanged).toHaveBeenCalledOnce();
      expect(mockOnHide).toHaveBeenCalledOnce();
    });

    it("does not read the list again when no attachment changed", async () => {
      const onAttachmentsChanged = vi.fn();
      render(
        <BugApprovalModal
          show={true}
          bug={sampleBug}
          onHide={mockOnHide}
          onAttachmentsChanged={onAttachmentsChanged}
          onConfirmApprove={mockOnConfirmApprove}
          repos={sampleRepos}
          categories={sampleCategories}
        />,
      );
      await screen.findByDisplayValue("Old Title");

      await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

      expect(onAttachmentsChanged).not.toHaveBeenCalled();
    });

    it("refuses a file the service refuses, without sending it (FEA-18)", async () => {
      renderOpen();
      const input = screen.getByLabelText(/Add attachment/i);
      expect(input).toHaveAttribute("accept", expect.stringContaining(".pdf"));

      // The picker may still offer every file
      await userEvent.upload(
        input,
        new File(["foo"], "notes.docx", { type: "application/zip" }),
        { applyAccept: false },
      );

      expect(
        await screen.findByText(
          "Unsupported file type. Allowed: PNG, JPEG, GIF, WebP, PDF, TXT, LOG.",
        ),
      ).toBeInTheDocument();
      expect(uploadAttachmentParams).toEqual([]);
    });

    it("bounds the title as the report form does (FEA-18)", async () => {
      renderOpen();
      expect(await screen.findByDisplayValue("Old Title")).toBeInTheDocument();
      const title = screen.getByLabelText("Title *");
      fireEvent.change(title, { target: { value: "t".repeat(101) } });
      fireEvent.change(screen.getByLabelText(/Description/), {
        target: { value: "Steps" },
      });
      await userEvent.click(
        screen.getByRole("button", { name: /Approve|Publish|Create/i }),
      );

      expect(
        await screen.findByText("Title must not exceed 100 characters"),
      ).toBeInTheDocument();
      expect(mockOnConfirmApprove).not.toHaveBeenCalled();
    });

    it("closes at once when the review is unchanged", async () => {
      renderOpen();
      await screen.findByDisplayValue("Old Title");

      await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

      expect(mockOnHide).toHaveBeenCalledOnce();
    });

    it("asks before dropping an edited review", async () => {
      renderOpen();
      const title = await screen.findByDisplayValue("Old Title");
      await userEvent.type(title, " (checked)");

      await userEvent.keyboard("{Escape}");
      expect(mockOnHide).not.toHaveBeenCalled();
      await userEvent.click(screen.getByRole("button", { name: "Discard" }));

      expect(mockOnHide).toHaveBeenCalledOnce();
    });
  });
});
