// An address that runs a script once decoded
// cspell:ignore awindow
import type { Page } from "@playwright/test";
import { expect, test } from "../helpers/mockedTest";
import { mockSignedIn } from "../helpers/session";

// EV-149 lot 4 (FRS-23): an address asked by another page, through the
// variamosNavigate event, leaves the application only for a web address

const HOME = "http://localhost:3000/#/";

/** Asks the application to go to this address, as the menu or a page would. */
const askNavigation = (page: Page, address: string) =>
  page.evaluate((detail) => {
    document.dispatchEvent(new CustomEvent("variamosNavigate", { detail }));
  }, address);

test.describe("Navigation asked by another page (FRS-23)", () => {
  test.beforeEach(async ({ page }) => {
    await mockSignedIn(page, []);
    await page.goto(HOME);
    await expect(page.locator("main")).toBeVisible();
  });

  test("runs no script from a javascript:// address", async ({ page }) => {
    const warnings: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "warning") warnings.push(message.text());
    });

    await askNavigation(page, "javascript://x%0awindow.__frs23=1");

    await expect
      .poll(() => warnings)
      .toContain("Navigation refused: not a web address");
    expect(await page.evaluate(() => "__frs23" in window)).toBe(false);
    // Still home; the local build serves it under /variamos_admin/
    await expect(page).toHaveURL(/^http:\/\/localhost:3000\/.*#\/$/);
  });

  test("still leaves for a web address", async ({ page }) => {
    await askNavigation(page, "https://example.org/elsewhere");

    await expect(page).toHaveURL("https://example.org/elsewhere");
  });
});
