import type { Page } from "@playwright/test";
import { expect, test } from "../helpers/mockedTest";
import { mockSignedIn } from "../helpers/session";

test.describe("Admin - Bug Tracker E2E Flows", () => {
  test.beforeEach(async ({ page, context }) => {
    await context.clearCookies();
    await page.setViewportSize({ width: 1280, height: 720 });

    // The session is open from the start: no sign-in form is shown (FRS-26)
    await mockSignedIn(
      page,
      [
        "bugs::query",
        "bugs::update",
        "bugs::sync",
        "users::query",
        "admin::languages::query",
        "admin::projects::query",
        "admin::models::query",
      ],
      {
        id: "1",
        user: "admin_test",
        name: "Admin Test",
        email: "admin@variamos-test.com",
      },
    );

    await page.route("**/v1/configurations/menu", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          transactionId: "getMenu",
          data: {
            items: [
              {
                title: "Home",
                type: "location",
                location: "https://app.variamos.com/",
              },
              {
                title: "Admin",
                type: "location",
                location: "https://app.variamos.com/variamos_admin/",
                allowedPermissions: [
                  "users::query",
                  "roles::query",
                  "permissions::query",
                  "metrics::query",
                  "micro-services::query",
                  "bugs::query",
                ],
              },
            ],
            subMenu: [
              {
                accessibleFrom: "/variamos_admin/",
                items: [
                  {
                    title: "Users",
                    location: "/users",
                    allowedPermissions: ["users::query"],
                  },
                  {
                    title: "Roles",
                    location: "/roles",
                    allowedPermissions: ["roles::query"],
                  },
                  {
                    title: "Permission",
                    location: "/permissions",
                    allowedPermissions: ["permissions::query"],
                  },
                  {
                    title: "Languages",
                    location: "/languages",
                    allowedPermissions: ["admin::languages::query"],
                  },
                  {
                    title: "Projects",
                    location: "/projects",
                    allowedPermissions: ["admin::projects::query"],
                  },
                  {
                    title: "Models",
                    location: "/models",
                    allowedPermissions: ["admin::models::query"],
                  },
                  {
                    title: "Metrics",
                    location: "/metrics",
                    allowedPermissions: ["metrics::query"],
                  },
                  {
                    title: "Monitoring",
                    location: "/monitoring",
                    allowedPermissions: ["micro-services::query"],
                  },
                  {
                    title: "Bugs",
                    location: "/bugs",
                    allowedPermissions: ["bugs::query"],
                  },
                ],
              },
            ],
            options: [
              {
                title: "Report a problem",
                location: "#report-bug",
                accessibleFrom: "/variamos_admin/",
                target: "self",
                allowedPermissions: [],
              },
            ],
          },
        }),
      });
    });

    await page.route("**/bugs/repos", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          transactionId: "queryBugRepos",
          data: ["VariaMos/VariaMosAdmin", "VariaMos/VariaMosPLE"],
        }),
      });
    });

    await page.route("**/bugs/categories", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          transactionId: "queryCategories",
          data: ["Editor", "Backend", "UI", "Other"],
        }),
      });
    });
  });

  // Rows of the shown tab; the header row holds no cell
  const bugRows = (page: Page) =>
    page
      .getByRole("tabpanel")
      .getByRole("row")
      .filter({ has: page.getByRole("cell") });

  // The session is open: the home page, then the menu. A dialog shown on
  // arrival would take the click and fail the test, rather than be skipped
  // or not depending on the speed of the render (FRS-26)
  const goToBugs = async (page: Page) => {
    await page.goto("http://localhost:3000");

    await page.getByText("Bugs", { exact: true }).click();
  };

  test("should open the Bug Tracker dashboard from the menu of a signed in admin", async ({
    page,
  }) => {
    await page.route("**/bugs*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ transactionId: "queryBugs", data: [] }),
      });
    });

    await page.goto("http://localhost:3000");

    await expect(page).toHaveURL("http://localhost:3000/");

    await page.getByText("Bugs", { exact: true }).click();
    await expect(page).toHaveURL(/.*\/bugs/);
    await expect(page.locator("h1")).toHaveText("Bugs list");
  });

  test("should display GitHub bugs and update list when filters are applied", async ({
    page,
  }) => {
    const mockIssues = [
      {
        id: "gh-1",
        title: "GitHub UI Crash",
        priority: "high",
        status: "open",
        category: "Editor",
        description: "Crashes on click",
        attachments: [],
      },
      {
        id: "gh-2",
        title: "GitHub Performance lag",
        priority: "low",
        status: "closed",
        category: "Backend",
        description: "Laggy scrolling",
        attachments: [],
      },
    ];

    await page.route("**/bugs*", async (route) => {
      if (route.request().url().includes("search=Performance")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            transactionId: "queryBugsFiltered",
            data: [mockIssues[1]],
          }),
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            transactionId: "queryBugs",
            data: mockIssues,
          }),
        });
      }
    });

    await goToBugs(page);

    await expect(page.getByRole("tab", { selected: true })).toContainText(
      "GitHub Bugs",
    );

    const rows = bugRows(page);
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText("GitHub UI Crash");
    await expect(rows.nth(1)).toContainText("GitHub Performance lag");

    await page.locator('input[name="search"]').fill("Performance");
    await expect(rows).toHaveCount(1);
    await expect(rows.nth(0)).toContainText("GitHub Performance lag");
    await expect(rows.nth(0)).not.toContainText("GitHub UI Crash");
  });

  test("should assign a GitHub bug to administrators and filter by assignee", async ({
    page,
  }) => {
    const ana = { id: "admin-1", name: "Ana" };
    const ben = { id: "admin-2", name: "Ben" };
    const issue = {
      id: "gh-1",
      title: "GitHub UI Crash",
      priority: "high",
      status: "open",
      category: "Editor",
      description: "Crashes on click",
      githubRepo: "owner/repo",
      gitIssueNumber: 7,
      attachments: [],
      assignedAdmins: [],
    };
    const sentAssignees: string[][] = [];

    await page.route("**/bugs*", async (route) => {
      const assigned = route.request().url().includes("assignee=admin-2");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: assigned ? [] : [issue] }),
      });
    });
    await page.route("**/bugs/assignable-users", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: [ana, ben] }),
      });
    });
    await page.route("**/bugs/gh-1/assignees", async (route) => {
      const { userIds } = route.request().postDataJSON() as {
        userIds: string[];
      };
      sentAssignees.push(userIds);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: [ana, ben].filter((u) => userIds.includes(u.id)),
        }),
      });
    });

    await goToBugs(page);

    const rows = bugRows(page);
    await expect(rows.nth(0)).toContainText("Unassigned");
    await rows.nth(0).getByRole("button", { name: "Details" }).click();

    const modal = page.getByRole("dialog");
    await modal.getByLabel("Ben").check();
    await modal.getByRole("button", { name: "Save assignees" }).click();
    await expect(modal.getByText("Assigned to:").locator("..")).toContainText(
      "Assigned to: Ben",
    );
    expect(sentAssignees).toEqual([["admin-2"]]);
    await modal.getByRole("button", { name: "Close" }).first().click();
    await expect(rows.nth(0)).toContainText("Ben");

    await page.getByLabel("Assigned to").selectOption("admin-2");
    await expect(page.getByRole("tabpanel")).toContainText("No bugs found.");
  });

  test("shows the original report of a reworded bug, and of no other (EV-19)", async ({
    page,
  }) => {
    const reworded = {
      id: "gh-1",
      title: "Saving a model fails",
      priority: "high",
      status: "open",
      category: "Editor",
      // The issue body, footer included, as the sync copies it
      description:
        "Saving a model fails with an error.\n\n---\nReported from VariaMos",
      githubRepo: "owner/repo",
      gitIssueNumber: 7,
      attachments: [],
      originalTitle: "crash!!! call me at 555-0100",
      originalDescription: null,
      reworded: true,
    };
    // As an account without bugs::update, or a report with no original, gets it
    const plain = {
      id: "gh-2",
      title: "Laggy scrolling",
      priority: "low",
      status: "open",
      category: "Backend",
      description: "Scrolling lags.\n\n---\nReported from VariaMos",
      githubRepo: "owner/repo",
      gitIssueNumber: 8,
      attachments: [],
    };

    await page.route("**/bugs*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: [reworded, plain] }),
      });
    });

    await goToBugs(page);

    const rows = bugRows(page);
    const modal = page.getByRole("dialog");
    const originalReport = modal.getByRole("region", {
      name: "Original report",
    });

    await rows.nth(0).getByRole("button", { name: "Details" }).click();
    await expect(originalReport).toContainText("crash!!! call me at 555-0100");
    await expect(originalReport).toContainText("Description: Not known");
    await modal.getByRole("button", { name: "Close" }).first().click();
    await expect(modal).toBeHidden();

    await rows.nth(1).getByRole("button", { name: "Details" }).click();
    await expect(modal).toContainText("Laggy scrolling");
    await expect(originalReport).toHaveCount(0);
  });

  // REP-2026-12-15-008: a status stored outside the list is shown as stored,
  // flagged in words; variamos_ms_admin #371 lets a moderator set it to a
  // status of an approved bug, never back to the stored value
  test("leaves a status outside the list to a status of the list only", async ({
    page,
  }) => {
    const bug = (
      id: string,
      issue: number | undefined,
      status: string,
      valid: boolean,
    ) => ({
      id,
      title: `Bug ${id} ${status}`,
      priority: "medium",
      status,
      statusValid: valid,
      category: "Editor",
      description: "Something fails.",
      githubRepo: "owner/repo",
      gitIssueNumber: issue,
      attachments: [],
    });
    const sent: { status: string; comment?: string }[] = [];

    await page.route("**/bugs*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: [
            bug("gh-1", 7, "triaged", false),
            bug("gh-2", 8, "open", true),
            bug("gh-3", undefined, "triaged", false),
          ],
        }),
      });
    });
    await page.route("**/bugs/gh-1/status", async (route) => {
      sent.push(
        route.request().postDataJSON() as { status: string; comment?: string },
      );
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: { id: "gh-1", status: "closed" } }),
      });
    });

    await goToBugs(page);

    const rows = bugRows(page);
    const modal = page.getByRole("dialog");
    await expect(rows.nth(0)).toContainText("triaged Status outside the list");
    await expect(rows.nth(1)).not.toContainText("Status outside the list");

    await rows.nth(0).getByRole("button", { name: "Details" }).click();
    await expect(modal).toContainText(
      'the stored status "triaged" is not one the tracker knows',
    );
    const select = modal.getByLabel("New status");
    await expect(select.locator("option")).toHaveText([
      "Open",
      "In Progress",
      "Resolved",
      "Closed",
    ]);
    await select.selectOption("closed");
    await expect(modal).toContainText(
      'The GitHub issue will be closed, without the "in progress" label.',
    );
    await modal.getByRole("button", { name: "Update status" }).click();

    await expect.poll(() => sent).toEqual([{ status: "closed" }]);
    // Back in the list: neither the stored status nor its flag, and the
    // transitions of a closed bug
    await expect(select.locator("option")).toHaveText(["Open"]);
    await expect(modal).not.toContainText("Status outside the list");
    await expect(modal).not.toContainText('"triaged"');
    await modal.getByRole("button", { name: "Close" }).first().click();
    await expect(modal).toBeHidden();

    await rows.nth(1).getByRole("button", { name: "Details" }).click();
    await expect(select.locator("option")).toHaveText([
      "In Progress",
      "Resolved",
      "Closed",
    ]);
    await expect(modal).not.toContainText("Status outside the list");
    await modal.getByRole("button", { name: "Close" }).first().click();
    await expect(modal).toBeHidden();

    // Without an issue, the API changes the status alone
    await rows.nth(2).getByRole("button", { name: "Details" }).click();
    await expect(modal).toContainText(
      "This bug has no GitHub issue: only its status changes.",
    );
  });

  // variamos_ms_admin #370: a malformed address comes as stored, flagged,
  // to bug moderators only; the screen shows none it is not sent
  test("flags a malformed reporter address, and shows none it is not sent", async ({
    page,
  }) => {
    const guest = (id: string, address: object) => ({
      id,
      title: `Guest report ${id}`,
      priority: "low",
      status: "pending",
      category: "Editor",
      description: "Something fails.",
      attachments: [],
      ...address,
    });

    await page.route("**/bugs/local*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: [
            guest("local-1", {
              reporterEmail: "guest at uni",
              reporterEmailValid: false,
            }),
            guest("local-2", { reporterEmailValid: false }),
          ],
        }),
      });
    });

    await goToBugs(page);
    await page.getByText("Local Inbox").click();

    const rows = bugRows(page);
    const modal = page.getByRole("dialog");
    await expect(rows.nth(0)).toContainText(
      "guest at uni Address not well formed",
    );
    await expect(rows.nth(1)).toContainText("Guest");
    await expect(rows.nth(1)).not.toContainText("Address not well formed");

    await rows.nth(0).getByRole("button", { name: "Details" }).click();
    await expect(modal).toContainText(
      "Reporter Email: guest at uni Address not well formed",
    );
    await modal.getByRole("button", { name: "Close" }).first().click();
    await expect(modal).toBeHidden();

    await rows.nth(1).getByRole("button", { name: "Details" }).click();
    await expect(modal).toContainText("Reporter Email: N/A");
    await expect(modal).not.toContainText("Address not well formed");
  });

  test("should display Local Inbox bugs, access attachments, and perform Approve/Reject actions", async ({
    page,
  }) => {
    const mockLocalBugs = [
      {
        id: "local-1",
        title: "Local UI Crash",
        priority: "medium",
        status: "pending",
        category: "Editor",
        description: "Crash log",
        reporterEmail: "reporter@test.com",
        attachments: [
          {
            id: 1,
            filePath: "/uploads/screenshot.png",
            fileType: "image/png",
            bugId: "local-1",
            createdAt: "2026-10-27T10:00:00.000Z",
          },
        ],
      },
    ];

    await page.route("**/bugs/local*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          transactionId: "queryLocalBugs",
          data: mockLocalBugs,
        }),
      });
    });

    await page.route("**/bugs/local-1/status", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          transactionId: "updateStatus",
          data: { id: "local-1", status: "open" },
        }),
      });
    });

    await page.route("**/bugs/local-1/reject", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          transactionId: "rejectBug",
          data: { id: "local-1", status: "rejected" },
        }),
      });
    });

    await goToBugs(page);

    await page.getByText("Local Inbox").click();

    await expect(
      page.getByRole("button", { name: "Sync GitHub" }),
    ).not.toBeVisible();

    const row = bugRows(page).first();
    await expect(row.locator("a")).toHaveAttribute(
      "href",
      /.*\/uploads\/screenshot.png/,
    );
    await expect(row.getByRole("button", { name: "Approve" })).toBeVisible();
    await expect(row.getByRole("button", { name: "Reject" })).toBeVisible();

    await row.getByRole("button", { name: "Approve" }).click();
    await page
      .getByRole("dialog")
      .getByLabel("Target Repository (GitHub)")
      .selectOption("VariaMos/VariaMosPLE");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Approve & Send to GitHub" })
      .click();
    // Approval publishes a public issue: it waits for an explicit confirmation
    await expect(page.getByRole("dialog")).toContainText("visible to anyone");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Publish to GitHub" })
      .click();
    await expect(page.getByRole("dialog")).toBeHidden();

    await row.getByRole("button", { name: "Reject" }).click();
    await expect(page.getByRole("dialog")).toContainText(
      'Move "Local UI Crash" to the Trash Bin?',
    );
    await page.getByRole("button", { name: "Reject bug" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("should display Trash Bin bugs and perform Restore action", async ({
    page,
  }) => {
    const mockRejectedBugs = [
      {
        id: "local-2",
        title: "Duplicate issue",
        priority: "low",
        status: "rejected",
        category: "Editor",
        description: "Dup",
        reporterEmail: "another@test.com",
        attachments: [],
      },
    ];

    await page.route("**/bugs/local*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          transactionId: "queryLocalRejected",
          data: mockRejectedBugs,
        }),
      });
    });

    await page.route("**/bugs/local-2/restore", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          transactionId: "restoreBug",
          data: { id: "local-2", status: "pending" },
        }),
      });
    });

    await goToBugs(page);
    await page.getByText("Trash Bin").click();

    const row = bugRows(page).first();
    await expect(row.getByRole("button", { name: "Restore" })).toBeVisible();
    await expect(
      row.getByRole("button", { name: "Approve" }),
    ).not.toBeVisible();

    await row.getByRole("button", { name: "Restore" }).click();
  });

  test("should handle User Mode Modal (UserBugFormModal) visibility, validation, and submission", async ({
    page,
  }) => {
    await page.route("**/bugs*", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            transactionId: "createBug",
            data: {
              id: "user-bug-123",
              title: "User Bug Title",
              description: "User Bug Description",
              priority: "medium",
              category: "Editor",
              githubRepo: "",
            },
          }),
        });
      } else {
        await route.fulfill({
          status: 200,
          body: JSON.stringify({ data: [] }),
        });
      }
    });

    await goToBugs(page);

    await page.getByRole("button", { name: "Report a Bug" }).click();
    await expect(
      page.getByRole("dialog", { name: "Report a New Bug" }),
    ).toBeVisible();

    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cancel" })
      .click();
    await expect(page.getByRole("dialog")).toBeHidden();

    await page.getByRole("button", { name: "Report a Bug" }).click();
    await expect(page.getByRole("dialog").getByLabel("Priority")).toBeHidden();

    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Report Bug" })
      .click();
    await expect(page.getByText("Title is required")).toBeVisible();
    await expect(page.getByText("Description is required")).toBeVisible();

    await page.getByRole("dialog").getByLabel("Title").fill("User Bug Title");
    await page
      .getByRole("dialog")
      .getByLabel("Description")
      .fill("User Bug Description");
    await page
      .getByRole("dialog")
      .getByLabel("Category")
      .selectOption("Editor");

    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Report Bug" })
      .click();
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("should open bug report modal when clicking Report a problem in menu options", async ({
    page,
  }) => {
    await page.route("**/bugs*", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            transactionId: "createBug",
            data: {
              id: "user-bug-999",
              title: "Global Bug",
              description: "Global bug description",
              priority: "medium",
              category: "Editor",
              githubRepo: "",
            },
          }),
        });
      } else {
        await route.fulfill({
          status: 200,
          body: JSON.stringify({ data: [] }),
        });
      }
    });

    await page.goto("http://localhost:3000");

    const dropdownToggle = page.locator(
      ".variamos-header-options > .dropdown-toggle",
    );
    await expect(dropdownToggle).toBeVisible();
    await dropdownToggle.click();

    await page.getByText("Report a problem").click();
    await expect(page.locator(".modal-title")).toHaveText("Report a New Bug");

    // The field messages wait for a submission attempt: the interface shows
    // any .invalid-feedback that holds text
    const titleMessage = page.getByText("Title is required");
    const descriptionMessage = page.getByText("Description is required");
    await expect(titleMessage).toBeHidden();
    await expect(descriptionMessage).toBeHidden();
    await page
      .locator(".modal-footer")
      .getByRole("button", { name: "Report Bug" })
      .click();
    await expect(titleMessage).toBeVisible();
    await expect(descriptionMessage).toBeVisible();

    await page.locator("#bugTitle").fill("Global Bug");
    await page.locator("#bugDescription").fill("Global bug description");
    await page.locator("#bugCategory").selectOption("Editor");

    await page
      .locator(".modal-footer")
      .getByRole("button", { name: "Report Bug" })
      .click();
    await expect(page.locator(".modal-title")).not.toBeVisible();
  });
});
