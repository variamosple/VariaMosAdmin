import type { Page, Route } from "@playwright/test";
import { expect, test } from "../helpers/mockedTest";
import { json, mockSignedIn } from "../helpers/session";

// The bell and the drawer of variamos-components 0.17 (EV-156, ADR-0121):
// the unread count comes from GET /notifications/counts of the notification
// service, the drawer loads ten notifications per page, and the question
// before emptying the trash says how many it deletes. A service older than
// the route answers 404: the bell then counts the first page, as in 0.16.

interface Item {
  id: string;
  templateKey: string;
  variables: Record<string, string>;
  metadata: Record<string, never>;
  isRead: boolean;
  createdAt: string;
}

const itemsOf = (folder: string, count: number): Item[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `${folder}-${index + 1}`,
    templateKey: "admin_alert",
    variables: {
      title: `${folder === "inbox" ? "Notice" : "Old notice"} ${index + 1}`,
      body: "Scheduled maintenance tonight.",
    },
    metadata: {},
    isRead: false,
    createdAt: new Date(Date.UTC(2026, 11, 6, 12, 0, 60 - index)).toISOString(),
  }));

const FOLDERS: Record<string, Item[]> = {
  inbox: itemsOf("inbox", 25),
  trash: itemsOf("trash", 3),
};

/** The routes of the notification service, not those of the admin (/v1/). */
const isServiceRoute = (url: URL) =>
  url.hostname === "localhost" &&
  !url.pathname.includes("/v1/") &&
  /\/notifications(\/counts)?$/.test(url.pathname);

/** Answers the notification service, with or without the counts route. */
const mockNotificationService = async (
  page: Page,
  { withCounts }: { withCounts: boolean },
) => {
  // The access token of the service, issued by the admin
  await page.route("**/v1/notifications/access-token", (route) =>
    route.fulfill(json({ data: { token: "e2e-token", expiresAt: null } })),
  );
  // No live updates in this test
  await page.route("**/socket.io/**", (route) => route.abort());
  await page.route(isServiceRoute, (route: Route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/counts")) {
      return withCounts
        ? route.fulfill(json({ unread: 25, inbox: 25, trash: 3 }))
        : route.fulfill(json({ message: "Cannot GET" }, 404));
    }
    const items = FOLDERS[url.searchParams.get("folder") ?? "inbox"] ?? [];
    const pageNumber = Number(url.searchParams.get("page") ?? "1");
    const limit = Number(url.searchParams.get("limit") ?? "10");
    const start = (pageNumber - 1) * limit;
    return route.fulfill(json(items.slice(start, start + limit)));
  });
};

const openRoles = async (page: Page) => {
  await page.route("**/v1/roles*", (route) =>
    route.fulfill(
      json({
        data: [{ id: 10, name: "Administrator" }],
        totalItems: 1,
        totalPages: 1,
        currentPage: 1,
      }),
    ),
  );
  await page.goto("http://localhost:3000/#/roles");
};

test.describe("Notification drawer (variamos-components 0.17)", () => {
  test("the bell counts every unread notification, the drawer pages and the trash says its count", async ({
    page,
  }) => {
    await mockSignedIn(page, ["roles::query"]);
    await mockNotificationService(page, { withCounts: true });
    await openRoles(page);

    // 25 unread, though the first page holds ten
    const bell = page.getByRole("button", {
      name: "Notifications, 25 unread",
    });
    await expect(bell).toBeVisible();
    await bell.click();

    const drawer = page.getByRole("dialog", { name: "Notifications" });
    const cards = drawer.getByRole("article");
    await expect(cards).toHaveCount(10);

    await drawer.getByRole("button", { name: "Load more" }).click();
    await expect(cards).toHaveCount(20);
    await drawer.getByRole("button", { name: "Load more" }).click();
    await expect(cards).toHaveCount(25);
    // Every notification of the inbox is shown: nothing more to load
    await expect(
      drawer.getByRole("button", { name: "Load more" }),
    ).not.toBeVisible();

    await drawer.getByRole("button", { name: "Trash", exact: true }).click();
    await expect(cards).toHaveCount(3);
    await expect(cards.first()).toContainText("Old notice 1");
    await drawer.getByRole("button", { name: "Empty Trash" }).click();
    await expect(
      page.getByText(
        "Delete the 3 notifications in the trash for good? This cannot be undone.",
      ),
    ).toBeVisible();
  });

  test("with a service older than the counts route, the bell counts the first page", async ({
    page,
  }) => {
    await mockSignedIn(page, ["roles::query"]);
    await mockNotificationService(page, { withCounts: false });
    await openRoles(page);

    const bell = page.getByRole("button", {
      name: "Notifications, 10 unread",
    });
    await expect(bell).toBeVisible();
    await bell.click();

    const drawer = page.getByRole("dialog", { name: "Notifications" });
    await expect(drawer.getByRole("article")).toHaveCount(10);
    // A full page: the next one may hold more
    await expect(
      drawer.getByRole("button", { name: "Load more" }),
    ).toBeVisible();
  });
});
