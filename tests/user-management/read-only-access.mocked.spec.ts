import type { Page } from "@playwright/test";
import { expect, test } from "../helpers/mockedTest";
import { json, mockSignedIn } from "../helpers/session";

// EV-149 lot 3: an account that may only read sees the pages the server
// serves it, without the actions the server would refuse (FEB-04, FRS-27,
// FEA-09, FEA-11), and a missing role is said (FEB-13)

const JOHN = {
  id: "u1",
  user: "john_doe",
  name: "John Doe",
  email: "john@example.com",
  isEnabled: true,
  isDeleted: false,
  createdAt: "2026-07-20T10:00:00Z",
  lastLogin: "2026-07-23T15:00:00Z",
};

const page1 = <T>(data: T[]) =>
  json({ data, totalItems: data.length, totalPages: 1, currentPage: 1 });

/** Answers the reads of the account details page for John Doe. */
const mockAccountDetails = async (page: Page) => {
  await page.route("**/v1/roles*", (route) =>
    route.fulfill(page1([{ id: 1, name: "Administrator" }])),
  );
  await page.route("**/v1/users/u1", (route) =>
    route.fulfill(json({ data: JOHN })),
  );
  await page.route("**/v1/users/u1/roles*", (route) =>
    route.fulfill(page1([{ id: 1, name: "Administrator" }])),
  );
  await page.route("**/v1/users/u1/mfa", (route) =>
    route.fulfill(json({ data: { enabled: false, enabledAt: null } })),
  );
};

test.describe("Account details by rights (FEB-04, FRS-27)", () => {
  test("opens for users::query alone, without any change", async ({ page }) => {
    await mockSignedIn(page, ["users::query"]);
    await mockAccountDetails(page);

    await page.goto("http://localhost:3000/#/users/u1");

    await expect(page.locator("h1")).toHaveText("User information");
    await expect(
      page.locator("td", { hasText: "Administrator" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Assign role" })).toHaveCount(
      0,
    );
    await expect(page.getByTitle("Delete user role")).toHaveCount(0);
  });

  test("says a role is required and marks the select (FEB-13)", async ({
    page,
  }) => {
    await mockSignedIn(page, ["users::query", "roles::assign"]);
    await mockAccountDetails(page);
    let assigned = 0;
    await page.route("**/v1/users/u1/roles", (route) => {
      assigned += route.request().method() === "POST" ? 1 : 0;
      return route.fallback();
    });

    await page.goto("http://localhost:3000/#/users/u1");
    await page.getByRole("button", { name: "Assign role" }).click();

    await expect(page.getByText("Role is required")).toBeVisible();
    await expect(
      page.getByRole("combobox", { name: "Select a role" }),
    ).toHaveAttribute("aria-invalid", "true");
    expect(assigned).toBe(0);
  });
});

test.describe("Role details by rights (FEB-04)", () => {
  test("opens for roles::query alone, without any change", async ({ page }) => {
    await mockSignedIn(page, ["roles::query"]);
    await page.route("**/v1/roles/1", (route) =>
      route.fulfill(json({ data: { id: 1, name: "Reviewer" } })),
    );
    await page.route("**/v1/roles/1/permissions*", (route) =>
      route.fulfill(page1([{ id: 7, name: "users::query" }])),
    );

    await page.goto("http://localhost:3000/#/roles/1");

    await expect(page.locator("h1")).toHaveText("Reviewer Role");
    await expect(page.locator("td", { hasText: "users::query" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Add permission" }),
    ).toHaveCount(0);
    await expect(page.getByTitle("Delete role permission")).toHaveCount(0);
  });
});

test.describe("Monitoring by rights (FEA-09)", () => {
  test("shows the services without start, stop or restart", async ({
    page,
  }) => {
    await mockSignedIn(page, ["micro-services::query"]);
    await page.route("**/v1/micro-services?*", (route) =>
      route.fulfill(
        page1([
          {
            id: "ms-admin",
            serviceName: "variamos_ms_admin",
            displayName: "Administration Service",
            state: "running",
            health: { status: "UP", responseTimeMs: 28, checkedAt: null },
            targetUrl: "http://localhost:4000",
            replicasCount: 1,
          },
          {
            id: "ms-languages",
            serviceName: "variamos_ms_languages",
            displayName: "Languages Service",
            state: "exited",
            health: { status: "DOWN", responseTimeMs: 0, checkedAt: null },
            targetUrl: "http://localhost:3000",
            replicasCount: 0,
          },
        ]),
      ),
    );

    await page.goto("http://localhost:3000/#/monitoring");

    await expect(page.getByText("Languages Service")).toBeVisible();
    await expect(page.getByTitle("Start Service")).toHaveCount(0);
    await expect(page.getByTitle("Restart Service")).toHaveCount(0);
    await expect(page.getByTitle("Stop Service")).toHaveCount(0);
  });
});

test.describe("Notifications by rights (FEA-11)", () => {
  test("targets roles and accounts with the dispatch permission only", async ({
    page,
  }) => {
    await mockSignedIn(page, ["admin::notifications::dispatch"]);
    let managementRead = 0;
    await page.route("**/v1/roles*", (route) => {
      managementRead += 1;
      return route.fulfill(page1([]));
    });
    await page.route("**/v1/users*", (route) => {
      managementRead += 1;
      return route.fulfill(page1([]));
    });
    await page.route("**/v1/admin/notifications/recipients/roles*", (route) =>
      route.fulfill(page1([{ id: 1, name: "Administrator" }])),
    );
    await page.route("**/v1/admin/notifications/recipients/users*", (route) =>
      route.fulfill(
        page1([
          {
            id: "u1",
            name: "Alice Smith",
            user: "alice",
            email: "al•••@x.org",
          },
        ]),
      ),
    );

    await page.goto("http://localhost:3000/#/admin/notifications");

    await expect(page.getByLabel(/Broadcast/)).toBeEnabled();
    await page.getByLabel(/By Role/).check();
    await expect(page.getByLabel("Administrator")).toBeVisible();
    await page.getByLabel(/Specific Users/).check();
    await page.getByRole("combobox", { name: "Search users" }).fill("Ali");
    await expect(
      page.getByRole("option", { name: "Alice Smith (al•••@x.org)" }),
    ).toBeVisible();
    expect(managementRead).toBe(0);
  });
});
