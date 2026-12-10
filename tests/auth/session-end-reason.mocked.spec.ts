import type { Page } from "@playwright/test";
import { expect, test } from "../helpers/mockedTest";
import { ADMIN, json } from "../helpers/session";

// EV-163 (ADR-0140): the 401 that ends a session says why in data.reason,
// and the sign-in page says it; "Sign out everywhere" in My account ends
// every session of the account, this browser's included

const ACCOUNT_PERMISSIONS = ["my-account::query", "my-account::update"];

/** The 401 of session-info for a session the admin ended. */
const sessionEnded = (reason: string) =>
  json(
    {
      errorCode: "UNAUTHORIZED_ACCESS",
      message: "Your session has ended, please log in again.",
      data: { reason },
    },
    401,
  );

/** The 401 of session-info without a cookie. */
const NO_SESSION = json(
  { errorCode: "UNAUTHORIZED_ACCESS", message: "Unauthorized" },
  401,
);

/**
 * Answers session-info as `state.answer` says, and counts the checks: an
 * answer the page loops on would show in the count.
 */
const routeSessionInfo = async (
  page: Page,
  state: { answer: "signed-in" | "no-session" | string },
) => {
  const checks = { count: 0 };
  await page.route("**/auth/session-info", (route) => {
    checks.count += 1;
    if (state.answer === "signed-in") {
      return route.fulfill(
        json({
          data: { user: { ...ADMIN, permissions: ACCOUNT_PERMISSIONS } },
        }),
      );
    }
    return route.fulfill(
      state.answer === "no-session" ? NO_SESSION : sessionEnded(state.answer),
    );
  });
  await page.route("**/auth/my-account/preferences", (route) =>
    route.fulfill(json({ data: { timeZone: null, updatedAt: null } })),
  );
  return checks;
};

/** The account and the second factor read by My account. */
const routeMyAccount = async (page: Page) => {
  await page.route("**/auth/my-account", (route) =>
    route.fulfill(
      json({
        data: {
          ...ADMIN,
          countryCode: "CO",
          countryName: "Colombia",
          isEnabled: true,
          isDeleted: false,
          createdAt: "2026-07-20T22:00:00.000Z",
        },
      }),
    ),
  );
  await page.route("**/auth/mfa", (route) =>
    route.fulfill(
      json({
        data: { available: true, enabled: false, recoveryCodesRemaining: 0 },
      }),
    ),
  );
};

test.describe("End of a session and Sign out everywhere (EV-163)", () => {
  test.beforeEach(async ({ context }) => {
    await context.clearCookies();
  });

  test("says why when the admin ends the session of an open page", async ({
    page,
  }) => {
    await page.clock.install();
    const state = { answer: "signed-in" };
    const checks = await routeSessionInfo(page, state);
    await routeMyAccount(page);
    await page.goto("http://localhost:3000/#/my-account");
    await expect(
      page.getByRole("heading", { name: "My account" }),
    ).toBeVisible();

    state.answer = "session-too-old";
    await page.clock.fastForward(60_000);
    await page.clock.fastForward(1_000);

    await expect(page).toHaveURL(/#\/login/);
    await expect(
      page.getByText("For your security, a session lasts at most 7 days."),
    ).toBeVisible();
    // The precise message takes the place of the generic one
    await expect(
      page.getByText("Your session has ended. Please sign in again."),
    ).toHaveCount(0);

    // No loop: the sign-in page does not keep asking
    const seen = checks.count;
    await page.clock.fastForward(5 * 60_000);
    expect(checks.count).toBeLessThanOrEqual(seen + 1);
  });

  test("says why on arrival when the cookie was cut", async ({ page }) => {
    await routeSessionInfo(page, { answer: "session-ended" });
    await page.goto("http://localhost:3000/#/login");

    const notice = page.getByRole("alert").filter({
      hasText: "Your session was ended",
    });
    await expect(notice).toBeVisible();

    await notice.getByRole("button", { name: /close/i }).click();
    await expect(page.getByText("Your session was ended")).toHaveCount(0);
  });

  test("says nothing when no one was signed in", async ({ page }) => {
    await routeSessionInfo(page, { answer: "no-session" });
    await page.goto("http://localhost:3000/#/login");

    await expect(
      page.getByRole("button", { name: "Sign in", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("signs out everywhere after a confirmation", async ({ page }) => {
    const state = { answer: "signed-in" };
    await routeSessionInfo(page, state);
    await routeMyAccount(page);
    let signOuts = 0;
    await page.route("**/auth/sign-out-everywhere", (route) => {
      signOuts += 1;
      // The admin clears the cookie of this browser too
      state.answer = "no-session";
      return route.fulfill(json({ transactionId: "signOutEverywhere" }));
    });
    await page.route("**/auth/logout", (route) =>
      route.fulfill(json({ data: null })),
    );
    await page.goto("http://localhost:3000/#/my-account");

    await page.getByRole("button", { name: "Sign out everywhere" }).click();
    const dialog = page.getByRole("dialog", { name: "Sign out everywhere" });
    await expect(dialog).toContainText("this one included");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    expect(signOuts).toBe(0);

    await page.getByRole("button", { name: "Sign out everywhere" }).click();
    await dialog.getByRole("button", { name: "Sign out everywhere" }).click();

    await expect(page).toHaveURL(/#\/login/);
    expect(signOuts).toBe(1);
    await expect(page.getByText("Signed out everywhere")).toBeVisible();
  });

  test("offers no Sign out everywhere to a guest", async ({ page }) => {
    await page.route("**/auth/session-info", (route) =>
      route.fulfill(
        json({
          data: {
            user: {
              ...ADMIN,
              id: "guest-1",
              roles: ["Guest"],
              permissions: [],
            },
          },
        }),
      ),
    );
    await page.route("**/auth/my-account/preferences", (route) =>
      route.fulfill(json({ data: { timeZone: null, updatedAt: null } })),
    );
    await page.goto("http://localhost:3000/#/my-account");

    await expect(page.getByText(/A guest session never may/)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Sign out everywhere" }),
    ).toHaveCount(0);
  });
});
