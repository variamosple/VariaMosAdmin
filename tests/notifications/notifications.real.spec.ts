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

    // The entry of the sub-menu, named apart from the header bell
    await page
      .getByRole("button", { name: "Send notifications", exact: true })
      .click();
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

  // EV-152 (ADR-0126): the bell reads the notification service with the
  // access token the admin signs in RS256; the service checks it with the
  // public key of the admin only. Without that key it answers 401.
  test("the bell of the signed-in account shows a broadcast, read with the RS256 access token", async ({
    page,
  }) => {
    const title = `E2E Bell ${suffix}`;
    await login(page, adminEmail, adminPassword);
    await page.goto(
      "http://localhost:3000/variamos_admin/#/admin/notifications",
    );
    await expect(page.locator("h4")).toContainText(
      "Manual Notifications Dashboard",
    );

    // Every active account, the signed-in administrator among them
    await page.fill(
      'input[placeholder="e.g., Scheduled Maintenance Alert"]',
      title,
    );
    await page.fill(
      'textarea[placeholder="Enter the notification message here..."]',
      "Read through the bell with the signed access token.",
    );
    const dispatchPromise = page.waitForResponse(
      "**/v1/admin/notifications/dispatch",
    );
    await page.click('button[type="submit"]');
    await page
      .getByRole("dialog", { name: "Send notification" })
      .getByRole("button", { name: /^Send to \d+ accounts?$/ })
      .click();
    expect((await dispatchPromise).status()).toBe(200);

    // Reload: the bell asks for a token, then reads the service with it
    const tokenPromise = page.waitForResponse(
      "**/v1/notifications/access-token",
    );
    const servicePromise = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.port === "3005" && /^\/notifications(\/counts)?$/.test(url.pathname)
      );
    });
    await page.reload();

    const tokenResponse = await tokenPromise;
    expect(tokenResponse.status()).toBe(200);
    const { data } = (await tokenResponse.json()) as {
      data: { token: string };
    };
    const [encodedHeader = ""] = data.token.split(".");
    const header = JSON.parse(
      Buffer.from(encodedHeader, "base64url").toString("utf8"),
    ) as { alg: string };
    expect(header.alg).toBe("RS256");

    const serviceResponse = await servicePromise;
    expect(
      serviceResponse.status(),
      `${serviceResponse.url()} answered ${serviceResponse.status()}`,
    ).toBe(200);

    // The bell, not the Notifications tab: it counts the broadcast as unread
    await page
      .getByRole("button", { name: /^Notifications, \d+ unread$/ })
      .click();
    const drawer = page.getByRole("dialog", { name: "Notifications" });
    await expect(
      drawer.getByRole("article").filter({ hasText: title }),
    ).toBeVisible();
  });
});
