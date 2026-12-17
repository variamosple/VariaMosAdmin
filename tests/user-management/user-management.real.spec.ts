import { expect, test } from "@playwright/test";
import dbHelper from "../helpers/adminDbHelper.js";
import { login } from "../helpers/commands.js";

test.describe("User Management - Real E2E Flows", () => {
  test.describe.configure({ mode: "serial" });
  const suffix = Math.random().toString(36).slice(2, 8);
  const adminEmail = `admin-${suffix}@variamos-test.com`;
  const adminPassword = "Password123!";
  const targetUserEmail = `user-test-${suffix}@variamos-test.com`;

  test.beforeEach(async () => {
    await dbHelper.seedTestUsers(suffix);
  });

  test.afterAll(async () => {
    await dbHelper.cleanTestUsers(suffix);
  });

  test("should toggle active/disabled states for a test user, verifying UI updates and database persistence", async ({
    page,
  }) => {
    await login(page, adminEmail, adminPassword);
    await page.goto("http://localhost:3000/variamos_admin/");

    await page.getByText("Users", { exact: true }).click();
    await expect(page).toHaveURL(/.*users.*/);

    // The answer to this search, not to the first reading of the list: the
    // search starts a moment after the typing, and its answer replaces the
    // list. Read too early, the list changed under the clicks that follow.
    const searchPromise = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.endsWith("/v1/users") &&
        new URL(response.url()).searchParams.get("search") === targetUserEmail,
    );
    await page.locator('input[id="search"]').fill(targetUserEmail);
    await searchPromise;
    // The list shows the answer: the searched account alone
    await expect(page.locator("tbody tr")).toHaveCount(1);

    const row = page.locator("tr", { hasText: targetUserEmail });
    await expect(row.locator("td").nth(3)).toHaveText("active");

    const disablePromise = page.waitForResponse("**/v1/users/*/disable");
    await row.locator('button[title="Disable user"]').click();
    await page
      .getByRole("dialog", { name: "Disable user" })
      .getByRole("button", { name: "Disable user" })
      .click();
    await disablePromise;

    await expect(row.locator("td").nth(3)).toHaveText("disabled");

    const dbStateDisabled = await dbHelper.getUserState(targetUserEmail);
    expect(dbStateDisabled.isenabled).toBeFalsy();

    const enablePromise = page.waitForResponse("**/v1/users/*/enable");
    await row.locator('button[title="Enable user"]').click();
    await page
      .getByRole("dialog", { name: "Enable user" })
      .getByRole("button", { name: "Enable user" })
      .click();
    await enablePromise;

    await expect(row.locator("td").nth(3)).toHaveText("active");

    const dbStateEnabled = await dbHelper.getUserState(targetUserEmail);
    expect(dbStateEnabled.isenabled).toBeTruthy();
  });
});
