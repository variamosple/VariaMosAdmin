import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import type { Bug } from "../../domain/Bug";
import { BugSummary } from "./BugSummary";

// The description carries the footer that VariaMos adds under the issue
const FOOTER = "\n\n---\nReported from VariaMos";

const REWORDED: Bug = {
  id: "bug-1",
  title: "Saving a model fails",
  description: `Saving a model fails with an error.${FOOTER}`,
  priority: "medium",
  category: "Model",
  status: "open",
  originalTitle: "crash!!! call me at 555-0100",
  originalDescription: "it crashes when i save, my mail is ana@example.com",
  reworded: true,
};

const originalReport = () =>
  screen.queryByRole("region", { name: "Original report" });

describe("BugSummary original report (EV-19)", () => {
  it("shows the report as written when the server says it was reworded", () => {
    render(<BugSummary bug={REWORDED} />);

    const region = originalReport();
    expect(region).toHaveTextContent("crash!!! call me at 555-0100");
    expect(region).toHaveTextContent(
      "it crashes when i save, my mail is ana@example.com",
    );
    expect(region).not.toHaveTextContent("Not known");
  });

  // Only the server knows the footer: the screen never compares the texts
  it("shows nothing when the server says it was not reworded", () => {
    render(
      <BugSummary
        bug={{
          ...REWORDED,
          originalTitle: REWORDED.title,
          originalDescription: "Saving a model fails with an error.",
          reworded: false,
        }}
      />,
    );

    expect(originalReport()).not.toBeInTheDocument();
  });

  // An account without bugs::update, or a report with no original kept
  it("shows nothing when the fields are absent", () => {
    const {
      originalTitle: _title,
      originalDescription: _description,
      reworded: _reworded,
      ...withoutOriginal
    } = REWORDED;
    render(<BugSummary bug={withoutOriginal} />);

    expect(originalReport()).not.toBeInTheDocument();
    expect(screen.queryByText(/555-0100/)).not.toBeInTheDocument();
  });

  it("says an original the server did not keep is not known", () => {
    const { originalDescription: _description, ...withoutText } = REWORDED;
    render(<BugSummary bug={withoutText} />);

    const region = originalReport();
    expect(region).toHaveTextContent("crash!!! call me at 555-0100");
    expect(region).toHaveTextContent("Description: Not known");
  });
});
