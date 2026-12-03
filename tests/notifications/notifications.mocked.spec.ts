import { expect, test } from "../helpers/mockedTest";
import { mockSignedIn } from "../helpers/session";

test.describe("Notifications Admin - Mocked E2E Flows", () => {
  // As the admin gives them to a sender: active, the address masked
  const mockUsers = [
    {
      id: "user-1",
      user: "alice",
      name: "Alice Smith",
      email: "al•••@example.com",
    },
    {
      id: "user-2",
      user: "bob",
      name: "Bob Jones",
      email: "bo•••@example.com",
    },
  ];

  const mockRoles = [
    { id: 1, name: "Administrator" },
    { id: 2, name: "Reviewer" },
  ];

  test.beforeEach(async ({ page, context }) => {
    await context.clearCookies();

    // The dispatch permission alone targets roles and accounts (FEA-11)
    await mockSignedIn(page, ["admin::notifications::dispatch"], {
      id: "admin-1",
    });

    // The recipients, read with the dispatch permission (ADR-0105)
    await page.route(
      "**/v1/admin/notifications/recipients/users*",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            data: mockUsers,
          }),
        });
      },
    );

    await page.route(
      "**/v1/admin/notifications/recipients/roles*",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            data: mockRoles,
          }),
        });
      },
    );
  });

  test("should load form, filter specific users, and dispatch broadcast successfully", async ({
    page,
  }) => {
    await page.goto(
      "http://localhost:3000/variamos_admin/#/admin/notifications",
    );

    await expect(page.locator("h4")).toContainText(
      "Manual Notifications Dashboard",
    );

    // Test form validation: submit without title/body
    await page.click('button[type="submit"]');
    await expect(page.getByRole("alert")).toContainText(
      "Please provide both title and message body.",
    );

    // Fill title & body
    await page.fill(
      'input[placeholder="e.g., Scheduled Maintenance Alert"]',
      "Service Maintenance",
    );
    await page.fill(
      'textarea[placeholder="Enter the notification message here..."]',
      "The system will be down for 2 hours.",
    );

    // Select specific users audience
    await page.click("text=Specific Users");

    // Search and select Alice
    const searchInput = page.locator(
      'input[placeholder="Search user by name or user name..."]',
    );
    await searchInput.fill("Alice");
    await page.click("text=Alice Smith (al•••@example.com)");

    // Verify tag is added
    await expect(page.locator(".badge")).toContainText("Alice Smith");

    // Mock successful dispatch
    await page.route("**/v1/admin/notifications/dispatch", async (route) => {
      expect(route.request().method()).toBe("POST");
      const postData = JSON.parse(route.request().postData() || "{}");
      expect(postData.audience).toBe("users");
      expect(postData.userIds).toContain("user-1");
      expect(postData.title).toBe("Service Maintenance");
      // The key of the message, made by the browser (EV-99)
      expect(postData.eventId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          transactionId: "dispatchNotification",
          message: "Notification dispatched successfully.",
        }),
      });
    });

    await page.route(
      "**/v1/admin/notifications/recipients/count",
      async (route) => {
        const postData = JSON.parse(route.request().postData() || "{}");
        expect(postData.userIds).toEqual(["user-1"]);
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ data: { count: 1 } }),
        });
      },
    );

    // Dispatch, after the confirmation that counts the accounts
    await page.click('button[type="submit"]');
    await page
      .getByRole("dialog", { name: "Send notification" })
      .getByRole("button", { name: "Send to 1 account" })
      .click();

    // Success alert should show up
    await expect(page.getByRole("alert")).toContainText(
      "Notifications dispatched successfully!",
    );
  });
});
