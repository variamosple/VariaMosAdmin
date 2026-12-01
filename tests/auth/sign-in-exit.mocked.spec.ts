// cspell:ignore framenavigated
import type { Page } from "@playwright/test";
import { expect, test } from "../helpers/mockedTest";
import { json, mockSignedIn, mockSignedOut } from "../helpers/session";

// EV-149 lot 2: a reset link opens with a session (FRS-02), a failed check
// of the link is not a dead link (FRS-05), and a sign-in leaves once (FRS-03)

const RESET_LINK = "http://localhost:3000/#/reset-password?token=t0k3n";

/**
 * Checks that the page does not leave the address within the time the old
 * layout took to send it home (300 ms after the session was known).
 */
const staysOn = async (page: Page, address: RegExp) => {
  await expect(page).toHaveURL(address);
  await expect(
    page.waitForURL((url) => !address.test(url.href), { timeout: 1500 }),
  ).rejects.toThrow();
};

/** Answers the check of the reset link as valid. */
const mockValidLink = (page: Page) =>
  page.route("**/auth/verify-token", (route) =>
    route.fulfill(json({ data: null })),
  );

test.describe("Reset link with a session open (FRS-02)", () => {
  test("shows the form to a signed-in account, and stays", async ({ page }) => {
    await mockSignedIn(page, ["my-account::update", "users::query"]);
    await mockValidLink(page);

    await page.goto(RESET_LINK);

    await expect(page.getByLabel("New Password")).toBeVisible();
    await staysOn(page, /#\/reset-password\?token=t0k3n$/);
    await expect(page.getByLabel("New Password")).toBeVisible();
  });

  test("shows the form to a guest", async ({ page }) => {
    await mockSignedIn(page, ["projects::query"], {
      id: "guest",
      user: "guest",
      name: "Guest",
      roles: ["Guest"],
    });
    await mockValidLink(page);

    await page.goto(RESET_LINK);

    await staysOn(page, /#\/reset-password\?token=t0k3n$/);
    await expect(page.getByLabel("New Password")).toBeVisible();
  });
});

test.describe("Check of the reset link (FRS-05)", () => {
  test("offers Retry when the admin does not answer, then the form", async ({
    page,
  }) => {
    await mockSignedOut(page);
    let calls = 0;
    await page.route("**/auth/verify-token", (route) => {
      calls += 1;
      return calls === 1
        ? route.fulfill({ status: 503, body: "" })
        : route.fulfill(json({ data: null }));
    });

    await page.goto(RESET_LINK);

    const retry = page.getByRole("button", { name: "Retry" });
    await expect(retry).toBeVisible();
    await expect(
      page.getByText(/This password reset link is invalid/),
    ).toBeHidden();

    await retry.click();

    await expect(page.getByLabel("New Password")).toBeVisible();
  });

  test("still calls a refused link dead", async ({ page }) => {
    await mockSignedOut(page);
    await page.route("**/auth/verify-token", (route) =>
      route.fulfill(
        json({ errorCode: "INVALID_INPUT", message: "Invalid token." }, 400),
      ),
    );

    await page.goto(RESET_LINK);

    await expect(
      page.getByText(/This password reset link is invalid/),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry" })).toBeHidden();
  });
});

test.describe("Leaving the sign-in page (FRS-03)", () => {
  // A zone with a country: in UTC, the country is not offered, nothing waits
  test.use({ timezoneId: "America/Bogota" });

  test("goes once to the page asked for, while the country is slow", async ({
    page,
  }) => {
    let isSignedIn = false;
    await page.route("**/auth/session-info", (route) =>
      isSignedIn
        ? route.fulfill(
            json({
              data: {
                user: {
                  id: "admin1",
                  user: "admin",
                  name: "Admin User",
                  email: "admin@example.com",
                  roles: ["Admin"],
                  permissions: ["my-account::update"],
                },
              },
            }),
          )
        : route.fulfill(json({ errorCode: 401, message: "Signed out" }, 401)),
    );
    await page.route("**/auth/sign-in", (route) => {
      isSignedIn = true;
      return route.fulfill(
        json({ data: { redirect: "http://localhost:3000/#/my-account" } }),
      );
    });
    // Longer than the 300 ms after which the old layout went home
    await page.route("**/auth/my-account/default-country", async (route) => {
      await new Promise((resolve) => {
        setTimeout(resolve, 1000);
      });
      await route.fulfill(json({ data: { saved: true } }));
    });
    await page.route("**/auth/my-account/preferences", (route) =>
      route.fulfill(json({ data: { timeZone: null, updatedAt: null } })),
    );

    await page.goto("http://localhost:3000/#/login");
    // Every page shown after the sign-in, in order: router or full load
    const visited: string[] = [];
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame()) visited.push(frame.url());
    });
    await page.locator('input[name="email"]').fill("admin@example.com");
    await page.locator('input[name="password"]').fill("Password123!");
    await page.locator('button[type="submit"]').click();

    await staysOn(page, /#\/my-account$/);
    // No other page in between, home included; the local build under
    // /variamos_admin/ adds loads of the same pages, hence no exact list
    expect(visited.some((url) => url.endsWith("#/my-account"))).toBe(true);
    expect(
      visited.filter((url) => !/#\/(login|my-account)$/.test(url)),
    ).toEqual([]);
  });
});
