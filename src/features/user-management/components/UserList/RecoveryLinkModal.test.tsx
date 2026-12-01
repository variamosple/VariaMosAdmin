import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { HttpResponse, http } from "msw";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { server } from "@/shared/tests/mocks/server";
import { RecoveryLinkModal } from "./RecoveryLinkModal";

// Mock @variamosple/variamos-components to prevent ESM SyntaxError
vi.mock("@variamosple/variamos-components", async () => {
  return {
    ResponseModel: class ResponseModel<T = undefined> {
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

// Mock ToastContext
const mockPushToast = vi.fn();
vi.mock("@/shared/context/ToastContext", async () => ({
  useToast: () => ({
    pushToast: mockPushToast,
  }),
}));

const apiTarget = (path: string) => {
  const base = AppConfig.ADMIN_API_URL || "";
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
};

describe("RecoveryLinkModal Component", () => {
  const mockOnHide = vi.fn();
  const mockUser = {
    id: "user-123",
    user: "bob",
    name: "Bob Smith",
    email: "bob@smith.com",
    isEnabled: true,
    isDeleted: false,
    createdAt: new Date(),
  };

  let recoveryLinkCalled = 0;
  let delayRecoveryQuery = false;
  let resolveRecoveryPromise: (value: Response) => void;
  let isRecoveryError = false;

  beforeEach(() => {
    vi.clearAllMocks();
    recoveryLinkCalled = 0;
    delayRecoveryQuery = false;
    isRecoveryError = false;

    // No clipboard of our own: userEvent.setup() puts its stub on navigator
    // and removes it after each test

    server.use(
      http.post(apiTarget("/v1/users/:userId/recovery-link"), () => {
        recoveryLinkCalled++;
        if (isRecoveryError) {
          return HttpResponse.json({
            errorCode: 400,
            message: "Unable to generate link",
          });
        }
        if (delayRecoveryQuery) {
          return new Promise((resolve) => {
            resolveRecoveryPromise = resolve;
          });
        }
        return HttpResponse.json({
          data: { recoveryUrl: "https://variamos.com/recover?token=xyz" },
        });
      }),
    );
  });

  it("does not render when show is false", () => {
    render(
      <RecoveryLinkModal user={mockUser} show={false} onHide={mockOnHide} />,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders user information and a button to generate link", () => {
    render(
      <RecoveryLinkModal user={mockUser} show={true} onHide={mockOnHide} />,
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Bob Smith")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /generate secure link/i }),
    ).toBeInTheDocument();
  });

  it("handles link generation successfully and displays the recovery link", async () => {
    delayRecoveryQuery = true;
    const user = userEvent.setup();
    render(
      <RecoveryLinkModal user={mockUser} show={true} onHide={mockOnHide} />,
    );

    const generateBtn = screen.getByRole("button", {
      name: /generate secure link/i,
    });
    await user.click(generateBtn);

    // Should show loader/spinner first
    expect(screen.getByText("Generating link...")).toBeInTheDocument();

    await act(async () => {
      resolveRecoveryPromise(
        HttpResponse.json({
          data: { recoveryUrl: "https://variamos.com/recover?token=xyz" },
        }),
      );
    });

    await waitFor(() => {
      expect(recoveryLinkCalled).toBe(1);
    });
    expect(
      await screen.findByDisplayValue("https://variamos.com/recover?token=xyz"),
    ).toBeInTheDocument();
  });

  it("handles copy to clipboard functionality", async () => {
    const user = userEvent.setup();
    const writeTextSpy = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue(undefined);

    render(
      <RecoveryLinkModal user={mockUser} show={true} onHide={mockOnHide} />,
    );

    const generateBtn = screen.getByRole("button", {
      name: /generate secure link/i,
    });
    await user.click(generateBtn);

    await waitFor(() => {
      expect(
        screen.getByDisplayValue("https://variamos.com/recover?token=xyz"),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Copy link" }));

    expect(writeTextSpy).toHaveBeenCalledWith(
      "https://variamos.com/recover?token=xyz",
    );
    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Link copied",
        variant: "success",
      }),
    );
    expect(screen.getByText("Copied to clipboard!")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Link copied" }),
    ).toBeInTheDocument();
  });

  it("says the copy failed when the browser refuses it", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(
      new DOMException("Document is not focused.", "NotAllowedError"),
    );

    render(
      <RecoveryLinkModal user={mockUser} show={true} onHide={mockOnHide} />,
    );
    await user.click(
      screen.getByRole("button", { name: /generate secure link/i }),
    );
    await screen.findByDisplayValue("https://variamos.com/recover?token=xyz");

    await user.click(screen.getByRole("button", { name: "Copy link" }));

    await waitFor(() =>
      expect(mockPushToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Copy failed", variant: "danger" }),
      ),
    );
    expect(mockPushToast).not.toHaveBeenCalledWith(
      expect.objectContaining({ title: "Link copied" }),
    );
    expect(screen.queryByText("Copied to clipboard!")).not.toBeInTheDocument();
  });

  // FEB-01: the window is mounted once for the whole list
  describe("when it is opened again", () => {
    const otherUser = {
      ...mockUser,
      id: "user-456",
      user: "alice",
      name: "Alice Doe",
      email: "alice@doe.com",
    };
    const link = "https://variamos.com/recover?token=xyz";

    it("shows no link of the previous account to the next one", async () => {
      const user = userEvent.setup();
      const { rerender } = render(
        <RecoveryLinkModal user={mockUser} show={true} onHide={mockOnHide} />,
      );
      await user.click(
        screen.getByRole("button", { name: /generate secure link/i }),
      );
      await screen.findByDisplayValue(link);

      await user.click(screen.getByText("Close", { selector: "button" }));
      expect(mockOnHide).toHaveBeenCalledTimes(1);
      rerender(
        <RecoveryLinkModal user={mockUser} show={false} onHide={mockOnHide} />,
      );
      rerender(
        <RecoveryLinkModal user={otherUser} show={true} onHide={mockOnHide} />,
      );

      expect(screen.getByText("Alice Doe")).toBeInTheDocument();
      expect(screen.queryByDisplayValue(link)).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /generate secure link/i }),
      ).toBeInTheDocument();
    });

    it("forgets the link once closed, even for the same account", async () => {
      const user = userEvent.setup();
      const { rerender } = render(
        <RecoveryLinkModal user={mockUser} show={true} onHide={mockOnHide} />,
      );
      await user.click(
        screen.getByRole("button", { name: /generate secure link/i }),
      );
      await screen.findByDisplayValue(link);

      await user.click(screen.getByText("Close", { selector: "button" }));
      rerender(
        <RecoveryLinkModal user={mockUser} show={false} onHide={mockOnHide} />,
      );
      rerender(
        <RecoveryLinkModal user={mockUser} show={true} onHide={mockOnHide} />,
      );

      expect(screen.queryByDisplayValue(link)).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /generate secure link/i }),
      ).toBeInTheDocument();
    });

    it("drops a link that arrives after the window was closed", async () => {
      delayRecoveryQuery = true;
      const user = userEvent.setup();
      const { rerender } = render(
        <RecoveryLinkModal user={mockUser} show={true} onHide={mockOnHide} />,
      );
      await user.click(
        screen.getByRole("button", { name: /generate secure link/i }),
      );
      expect(screen.getByText("Generating link...")).toBeInTheDocument();

      await user.keyboard("{Escape}");
      expect(mockOnHide).toHaveBeenCalledTimes(1);
      rerender(
        <RecoveryLinkModal user={mockUser} show={false} onHide={mockOnHide} />,
      );
      rerender(
        <RecoveryLinkModal user={otherUser} show={true} onHide={mockOnHide} />,
      );
      await act(async () => {
        resolveRecoveryPromise(
          HttpResponse.json({ data: { recoveryUrl: link } }),
        );
      });

      await waitFor(() => expect(recoveryLinkCalled).toBe(1));
      expect(screen.queryByDisplayValue(link)).not.toBeInTheDocument();
      expect(screen.queryByText("Generating link...")).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /generate secure link/i }),
      ).toBeInTheDocument();
    });
  });

  it("handles generation error response", async () => {
    const user = userEvent.setup();
    isRecoveryError = true;

    render(
      <RecoveryLinkModal user={mockUser} show={true} onHide={mockOnHide} />,
    );

    const generateBtn = screen.getByRole("button", {
      name: /generate secure link/i,
    });
    await user.click(generateBtn);

    await waitFor(() => {
      expect(mockPushToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Generation error",
          message: "Unable to generate link",
          variant: "danger",
        }),
      );
    });
  });
});
