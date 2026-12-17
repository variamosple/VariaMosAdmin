import { expect, test } from "@playwright/test";
import dbHelper from "../helpers/adminDbHelper.js";
import { login } from "../helpers/commands.js";

test.describe("Role & Permission Management - Real E2E Flows", () => {
  test.describe.configure({ mode: "serial" });
  const suffix = Math.random()
    .toString(36)
    .replace(/[^a-z]/g, "")
    .slice(0, 6);
  const adminEmail = `admin-${suffix}@variamos-test.com`;
  const adminPassword = "Password123!";
  const customRoleName = `Test custom role ${suffix}`;

  test.beforeEach(async () => {
    await dbHelper.seedTestUsers(suffix);
    await dbHelper.cleanTestRoles();
  });

  test.afterAll(async () => {
    await dbHelper.cleanTestRoles();
    await dbHelper.cleanTestUsers(suffix);
  });

  test("should create a new role, assign two permissions, and verify they persist on reload", async ({
    page,
  }) => {
    await login(page, adminEmail, adminPassword);
    await page.goto("http://localhost:3000/variamos_admin/");

    await page.getByText("Roles", { exact: true }).click();
    await expect(page).toHaveURL(/.*roles.*/);

    await page.getByRole("button", { name: "Create role" }).click();
    await expect(page.locator(".modal-content")).toBeVisible();
    await page.locator('input[id="name"]').fill(customRoleName);
    const createPromise = page.waitForResponse(
      (response) =>
        response.url().includes("v1/roles") &&
        response.request().method() === "POST",
    );
    await page
      .locator(".modal-footer")
      .getByRole("button", { name: "Create role" })
      .click();
    await createPromise;

    // The answer to this search, not to the reading of the list after the
    // creation: the search starts a moment after the typing, and its answer
    // replaces the list
    const rolesPromise = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.endsWith("/v1/roles") &&
        new URL(response.url()).searchParams.get("name") === customRoleName,
    );
    await page.locator('input[id="search"]').click();
    await page.locator('input[id="search"]').fill(customRoleName);
    await rolesPromise;
    // The list shows the answer: the searched role alone
    await expect(page.locator("tbody tr")).toHaveCount(1);

    await expect(page.locator("td", { hasText: customRoleName })).toBeVisible();

    const row = page.locator("tr", { hasText: customRoleName });
    await row.locator('button[title="See role details"]').click();

    await expect(page.locator("h1")).toHaveText(`${customRoleName} Role`);

    // Assign "users::query"; the field is a combobox (FRS-18)
    const permission = page.getByRole("combobox", {
      name: "Select a permission",
    });
    await permission.click();
    await permission.pressSequentially("users::query", { delay: 30 });
    await page
      .getByRole("option", { name: "users::query", exact: true })
      .click();
    await page.getByRole("button", { name: "Add permission" }).click();
    await expect(page.locator("td", { hasText: "users::query" })).toBeVisible();

    // Assign "users::update"
    await permission.click();
    await permission.press("Control+A");
    await permission.press("Backspace");
    await permission.pressSequentially("users::update", { delay: 30 });
    await page
      .getByRole("option", { name: "users::update", exact: true })
      .click();
    await page.getByRole("button", { name: "Add permission" }).click();
    await expect(
      page.locator("td", { hasText: "users::update" }),
    ).toBeVisible();

    await page.reload();
    await expect(page.locator("h1")).toHaveText(`${customRoleName} Role`);
    await expect(page.locator("td", { hasText: "users::query" })).toBeVisible();
    await expect(
      page.locator("td", { hasText: "users::update" }),
    ).toBeVisible();
  });
});
