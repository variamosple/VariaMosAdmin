import { expect, test } from "../helpers/mockedTest";
import { mockSignedIn } from "../helpers/session";

test.describe("Microservices - Complete Mocked E2E Workflow", () => {
  const mockMicroservices = [
    {
      id: "ms-admin",
      serviceName: "variamos_ms_admin",
      displayName: "Administration Service",
      state: "running",
      health: {
        status: "UP",
        responseTimeMs: 28,
        checkedAt: "2026-09-21T00:00:00Z",
      },
      uptimeSummary: {
        uptime30dPercentage: 99.8,
        history: [{ date: "2026-09-20", status: "UP" }],
      },
      targetUrl: "http://localhost:4000",
      replicasCount: 1,
      containers: [
        {
          id: "c-admin",
          name: "variamos_ms_admin_aws_main",
          state: "running",
          status: "Up 2 hours",
          created: "2026-09-20T00:00:00Z",
          labels: {},
          // Sampled every 30 s by the admin (EV-86 lot 2)
          resources: {
            cpuPercent: 2.5,
            memoryUsedBytes: 152 * 1024 * 1024,
            memoryLimitBytes: 4096 * 1024 * 1024,
            sampledAt: "2026-09-21T00:00:00Z",
          },
        },
      ],
    },
    {
      id: "ms-languages",
      serviceName: "variamos_ms_languages",
      displayName: "Languages Service",
      state: "exited",
      health: {
        status: "DOWN",
        responseTimeMs: 0,
        checkedAt: "2026-09-21T00:00:00Z",
      },
      uptimeSummary: {
        uptime30dPercentage: 94.5,
        history: [{ date: "2026-09-20", status: "DOWN" }],
      },
      targetUrl: "http://localhost:3000",
      replicasCount: 0,
    },
  ];

  test.beforeEach(async ({ page, context }) => {
    await context.clearCookies();

    // Mock session info
    await mockSignedIn(page, [
      "micro-services::query",
      "micro-services::update",
    ]);
  });

  test("should load dashboard, display metrics/uptime, trigger refresh, configure params, and manage container lifecycle", async ({
    page,
  }) => {
    // Mock microservices list query
    await page.route("**/v1/micro-services?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: mockMicroservices,
          totalCount: 2,
        }),
      });
    });

    // Mock configurations subpath
    await page.route(
      "**/v1/micro-services/variamos_ms_admin/configurations*",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            data: [
              {
                id: 1,
                serviceName: "variamos_ms_admin",
                key: "PORT",
                value: "4000",
                type: "string",
                isSecret: false,
                isReadOnly: false,
                description: "Port number",
              },
            ],
          }),
        });
      },
    );

    // Mock audit logs subpath
    await page.route(
      "**/v1/micro-services/variamos_ms_admin/audit-logs*",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ data: [] }),
        });
      },
    );

    // Mock check subpath
    let checkTriggered = false;
    await page.route("**/v1/micro-services/check*", async (route) => {
      checkTriggered = true;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        // The server answers no data: the results come with the next list
        body: JSON.stringify({ transactionId: "triggerHealthChecks" }),
      });
    });

    // Mock stop subpath
    await page.route(
      "**/v1/micro-services/variamos_ms_admin/stop*",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true }),
        });
      },
    );

    // Mock start subpath
    await page.route(
      "**/v1/micro-services/variamos_ms_languages/start*",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true }),
        });
      },
    );

    // 2. Navigate: the session is the mocked session-info
    await page.goto("http://localhost:3000/#/monitoring");

    // Verify main page title
    await expect(page.locator("h1")).toHaveText(
      "Microservices & System Status",
    );

    // 3. Verify Table Rows and Data
    const adminRow = page.locator("tr", { hasText: "Administration Service" });
    await expect(adminRow.locator("td").nth(1)).toContainText("UP");
    await expect(adminRow.locator("td").nth(2)).toContainText("28 ms");
    await expect(adminRow.locator("td").nth(3)).toContainText("2.5 %");
    await expect(adminRow.locator("td").nth(4)).toContainText(
      "152 MB / 4.0 GB",
    );
    await expect(adminRow.locator("td").nth(5)).toContainText("99.8%");
    await expect(
      adminRow.locator('button[title="Restart Service"]'),
    ).toBeVisible();
    await expect(
      adminRow.locator('button[title="Stop Service"]'),
    ).toBeVisible();

    const langRow = page.locator("tr", { hasText: "Languages Service" });
    await expect(langRow.locator("td").nth(1)).toContainText("DOWN");
    // A stopped service has no CPU or memory
    await expect(langRow.locator("td").nth(3)).toHaveText("—");
    await expect(langRow.locator("td").nth(5)).toContainText("94.5%");
    await expect(
      langRow.locator('button[title="Start Service"]'),
    ).toBeVisible();

    // 4. Test Manual Health Check Trigger ("Refresh" button)
    const refreshButton = page.getByRole("button", { name: "Refresh" });
    await expect(refreshButton).toBeVisible();
    const checkResponsePromise = page.waitForResponse((res) =>
      res.url().includes("/v1/micro-services/check"),
    );
    await refreshButton.click();
    await checkResponsePromise;
    expect(checkTriggered).toBeTruthy();

    // 5. Test Page Refresh Select Option and turn Off to avoid unmounting rows during test
    const refreshSelect = page.getByLabel("Page auto-refresh interval");
    await expect(refreshSelect).toBeVisible();
    await refreshSelect.selectOption("0");
    await expect(refreshSelect).toHaveValue("0");

    // 6. Test Service Configuration Modal
    const configBtn = adminRow.locator(
      'button[title="Configure service parameters"]',
    );
    await configBtn.click();
    const modalTitle = page.getByText(
      "Settings & Audit - Administration Service",
    );
    await expect(modalTitle).toBeVisible();
    // Scope to the modal: the monitoring table behind it also renders cells
    // containing "port", so an unscoped, non-exact match resolves to two elements.
    await expect(
      page.getByRole("dialog").getByRole("cell", { name: "PORT", exact: true }),
    ).toBeVisible();

    // Close modal via modal footer Close button
    await page.getByTestId("config-modal-close-btn").click();
    await expect(modalTitle).not.toBeVisible();

    // Ensure we are still on the monitoring page
    await expect(page).toHaveURL(/.*#\/monitoring.*/);

    // 7. Test Stop Container Confirmation Flow
    const updatedAdminRow = page.locator("tr", {
      hasText: "Administration Service",
    });
    await updatedAdminRow.locator('button[title="Stop Service"]').click();
    await expect(page.getByText("Stop Administration Service?")).toBeVisible();
    await page.getByRole("button", { name: "Stop microservice" }).click();

    // 8. Test Start Container Confirmation Flow
    await langRow.locator('button[title="Start Service"]').click();
    await expect(page.getByText("Start Languages Service?")).toBeVisible();
    await page.getByRole("button", { name: "Start microservice" }).click();
  });

  test("suggests a maintenance announcement to whoever may send one (EV-86)", async ({
    page,
  }) => {
    await mockSignedIn(page, [
      "micro-services::query",
      "micro-services::update",
      "admin::notifications::dispatch",
    ]);
    await page.route("**/v1/micro-services?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: mockMicroservices,
          totalCount: 2,
        }),
      });
    });
    await page.goto("http://localhost:3000/#/monitoring");

    const adminRow = page.locator("tr", { hasText: "Administration Service" });
    await adminRow.locator('button[title="Announce maintenance"]').click();

    await expect(
      page.getByRole("heading", { name: "Announce a maintenance?" }),
    ).toBeVisible();
    await expect(page.getByLabel("Title")).toHaveValue(
      "Maintenance: Administration Service",
    );
    await expect(page.getByLabel("Message")).toHaveValue(
      /^Administration Service will restart at \d{2}:\d{2} UTC/,
    );
  });

  test("shows the background tasks of the admin, a failing one first (ADM-N34)", async ({
    page,
  }) => {
    await page.route("**/v1/micro-services?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: mockMicroservices,
          totalCount: 2,
        }),
      });
    });
    const now = new Date().toISOString();
    await page.route("**/v1/background-tasks", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: [
            {
              name: "Journals purge",
              intervalMs: 86400000,
              running: false,
              lastRunAt: now,
              lastSuccessAt: now,
              lastFailureAt: null,
              consecutiveFailures: 0,
            },
            {
              name: "Periodic bugs synchronization",
              intervalMs: 900000,
              running: false,
              lastRunAt: now,
              lastSuccessAt: null,
              lastFailureAt: now,
              consecutiveFailures: 3,
            },
          ],
          totalCount: 2,
        }),
      });
    });
    await page.goto("http://localhost:3000/#/monitoring");

    const block = page.getByRole("region", { name: "Background tasks" });
    await expect(block).toBeVisible();
    await expect(block.getByRole("listitem")).toHaveText([
      "Periodic bugs synchronization: failing (3 in a row), never succeeded.",
      "Journals purge: last run less than a minute ago.",
    ]);
    await expect(block.getByRole("alert")).toContainText(
      "Periodic bugs synchronization: failing",
    );
  });

  test("keeps service configuration read-only without configurations::update and blocks inline editing of secrets", async ({
    page,
  }) => {
    // beforeEach grants micro-services::query and micro-services::update only
    await page.route("**/v1/micro-services?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: mockMicroservices, totalCount: 2 }),
      });
    });
    await page.route(
      "**/v1/micro-services/variamos_ms_admin/configurations*",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            data: [
              {
                id: 1,
                serviceName: "variamos_ms_admin",
                key: "PORT",
                value: "4000",
                type: "number",
                isSecret: false,
                isReadOnly: false,
              },
              {
                id: 2,
                serviceName: "variamos_ms_admin",
                key: "DB_PASSWORD",
                value: "********",
                type: "string",
                isSecret: true,
                isReadOnly: false,
              },
            ],
          }),
        });
      },
    );
    await page.route(
      "**/v1/micro-services/variamos_ms_admin/audit-logs*",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ data: [] }),
        });
      },
    );

    await page.goto("http://localhost:3000/#/monitoring");
    const adminRow = page.locator("tr", { hasText: "Administration Service" });
    await adminRow
      .locator('button[title="Configure service parameters"]')
      .click();

    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("cell", { name: "PORT", exact: true }),
    ).toBeVisible();
    await expect(
      dialog.getByRole("cell", { name: "DB_PASSWORD", exact: true }),
    ).toBeVisible();
    await expect(dialog.getByText("********")).toBeVisible();
    await expect(dialog.getByText("Secret", { exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: /Edit /i })).toHaveCount(0);
    await expect(
      dialog.getByRole("button", { name: /Add parameter/i }),
    ).toHaveCount(0);
  });

  test("allows editing non-secret parameters when both micro-services::update and configurations::update are granted, while keeping secrets protected", async ({
    page,
  }) => {
    await mockSignedIn(page, [
      "micro-services::query",
      "micro-services::update",
      "configurations::update",
    ]);
    await page.route("**/v1/micro-services?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: mockMicroservices, totalCount: 2 }),
      });
    });
    let updatedPayload: { value: string } | null = null;
    await page.route(
      "**/v1/micro-services/variamos_ms_admin/configurations/PORT",
      async (route) => {
        if (route.request().method() === "PUT") {
          updatedPayload = route.request().postDataJSON() as { value: string };
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              data: {
                id: 1,
                serviceName: "variamos_ms_admin",
                key: "PORT",
                value: updatedPayload.value,
                type: "number",
                isSecret: false,
                isReadOnly: false,
              },
            }),
          });
          return;
        }
        await route.continue();
      },
    );
    await page.route(
      "**/v1/micro-services/variamos_ms_admin/configurations",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            data: [
              {
                id: 1,
                serviceName: "variamos_ms_admin",
                key: "PORT",
                value: "4000",
                type: "number",
                isSecret: false,
                isReadOnly: false,
              },
              {
                id: 2,
                serviceName: "variamos_ms_admin",
                key: "DB_PASSWORD",
                value: "********",
                type: "string",
                isSecret: true,
                isReadOnly: false,
              },
            ],
          }),
        });
      },
    );
    await page.route(
      "**/v1/micro-services/variamos_ms_admin/audit-logs*",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ data: [] }),
        });
      },
    );

    await page.goto("http://localhost:3000/#/monitoring");
    const adminRow = page.locator("tr", { hasText: "Administration Service" });
    await adminRow
      .locator('button[title="Configure service parameters"]')
      .click();

    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("button", { name: "Edit PORT" }),
    ).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Edit DB_PASSWORD" }),
    ).toHaveCount(0);
    await expect(
      dialog.getByRole("button", { name: /Add parameter/i }),
    ).toHaveCount(0);

    await dialog.getByRole("button", { name: "Edit PORT" }).click();
    const input = dialog.getByLabel("New value for PORT");
    await input.fill("4100");
    await dialog.getByRole("button", { name: "Save PORT" }).click();

    await expect(dialog.getByText("4100")).toBeVisible();
    expect(updatedPayload).toEqual({ value: "4100" });
  });
});
