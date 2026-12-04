import type { Page } from "@playwright/test";
import { expect, test } from "../helpers/mockedTest";
import { ADMIN, json } from "../helpers/session";

// variamos-components 0.15.0 (EV-155): the code of the admin domain ends the
// session (TRV-79), and a guest is given again only with its secret, which
// a sign out forgets (EV-146, SEC-14, CMP-16, ADR-0101)

const GUEST_ID = "6f1c2b8e-3d4a-4b5c-9e7f-0a1b2c3d4e5f";
const GUEST_SECRET = "s3cr3t-of-the-guest";
const GUEST = {
  id: GUEST_ID,
  user: "guest-6f1c2b8e",
  name: "Guest",
  email: "",
  roles: ["Guest"],
};

/** The answer of session-info for an expired session or a closed account. */
const SESSION_OVER = json(
  {
    errorCode: "UNAUTHORIZED_ACCESS",
    message: "Your session has expired, please log in again.",
  },
  401,
);

/** The body of POST /auth/guest/sign-in. */
interface GuestSignInBody {
  guestId: string | null;
  guestSecret: string | null;
}

/** The guest and its secret, as this browser keeps them. */
const keptGuest = (page: Page) =>
  page.evaluate(() => ({
    id: window.localStorage.getItem("guestId"),
    secret: window.localStorage.getItem("guestSecret"),
  }));

test.describe("Session end and guest secret (variamos-components 0.15.0)", () => {
  test.beforeEach(async ({ context }) => {
    await context.clearCookies();
  });

  test("sends to the sign in page when session-info answers UNAUTHORIZED_ACCESS", async ({
    page,
  }) => {
    await page.clock.install();
    const admin = { signedIn: true };
    await page.route("**/auth/session-info", (route) =>
      route.fulfill(
        admin.signedIn
          ? json({
              data: { user: { ...ADMIN, permissions: ["roles::query"] } },
            })
          : SESSION_OVER,
      ),
    );
    await page.route("**/auth/my-account/preferences", (route) =>
      route.fulfill(json({ data: { timeZone: null, updatedAt: null } })),
    );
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
    await expect(page.getByText("Administrator")).toBeVisible();

    admin.signedIn = false;
    await page.clock.fastForward(60_000);
    await page.clock.fastForward(1_000);

    await expect(page).toHaveURL(/#\/login\?reason=session-expired/);
  });

  test("sends the guest secret back, and forgets the guest at sign out", async ({
    page,
  }) => {
    const session = { guest: false };
    const bodies: GuestSignInBody[] = [];
    await page.route("**/auth/session-info", (route) =>
      route.fulfill(
        session.guest
          ? json({ data: { user: { ...GUEST, permissions: [] } } })
          : SESSION_OVER,
      ),
    );
    await page.route("**/auth/my-account/preferences", (route) =>
      route.fulfill(json({ data: { timeZone: null, updatedAt: null } })),
    );
    await page.route("**/auth/guest/sign-in", (route) => {
      bodies.push(route.request().postDataJSON() as GuestSignInBody);
      session.guest = true;
      return route.fulfill(
        json({
          data: {
            id: GUEST_ID,
            redirect: "http://localhost:3000/#/my-account",
            guestSecret: GUEST_SECRET,
          },
        }),
      );
    });
    await page.route("**/auth/logout", (route) => {
      session.guest = false;
      return route.fulfill(json({ data: null }));
    });
    let signIns = 0;
    // Each sign in starts from a new page whose session was checked: a
    // change of the hash alone would keep the page of the guest before,
    // whose check, answered after the click, would end the new session.
    // The sign in leaves for My account, inside the main layout, whose
    // header replaces the one of the sign-in page: the test waits for that
    // page before it opens a menu or reads the storage
    const signInAsGuest = async () => {
      await page.goto("about:blank");
      const checked = page.waitForResponse("**/auth/session-info");
      await page.goto("http://localhost:3000/#/login");
      await checked;
      await page.getByRole("button", { name: "Continue as a Guest" }).click();
      await expect.poll(() => bodies.length).toBe(signIns + 1);
      await expect(
        page.getByRole("heading", { name: "My account", level: 1 }),
      ).toBeVisible();
      signIns += 1;
    };

    // A new guest: nothing to send, the secret is kept
    await signInAsGuest();
    expect(bodies[0]).toEqual({ guestId: null, guestSecret: null });
    await expect
      .poll(() => keptGuest(page))
      .toEqual({ id: GUEST_ID, secret: GUEST_SECRET });

    // The cookie ends without a sign out: the same guest comes back
    session.guest = false;
    await signInAsGuest();
    expect(bodies[1]).toEqual({ guestId: GUEST_ID, guestSecret: GUEST_SECRET });

    // A sign out forgets the guest: the next one is a new guest
    await page.getByRole("button", { name: GUEST.name }).click();
    await page.getByRole("button", { name: "Logout" }).click();
    await expect
      .poll(() => keptGuest(page))
      .toEqual({ id: null, secret: null });
    await signInAsGuest();
    expect(bodies[2]).toEqual({ guestId: null, guestSecret: null });
  });
});
