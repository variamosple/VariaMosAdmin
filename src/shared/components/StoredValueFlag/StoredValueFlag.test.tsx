import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { StoredValueFlag } from "./index";

describe("StoredValueFlag", () => {
  // Words a screen reader reads, never a color alone
  it.each([
    ["address", "Address not well formed", /address would be refused/],
    ["roleName", "Name outside the rule", /rename the role/],
    ["bugStatus", "Status outside the list", /correction in the database/],
  ] as const)("says in words what is wrong with %s", (kind, label, title) => {
    render(<StoredValueFlag kind={kind} />);

    const flag = screen.getByText(label);
    expect(flag).toBeVisible();
    expect(flag).toHaveAttribute("title", expect.stringMatching(title));
  });
});
