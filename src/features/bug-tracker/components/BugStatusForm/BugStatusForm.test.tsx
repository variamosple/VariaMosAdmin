import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BugStatusForm } from "./index";

describe("BugStatusForm", () => {
  it("offers the next statuses with their effect on GitHub", async () => {
    const user = userEvent.setup();
    render(<BugStatusForm status="open" onChangeStatus={vi.fn()} />);

    const select = screen.getByLabelText("New status");
    expect(
      Array.from((select as HTMLSelectElement).options).map((o) => o.text),
    ).toEqual(["In Progress", "Resolved", "Closed"]);
    expect(
      screen.getByText('The GitHub issue will be labelled "in progress".'),
    ).toBeInTheDocument();

    await user.selectOptions(select, "resolved");
    expect(
      screen.getByText("The GitHub issue will be closed."),
    ).toBeInTheDocument();
  });

  it("sends the chosen status and comment", async () => {
    const user = userEvent.setup();
    const onChangeStatus = vi.fn().mockResolvedValue(null);
    render(<BugStatusForm status="open" onChangeStatus={onChangeStatus} />);

    await user.selectOptions(screen.getByLabelText("New status"), "resolved");
    await user.type(screen.getByLabelText("Comment (optional)"), "Fixed");
    await user.click(screen.getByRole("button", { name: "Update status" }));

    expect(onChangeStatus).toHaveBeenCalledWith("resolved", "Fixed");
    await waitFor(() => {
      expect(screen.getByLabelText("Comment (optional)")).toHaveValue("");
    });
  });

  it("shows the refusal and keeps the comment", async () => {
    const user = userEvent.setup();
    const onChangeStatus = vi
      .fn()
      .mockResolvedValue("The GitHub issue could not be updated.");
    render(<BugStatusForm status="closed" onChangeStatus={onChangeStatus} />);

    await user.type(screen.getByLabelText("Comment (optional)"), "Again");
    await user.click(screen.getByRole("button", { name: "Update status" }));

    expect(
      await screen.findByText("The GitHub issue could not be updated."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Comment (optional)")).toHaveValue("Again");
  });

  it("renders nothing for a status without a manual change", () => {
    const { container } = render(
      <BugStatusForm status="pending" onChangeStatus={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  // variamos_ms_admin #371: a status outside the list leaves to a status of
  // an approved bug only, never back to the stored value
  it("offers a way out of a status outside the list, without the stored one", async () => {
    const user = userEvent.setup();
    const onChangeStatus = vi.fn().mockResolvedValue(null);
    render(
      <BugStatusForm
        status="triaged"
        statusValid={false}
        onChangeStatus={onChangeStatus}
      />,
    );

    expect(
      screen.getByText(/Status outside the list/).parentElement,
    ).toHaveTextContent(
      'the stored status "triaged" is not one the tracker knows. Choose a status of the list',
    );
    const select = screen.getByLabelText("New status") as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.value)).toEqual([
      "open",
      "in_progress",
      "resolved",
      "closed",
    ]);
    expect(
      screen.getByText(
        'The GitHub issue will be reopened, without the "in progress" label.',
      ),
    ).toBeInTheDocument();

    await user.selectOptions(select, "closed");
    expect(
      screen.getByText(
        'The GitHub issue will be closed, without the "in progress" label.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Update status" }));

    expect(onChangeStatus).toHaveBeenCalledWith("closed", undefined);
  });

  it("says that only the status changes for a bug without an issue", () => {
    render(
      <BugStatusForm
        status="triaged"
        statusValid={false}
        hasIssue={false}
        onChangeStatus={vi.fn()}
      />,
    );

    expect(
      screen.getByText(
        "This bug has no GitHub issue: only its status changes.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/GitHub issue will/)).not.toBeInTheDocument();
  });

  it("offers the next statuses of a status the server marks valid", () => {
    render(
      <BugStatusForm
        status="open"
        statusValid={true}
        onChangeStatus={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("New status")).toBeInTheDocument();
    expect(
      screen.queryByText(/Status outside the list/),
    ).not.toBeInTheDocument();
  });
});
