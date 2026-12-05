import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResponseModel } from "@variamosple/variamos-components";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { searchRecipientUsers } from "../../api/NotificationsAdminRepository";
import type { RecipientUser } from "../../domain/Recipient";
import { UserRecipientPicker } from "./index";

vi.mock("../../api/NotificationsAdminRepository", () => ({
  searchRecipientUsers: vi.fn(),
  RECIPIENT_SEARCH_MAX: 100,
  RECIPIENT_USERS_PAGE_SIZE: 20,
}));

// As the admin gives it: an active account, its address masked (FEA-11)
const user = (id: string, name: string): RecipientUser => ({
  id,
  user: id,
  name,
  email: `${id.slice(0, 2)}•••@example.com`,
});

const answer = (users: RecipientUser[]) => {
  const response = new ResponseModel<RecipientUser[]>("searchRecipients");
  response.data = users;
  return response;
};

const alice = user("alice", "Alice Smith");
const bob = user("bob", "Bob Jones");

describe("UserRecipientPicker", () => {
  const onAdd = vi.fn();
  const onRemove = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(searchRecipientUsers).mockResolvedValue(answer([alice, bob]));
  });

  const renderPicker = (selected: RecipientUser[] = []) =>
    render(
      <>
        <UserRecipientPicker
          selected={selected}
          onAdd={onAdd}
          onRemove={onRemove}
        />
        <button type="button">Elsewhere</button>
      </>,
    );

  it("searches the accounts on the server with the typed text (UX-03)", async () => {
    // The 250th account is not in any first page: only the search finds it
    vi.mocked(searchRecipientUsers).mockImplementation(async (search) =>
      answer(search === "user250" ? [user("user250", "Account 250")] : []),
    );
    renderPicker();

    await userEvent.type(screen.getByRole("combobox"), "user250");

    expect(
      await screen.findByRole("option", { name: /Account 250/ }),
    ).toBeInTheDocument();
    expect(vi.mocked(searchRecipientUsers)).toHaveBeenLastCalledWith("user250");
  });

  it("does not offer the accounts already chosen", async () => {
    renderPicker([bob]);

    await userEvent.click(screen.getByRole("combobox"));

    expect(
      await screen.findByRole("option", { name: /Alice Smith/ }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByText("1 user found")).toBeInTheDocument();
  });

  it("adds an account with the arrow keys and Enter", async () => {
    renderPicker();
    const field = screen.getByRole("combobox");

    await userEvent.click(field);
    await screen.findByRole("option", { name: /Alice Smith/ });
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");

    expect(field).toHaveAttribute(
      "aria-activedescendant",
      screen.getByRole("option", { name: /Bob Jones/ }).id,
    );
    await userEvent.keyboard("{Enter}");

    expect(onAdd).toHaveBeenCalledWith(bob);
    expect(field).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("closes the list on Escape, keeping the focus in the field", async () => {
    renderPicker();
    const field = screen.getByRole("combobox");

    await userEvent.click(field);
    expect(field).toHaveAttribute("aria-expanded", "true");
    await userEvent.keyboard("{Escape}");

    expect(field).toHaveAttribute("aria-expanded", "false");
    expect(field).toHaveFocus();
  });

  it("closes the list on a click outside", async () => {
    renderPicker();
    await userEvent.click(screen.getByRole("combobox"));
    expect(await screen.findByRole("listbox")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Elsewhere" }));

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("adds an account with the mouse", async () => {
    renderPicker();
    await userEvent.click(screen.getByRole("combobox"));

    await userEvent.click(
      await screen.findByRole("option", { name: /Alice Smith/ }),
    );

    expect(onAdd).toHaveBeenCalledWith(alice);
  });

  it("shows a failed search and searches again on Retry", async () => {
    vi.mocked(searchRecipientUsers).mockResolvedValueOnce(
      new ResponseModel<RecipientUser[]>("searchRecipients").withError(
        429,
        "Too many requests, please try again later.",
      ),
    );
    renderPicker();
    await userEvent.click(screen.getByRole("combobox"));

    expect(
      await screen.findByText("Too many requests, please try again later."),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("option", { name: /Alice Smith/ }),
    ).toBeInTheDocument();
    expect(vi.mocked(searchRecipientUsers)).toHaveBeenCalledTimes(2);
  });

  it("removes a chosen account from its badge", async () => {
    renderPicker([alice]);

    await userEvent.click(
      screen.getByRole("button", { name: "Remove Alice Smith" }),
    );

    expect(onRemove).toHaveBeenCalledWith("alice");
  });

  it("asks for a narrower search when a full page comes back", async () => {
    vi.mocked(searchRecipientUsers).mockResolvedValue(
      answer(
        Array.from({ length: 20 }, (_, index) =>
          user(`u${index}`, `User ${index}`),
        ),
      ),
    );
    renderPicker();
    await userEvent.click(screen.getByRole("combobox"));

    await waitFor(() => {
      expect(screen.getAllByRole("option")).toHaveLength(20);
    });
    expect(screen.getByText(/First 20 results/)).toBeInTheDocument();
  });

  it("shows the masked address beside the name, to tell namesakes apart", async () => {
    renderPicker();
    await userEvent.click(screen.getByRole("combobox"));

    expect(
      await screen.findByRole("option", {
        name: "Alice Smith (al•••@example.com)",
      }),
    ).toBeInTheDocument();
  });
});
