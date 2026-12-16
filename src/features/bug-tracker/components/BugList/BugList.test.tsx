import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { itemAt } from "@/shared/tests/itemAt";
import type { Bug } from "../../domain/Bug";
import { BugList } from "./index";

const mockBugs: Bug[] = [
  {
    id: "1-abc-123",
    title: "Test Bug 1",
    description: "This is test bug 1",
    priority: "high",
    category: "frontend",
    status: "open",
    githubRepo: "owner/repo",
    gitIssueNumber: 42,
    createdAt: "2026-07-15T12:00:00Z",
  },
  {
    id: "2-def-456",
    title: "Test Bug 2",
    description: "This is test bug 2",
    priority: "medium",
    category: "backend",
    status: "closed",
    createdAt: "2026-07-15T13:00:00Z",
  },
];

describe("BugList Component", () => {
  const mockOnViewDetails = vi.fn();
  const mockOnReject = vi.fn();
  const mockOnRestore = vi.fn();
  const mockOnApprove = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders a list of bugs correctly", () => {
    render(
      <BugList
        items={mockBugs}
        onViewDetails={mockOnViewDetails}
        activeTab="github"
      />,
    );

    // Check titles are rendered
    expect(screen.getByText("Test Bug 1")).toBeInTheDocument();
    expect(screen.getByText("Test Bug 2")).toBeInTheDocument();

    // Check issue number / link is rendered for GitHub bug
    expect(screen.getByText("#42")).toBeInTheDocument();

    // Check priority and status badges
    expect(screen.getByText("High")).toBeInTheDocument();
    expect(screen.getByText("Medium")).toBeInTheDocument();
    expect(screen.getByText("Open")).toBeInTheDocument();
    expect(screen.getByText("Closed")).toBeInTheDocument();
  });

  it("displays empty status message when there are no bugs", () => {
    render(
      <BugList
        items={[]}
        onViewDetails={mockOnViewDetails}
        activeTab="github"
      />,
    );

    expect(screen.getByText("No bugs found.")).toBeInTheDocument();
  });

  it("calls onViewDetails when clicking the details button", async () => {
    render(
      <BugList
        items={mockBugs}
        onViewDetails={mockOnViewDetails}
        activeTab="github"
      />,
    );

    const detailsButtons = screen.getAllByRole("button", { name: /details/i });
    expect(detailsButtons).toHaveLength(2);

    const user = userEvent.setup();
    await user.click(itemAt(detailsButtons, 0));
    expect(mockOnViewDetails).toHaveBeenCalledTimes(1);
    expect(mockOnViewDetails).toHaveBeenCalledWith(mockBugs[0]);
  });

  it("renders Approve and Reject buttons and triggers handlers on local tab", async () => {
    render(
      <BugList
        items={mockBugs}
        onViewDetails={mockOnViewDetails}
        activeTab="local"
        onApprove={mockOnApprove}
        onReject={mockOnReject}
      />,
    );

    const approveButtons = screen.getAllByRole("button", { name: /approve/i });
    const rejectButtons = screen.getAllByRole("button", { name: /reject/i });

    expect(approveButtons).toHaveLength(2);
    expect(rejectButtons).toHaveLength(2);

    const user = userEvent.setup();
    await user.click(itemAt(approveButtons, 0));
    expect(mockOnApprove).toHaveBeenCalledTimes(1);
    expect(mockOnApprove).toHaveBeenCalledWith(mockBugs[0]);

    await user.click(itemAt(rejectButtons, 1));
    expect(mockOnReject).toHaveBeenCalledTimes(1);
    expect(mockOnReject).toHaveBeenCalledWith(mockBugs[1]?.id);
  });

  it("renders Restore button and triggers handler on trash tab", async () => {
    render(
      <BugList
        items={mockBugs}
        onViewDetails={mockOnViewDetails}
        activeTab="trash"
        onRestore={mockOnRestore}
      />,
    );

    const restoreButtons = screen.getAllByRole("button", { name: /restore/i });
    expect(restoreButtons).toHaveLength(2);

    const user = userEvent.setup();
    await user.click(itemAt(restoreButtons, 0));
    expect(mockOnRestore).toHaveBeenCalledTimes(1);
    expect(mockOnRestore).toHaveBeenCalledWith(mockBugs[0]?.id);
  });

  it("shows who a GitHub bug is assigned to, and the attachment elsewhere", () => {
    const assigned: Bug[] = [
      {
        ...itemAt(mockBugs, 0),
        assignedAdmins: [
          { id: "admin-1", name: "Ana" },
          { id: "admin-2", name: "Ben" },
        ],
      },
      itemAt(mockBugs, 1),
    ];
    const { rerender } = render(
      <BugList
        items={assigned}
        onViewDetails={mockOnViewDetails}
        activeTab="github"
      />,
    );

    expect(screen.getByText("Assigned to")).toBeInTheDocument();
    expect(screen.getByText("Ana, Ben")).toBeInTheDocument();
    expect(screen.getByText("Unassigned")).toBeInTheDocument();

    rerender(
      <BugList
        items={assigned}
        onViewDetails={mockOnViewDetails}
        activeTab="local"
      />,
    );
    expect(screen.queryByText("Assigned to")).not.toBeInTheDocument();
    expect(screen.getByText("Attachment")).toBeInTheDocument();
  });

  it("shows the component of each bug", () => {
    render(
      <BugList
        items={[
          { ...itemAt(mockBugs, 0), component: "admin" },
          itemAt(mockBugs, 1),
        ]}
        onViewDetails={mockOnViewDetails}
        activeTab="local"
      />,
    );

    expect(screen.getByText("Component")).toBeInTheDocument();
    expect(screen.getByText("Administration interface")).toBeInTheDocument();
    expect(screen.getByText("Not specified")).toBeInTheDocument();
  });

  // REP-2026-12-15-008: the row of a bug whose stored status is outside the
  // list shows that status as stored, flagged in words
  it("flags only the bug whose status is outside the list", () => {
    render(
      <BugList
        items={[
          { ...itemAt(mockBugs, 0), statusValid: true },
          { ...itemAt(mockBugs, 1), status: "triaged", statusValid: false },
        ]}
        onViewDetails={mockOnViewDetails}
        activeTab="github"
      />,
    );

    const rows = screen.getAllByRole("row");
    expect(itemAt(rows, 1)).not.toHaveTextContent("Status outside the list");
    expect(itemAt(rows, 2)).toHaveTextContent(
      "triaged Status outside the list",
    );
  });

  // variamos_ms_admin #370: a malformed address of a guest comes as stored,
  // flagged, to bug moderators only; others are sent no address
  it("flags a malformed reporter address, and shows none it is not sent", () => {
    render(
      <BugList
        items={[
          {
            ...itemAt(mockBugs, 0),
            reporterEmail: "guest at uni",
            reporterEmailValid: false,
          },
          {
            ...itemAt(mockBugs, 1),
            reporterEmail: "guest@uni.edu",
            reporterEmailValid: true,
          },
          {
            ...itemAt(mockBugs, 1),
            id: "3-ghi-789",
            reporterEmailValid: false,
          },
        ]}
        onViewDetails={mockOnViewDetails}
        activeTab="local"
      />,
    );

    const rows = screen.getAllByRole("row");
    expect(itemAt(rows, 1)).toHaveTextContent(
      "guest at uni Address not well formed",
    );
    expect(itemAt(rows, 2)).toHaveTextContent("guest@uni.edu");
    expect(itemAt(rows, 2)).not.toHaveTextContent("Address not well formed");
    expect(itemAt(rows, 3)).toHaveTextContent("Guest");
    expect(itemAt(rows, 3)).not.toHaveTextContent("Address not well formed");
  });
});
