import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { StoredValueFlag } from "./index";

describe("StoredValueFlag", () => {
  // Words a screen reader reads, never a color alone
  it.each([
    ["address", "Address not well formed", /address would be refused/],
    ["roleName", "Name outside the rule", /rename the role/],
    ["bugStatus", "Status outside the list", /set it to a status of the list/],
  ] as const)("says in words what is wrong with %s", (kind, label, title) => {
    render(<StoredValueFlag kind={kind} />);

    const flag = screen.getByText(label);
    expect(flag).toBeVisible();
    expect(flag).toHaveAttribute("title", expect.stringMatching(title));
  });

  it("keeps its words apart from the value in an accessible name", () => {
    render(
      <button type="button">
        Role: Student_x
        <StoredValueFlag kind="roleName" />
      </button>,
    );

    expect(
      screen.getByRole("button", {
        name: "Role: Student_x Name outside the rule",
      }),
    ).toBeInTheDocument();
  });
});
