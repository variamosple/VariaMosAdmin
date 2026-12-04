import { expect, test } from "@playwright/test";
import dbHelper from "../helpers/adminDbHelper.js";
import { login } from "../helpers/commands.js";

test.describe("Notifications Admin - Real E2E Flows", () => {
  test.describe.configure({ mode: "serial" });
  const suffix = Math.random().toString(36).slice(2, 8);
  const adminEmail = `admin-${suffix}@variamos-test.com`;
  const adminPassword = "Password123!";

  test.beforeEach(async () => {
    // Seed admin user with notifications permissions
    await dbHelper.seedTestUsers(suffix);
  });

  test("should login, navigate to notifications admin page, and broadcast notification successfully", async ({
    page,
  }) => {
    await login(page, adminEmail, adminPassword);
    await page.goto("http://localhost:3000/variamos_admin/");

    // Click the Notifications tab in the sub-menu navbar (avoiding the header bell icon)
    await page.locator("text=Notifications").last().click();
    await expect(page).toHaveURL(/.*notifications.*/);

    // Verify page loads
    await expect(page.locator("h4")).toContainText(
      "Manual Notifications Dashboard",
    );

    // Fill form
    await page.fill(
      'input[placeholder="e.g., Scheduled Maintenance Alert"]',
      `E2E Live Broadcast ${suffix}`,
    );
    await page.fill(
      'textarea[placeholder="Enter the notification message here..."]',
      "This is a real live broadcast test message.",
    );

    // Intercept API call to verify real request
    const dispatchPromise = page.waitForResponse(
      "**/v1/admin/notifications/dispatch",
    );
    await page.click('button[type="submit"]');
    // Nothing is sent before the confirmation that counts the accounts
    const confirm = page.getByRole("dialog", { name: "Send notification" });
    await expect(confirm).toContainText(
      `Send "E2E Live Broadcast ${suffix}" to`,
    );
    await confirm
      .getByRole("button", { name: /^Send to \d+ accounts?$/ })
      .click();
    const response = await dispatchPromise;
    if (response.status() !== 200) {
      console.error(
        "DISPATCH FAILED:",
        response.status(),
        await response.text(),
      );
    }
    expect(response.status()).toBe(200);

    // Verify success banner is shown
    await expect(page.locator(".alert-success")).toContainText(
      "Notifications dispatched successfully!",
    );
  });

  // FEA-11: roles and accounts come from the routes of the recipients, under
  // the dispatch permission; active accounts only, the address masked
  test("should target a role and an active account through the recipient routes", async ({
    page,
  }) => {
    await login(page, adminEmail, adminPassword);
    await page.goto(
      "http://localhost:3000/variamos_admin/#/admin/notifications",
    );
    await expect(page.locator("h4")).toContainText(
      "Manual Notifications Dashboard",
    );

    await page.getByLabel(/By Role/).check();
    await expect(
      page.getByLabel("Administrator", { exact: true }),
    ).toBeVisible();

    await page.getByLabel(/Specific Users/).check();
    const search = page.getByRole("combobox", { name: "Search users" });
    await search.fill(`user_test_${suffix}`);
    await expect(
      page.getByRole("option", {
        name: "User Test (us•••@variamos-test.com)",
      }),
    ).toBeVisible();

    await search.fill(`disabled_test_${suffix}`);
    await expect(page.getByText("No matching users found")).toBeVisible();
  });
});
