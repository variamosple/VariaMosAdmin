import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  hasUnsavedInput,
  ResponseModel,
  useSession,
} from "@variamosple/variamos-components";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery as render } from "@/shared/tests/queryTestUtils";
import {
  countNotificationRecipients,
  dispatchNotification,
  queryRecipientRoles,
  searchRecipientUsers,
} from "../api/NotificationsAdminRepository";
import type { RecipientRole, RecipientUser } from "../domain/Recipient";
import { NotificationsAdminPage } from "./NotificationsAdminPage";

// The bounds stay those of the module
vi.mock("../api/NotificationsAdminRepository", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  countNotificationRecipients: vi.fn(),
  dispatchNotification: vi.fn(),
  queryRecipientRoles: vi.fn(),
  searchRecipientUsers: vi.fn(),
}));

const counted = (count: number) =>
  ({ data: { count } }) as Awaited<
    ReturnType<typeof countNotificationRecipients>
  >;

describe("NotificationsAdminPage Component Tests", () => {
  // As the admin gives them to a sender: the address masked (FEA-11)
  const mockUsers: RecipientUser[] = [
    {
      id: "user-1",
      user: "alice",
      name: "Alice Smith",
      email: "al•••@example.com",
    },
    {
      id: "user-2",
      user: "bob",
      name: "Bob Jones",
      email: "bo•••@example.com",
    },
  ];

  const mockRoles: RecipientRole[] = [
    { id: 1, name: "Administrator" },
    { id: 2, name: "Reviewer" },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useSession).mockReturnValue({
      user: {
        id: "admin",
        permissions: ["admin::notifications::dispatch"],
      },
    } as never);

    const usersResponse = new ResponseModel<RecipientUser[]>("success");
    usersResponse.data = mockUsers;
    vi.mocked(searchRecipientUsers).mockResolvedValue(usersResponse);

    const rolesResponse = new ResponseModel<RecipientRole[]>("success");
    rolesResponse.data = mockRoles;
    vi.mocked(queryRecipientRoles).mockResolvedValue(rolesResponse);
    vi.mocked(countNotificationRecipients).mockResolvedValue(counted(2));
  });

  const fillAndSubmit = async () => {
    await userEvent.type(
      await screen.findByLabelText("Notification Title"),
      "Maintenance",
    );
    await userEvent.type(
      screen.getByLabelText("Message Body"),
      "Platform offline tonight.",
    );
    await userEvent.click(screen.getByRole("button", { name: /Dispatch/i }));
  };

  it("says a notification being written is unsaved input (TRV-65)", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<NotificationsAdminPage />);
    await screen.findByLabelText(/Broadcast/i);
    expect(hasUnsavedInput()).toBe(false);

    await user.type(screen.getByLabelText("Message Body"), "Maintenance");

    expect(hasUnsavedInput()).toBe(true);
    unmount();
    expect(hasUnsavedInput()).toBe(false);
  });

  it("renders the page title and default audience options", async () => {
    render(<NotificationsAdminPage />);

    expect(
      screen.getByText("Manual Notifications Dashboard"),
    ).toBeInTheDocument();
    expect(await screen.findByLabelText(/Broadcast/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/By Role/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Specific Users/i)).toBeInTheDocument();
  });

  // The tab is named like the menu entry, not like the header bell
  it("names the tab after what the page does", async () => {
    render(<NotificationsAdminPage />);
    await screen.findByLabelText(/Broadcast/i);

    expect(document.title).toBe("Send notifications — VariaMos");
  });

  it("allows selecting by roles and toggling specific roles", async () => {
    render(<NotificationsAdminPage />);

    const roleRadio = await screen.findByLabelText(/By Role/i);
    await userEvent.click(roleRadio);

    await waitFor(() => {
      expect(screen.getByLabelText("Administrator")).toBeInTheDocument();
      expect(screen.getByLabelText("Reviewer")).toBeInTheDocument();
    });

    const adminCheck = screen.getByLabelText("Administrator");
    expect(adminCheck).not.toBeChecked();
    await userEvent.click(adminCheck);
    expect(adminCheck).toBeChecked();
  });

  // FEA-11: the dispatch permission alone offers the three audiences; the
  // roles and the accounts come from the routes of the recipients
  it("offers every audience to an account that may only dispatch", async () => {
    render(<NotificationsAdminPage />);

    expect(await screen.findByLabelText(/Broadcast/i)).toBeEnabled();
    expect(screen.getByLabelText(/By Role/i)).toBeEnabled();
    expect(screen.getByLabelText(/Specific Users/i)).toBeEnabled();
    expect(screen.queryByText(/needs roles::query/)).not.toBeInTheDocument();
    await waitFor(() => expect(queryRecipientRoles).toHaveBeenCalledTimes(1));
  });

  it("sends to the users chosen with the server search", async () => {
    vi.mocked(countNotificationRecipients).mockResolvedValue(counted(1));
    vi.mocked(dispatchNotification).mockResolvedValue(
      new ResponseModel<void>("dispatchNotification"),
    );
    render(<NotificationsAdminPage />);

    await userEvent.click(await screen.findByLabelText(/Specific Users/i));
    await userEvent.type(screen.getByRole("combobox"), "Alice");
    await userEvent.click(
      await screen.findByRole("option", { name: /Alice Smith/ }),
    );

    expect(
      screen.getByText("Alice Smith (al•••@example.com)"),
    ).toBeInTheDocument();
    expect(screen.getByRole("combobox")).toHaveValue("");

    await fillAndSubmit();
    await userEvent.click(
      await screen.findByRole("button", { name: "Send to 1 account" }),
    );

    await waitFor(() => {
      expect(dispatchNotification).toHaveBeenCalledWith(
        expect.objectContaining({ audience: "users", userIds: ["user-1"] }),
      );
    });
  });

  it("removes a chosen user", async () => {
    render(<NotificationsAdminPage />);

    await userEvent.click(await screen.findByLabelText(/Specific Users/i));
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(
      await screen.findByRole("option", { name: /Alice Smith/ }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Remove Alice Smith" }),
    );

    expect(
      screen.queryByText("Alice Smith (al•••@example.com)"),
    ).not.toBeInTheDocument();
  });

  it("shows a failed roles load and loads them again on Retry", async () => {
    vi.mocked(queryRecipientRoles).mockResolvedValueOnce(
      new ResponseModel<RecipientRole[]>("queryRoles").withError(
        500,
        "The roles could not be read.",
      ),
    );
    render(<NotificationsAdminPage />);

    await userEvent.click(await screen.findByLabelText(/By Role/i));
    expect(
      await screen.findByText("The roles could not be read."),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByLabelText("Administrator")).toBeInTheDocument();
  });

  it("says when only part of the roles is listed", async () => {
    const rolesResponse = new ResponseModel<RecipientRole[]>("queryRoles");
    rolesResponse.data = mockRoles;
    rolesResponse.totalCount = 120;
    vi.mocked(queryRecipientRoles).mockResolvedValue(rolesResponse);
    render(<NotificationsAdminPage />);

    await userEvent.click(await screen.findByLabelText(/By Role/i));

    expect(
      await screen.findByText("Only the first 2 of 120 roles are listed."),
    ).toBeInTheDocument();
  });

  it("submits the form successfully for broadcast audience", async () => {
    const dispatchResponse = new ResponseModel<void>("success");
    vi.mocked(dispatchNotification).mockResolvedValue(dispatchResponse);
    render(<NotificationsAdminPage />);

    // Fill title and message
    const titleInput = await screen.findByLabelText("Notification Title");
    const bodyInput = screen.getByLabelText("Message Body");
    await userEvent.type(titleInput, "Maintenance");
    await userEvent.type(bodyInput, "Platform offline tonight.");

    const submitBtn = screen.getByRole("button", { name: /Dispatch/i });
    await userEvent.click(submitBtn);
    await userEvent.click(
      await screen.findByRole("button", { name: "Send to 2 accounts" }),
    );

    await waitFor(() => {
      expect(dispatchNotification).toHaveBeenCalledWith({
        audience: "broadcast",
        title: "Maintenance",
        body: "Platform offline tonight.",
        roles: undefined,
        userIds: undefined,
        eventId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      });
      expect(
        screen.getByText("Notifications dispatched successfully!"),
      ).toBeInTheDocument();
    });
  });

  it("bounds the texts as the notification service does (FEA-13)", async () => {
    render(<NotificationsAdminPage />);

    const titleInput = await screen.findByLabelText("Notification Title");
    const bodyInput = screen.getByLabelText("Message Body");
    expect(titleInput).toHaveAttribute("maxlength", "1000");
    expect(bodyInput).toHaveAttribute("maxlength", "10000");
    expect(bodyInput).toHaveAccessibleDescription("0 / 10,000 characters");

    // A longer text set without typing, as a script could
    await userEvent.type(titleInput, "Maintenance");
    fireEvent.change(bodyInput, { target: { value: "a".repeat(10_001) } });
    expect(bodyInput).toHaveAccessibleDescription("10,001 / 10,000 characters");
    await userEvent.click(screen.getByRole("button", { name: /Dispatch/i }));

    expect(
      await screen.findByText(
        "The message may hold 10,000 characters at most.",
      ),
    ).toBeInTheDocument();
    expect(countNotificationRecipients).not.toHaveBeenCalled();
    expect(dispatchNotification).not.toHaveBeenCalled();
  });

  it("shows the message of a failed dispatch", async () => {
    const failed = new ResponseModel<void>("dispatchNotification").withError(
      500,
      "An unexpected error occurred. Please try again later.",
    );
    vi.mocked(dispatchNotification).mockResolvedValue(failed);
    render(<NotificationsAdminPage />);

    await userEvent.type(
      await screen.findByLabelText("Notification Title"),
      "Maintenance",
    );
    await userEvent.type(
      screen.getByLabelText("Message Body"),
      "Platform offline tonight.",
    );
    await userEvent.click(screen.getByRole("button", { name: /Dispatch/i }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Send to 2 accounts" }),
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "An unexpected error occurred. Please try again later.",
    );
    // Shown right above the button just clicked (UX-21)
    expect(alert.nextElementSibling).toContainElement(
      screen.getByRole("button", { name: /Dispatch/i }),
    );
    expect(
      screen.queryByText("Notifications dispatched successfully!"),
    ).not.toBeInTheDocument();
  });

  it.each([
    [
      "the message of an error",
      new Error("Connection reset"),
      "Connection reset",
    ],
    [
      "a fallback text for another value",
      "not an error",
      "An unexpected error occurred.",
    ],
  ])("shows %s when the dispatch throws", async (_, thrown, shown) => {
    vi.mocked(dispatchNotification).mockRejectedValue(thrown);
    render(<NotificationsAdminPage />);

    await userEvent.type(
      await screen.findByLabelText("Notification Title"),
      "Maintenance",
    );
    await userEvent.type(
      screen.getByLabelText("Message Body"),
      "Platform offline tonight.",
    );
    await userEvent.click(screen.getByRole("button", { name: /Dispatch/i }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Send to 2 accounts" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(shown);
  });

  describe("key of the message (EV-99)", () => {
    const failed = () =>
      new ResponseModel<void>("dispatchNotification").withError(
        500,
        "An unexpected error occurred. Please try again later.",
      );
    const confirm = async () =>
      userEvent.click(
        await screen.findByRole("button", { name: "Send to 2 accounts" }),
      );
    const sentKeys = () =>
      vi.mocked(dispatchNotification).mock.calls.map(([r]) => r.eventId);

    it("keeps the key when the same message is sent again after a failure", async () => {
      vi.mocked(dispatchNotification)
        .mockResolvedValueOnce(failed())
        .mockResolvedValueOnce(new ResponseModel<void>("success"));
      render(<NotificationsAdminPage />);

      await fillAndSubmit();
      await confirm();
      await screen.findByRole("alert");
      await userEvent.click(screen.getByRole("button", { name: /Dispatch/i }));
      await confirm();

      await screen.findByText("Notifications dispatched successfully!");
      const [first, second] = sentKeys();
      expect(first).toBeTruthy();
      expect(second).toBe(first);
    });

    it("gives a new key to a message changed after a failure", async () => {
      vi.mocked(dispatchNotification).mockResolvedValue(failed());
      render(<NotificationsAdminPage />);

      await fillAndSubmit();
      await confirm();
      await screen.findByRole("alert");
      await userEvent.type(screen.getByLabelText("Message Body"), " Sorry.");
      await userEvent.click(screen.getByRole("button", { name: /Dispatch/i }));
      await confirm();

      await waitFor(() => expect(sentKeys()).toHaveLength(2));
      const [first, second] = sentKeys();
      expect(second).not.toBe(first);
    });

    it("gives a new key to the next message once one is sent", async () => {
      vi.mocked(dispatchNotification).mockResolvedValue(
        new ResponseModel<void>("success"),
      );
      render(<NotificationsAdminPage />);

      await fillAndSubmit();
      await confirm();
      await screen.findByText("Notifications dispatched successfully!");
      // The form is empty after a success: the same text again is a new message
      await fillAndSubmit();
      await confirm();

      await waitFor(() => expect(sentKeys()).toHaveLength(2));
      const [first, second] = sentKeys();
      expect(second).not.toBe(first);
    });
  });

  describe("confirmation before sending (UX-02)", () => {
    it("names the notification and the number of accounts, and sends nothing on cancel", async () => {
      render(<NotificationsAdminPage />);
      await fillAndSubmit();

      const dialog = await screen.findByRole("dialog", {
        name: "Send notification",
      });
      expect(dialog).toHaveTextContent(
        'Send "Maintenance" to 2 accounts? A sent notification cannot be recalled.',
      );
      expect(countNotificationRecipients).toHaveBeenCalledWith(
        expect.objectContaining({ audience: "broadcast" }),
      );

      await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );
      expect(dispatchNotification).not.toHaveBeenCalled();
    });

    it("sends nothing when the recipients cannot be counted", async () => {
      vi.mocked(countNotificationRecipients).mockResolvedValue({
        errorCode: 500,
        message: "Counting failed.",
      } as Awaited<ReturnType<typeof countNotificationRecipients>>);
      render(<NotificationsAdminPage />);
      await fillAndSubmit();

      expect(await screen.findByText("Counting failed.")).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(dispatchNotification).not.toHaveBeenCalled();
    });

    it("sends nothing to an audience without any active account", async () => {
      vi.mocked(countNotificationRecipients).mockResolvedValue(counted(0));
      render(<NotificationsAdminPage />);
      await fillAndSubmit();

      expect(
        await screen.findByText("No active account matches this audience."),
      ).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(dispatchNotification).not.toHaveBeenCalled();
    });
  });
});
