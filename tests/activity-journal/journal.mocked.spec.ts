import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../helpers/mockedTest";
import { json, mockSignedIn } from "../helpers/session";

// A security alert is a warning line of the activity journal (EV-88,
// EV88-journal-warn): an orange badge, and a filter of its own
const operation = {
  id: "1",
  occurredAt: "2026-12-21T10:00:00.000Z",
  actorId: "admin1",
  actor: { id: "admin1", name: "Admin User", email: "admin@example.com" },
  action: "role.update",
  entityType: "role",
  entityId: "7",
  outcome: "success",
  errorCode: null,
  before: { name: "Old" },
  after: { name: "New" },
  transactionId: "updateRole",
};

const alert = {
  id: "2",
  occurredAt: "2026-12-21T10:05:00.000Z",
  actorId: null,
  actor: null,
  action: "security.alert",
  entityType: "security-alert",
  entityId: "account:user-1",
  outcome: "warning",
  errorCode: null,
  before: null,
  after: {
    rule: "failed-sign-ins",
    title: "Repeated failed sign-ins",
    body: "10 failed sign-ins in 15 minutes for account user-1.",
    count: 10,
    windowMinutes: 15,
    account: "user-1",
    address: "203.0.113.7",
  },
  transactionId: null,
};

test.describe("Journal - security alerts as warnings", () => {
  let outcomes: (string | null)[];

  test.beforeEach(async ({ page, context }) => {
    outcomes = [];
    await context.clearCookies();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await mockSignedIn(page, ["activity-logs::query"]);
    await page.route("**/v1/activity-logs?*", (route) => {
      const outcome = new URL(route.request().url()).searchParams.get(
        "outcome",
      );
      outcomes.push(outcome);
      const rows = outcome
        ? [operation, alert].filter((row) => row.outcome === outcome)
        : [alert, operation];
      return route.fulfill(json({ data: rows, totalCount: rows.length }));
    });
    await page.goto("http://localhost:3000/#/journal");
  });

  test("shows the alert with an orange warning badge, readable", async ({
    page,
  }) => {
    const row = page.getByRole("row", { name: /security\.alert/ });
    const badge = row.getByText("warning", { exact: true });
    await expect(badge).toBeVisible();
    await expect(badge).toHaveClass(/bg-warning/);
    await expect(
      page
        .getByRole("row", { name: /role\.update/ })
        .getByText("success", { exact: true }),
    ).toHaveClass(/bg-success/);

    await row.getByRole("button", { name: "Show" }).click();
    await expect(page.getByText(/"windowMinutes": 15/)).toBeVisible();

    await expect(page.locator(".spinner-border")).toHaveCount(0);
    const results = await new AxeBuilder({ page })
      .include("table")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });

  test("filters the journal on the warnings", async ({ page }) => {
    await expect(page.getByRole("row", { name: /role\.update/ })).toBeVisible();

    await page.getByLabel("Outcome").selectOption("warning");
    await page.getByRole("button", { name: "Search" }).click();

    await expect(page.getByRole("row", { name: /role\.update/ })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("row", { name: /security\.alert/ }),
    ).toBeVisible();
    expect(outcomes).toEqual([null, "warning"]);
  });
});
