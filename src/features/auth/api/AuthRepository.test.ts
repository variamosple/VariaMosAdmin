import { HttpResponse, http } from "msw";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { server } from "@/shared/tests/mocks/server";
import { requestSignInAsGuest } from "./AuthRepository";

const apiTarget = (path: string) => {
  const base = AppConfig.ADMIN_API_URL || "";
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
};

/** The body of POST /auth/guest/sign-in. */
interface GuestSignInBody {
  guestId: string | null;
  guestSecret: string | null;
}

/** Answers the guest sign in, and keeps the bodies it received. */
const recordGuestSignIn = (answer: object) => {
  const bodies: GuestSignInBody[] = [];
  server.use(
    http.post(apiTarget("/auth/guest/sign-in"), async ({ request }) => {
      bodies.push((await request.json()) as GuestSignInBody);
      return HttpResponse.json({ data: answer });
    }),
  );
  return bodies;
};

// EV-146, SEC-14: the admin gives the same guest only with its secret
describe("requestSignInAsGuest", () => {
  it("sends the guest kept and its secret, and gives the secret back", async () => {
    const bodies = recordGuestSignIn({
      id: "guest-1",
      redirect: "https://app",
      guestSecret: "s3cr3t",
    });

    const response = await requestSignInAsGuest("guest-1", "s3cr3t");

    expect(bodies).toEqual([{ guestId: "guest-1", guestSecret: "s3cr3t" }]);
    expect(response.data?.guestSecret).toBe("s3cr3t");
  });

  it("sends both as null for a new guest", async () => {
    const bodies = recordGuestSignIn({ id: "guest-2", redirect: "" });

    await requestSignInAsGuest();
    await requestSignInAsGuest(null, null);

    expect(bodies).toEqual([
      { guestId: null, guestSecret: null },
      { guestId: null, guestSecret: null },
    ]);
  });

  it("sends a guest kept before the secrets with a null secret", async () => {
    const bodies = recordGuestSignIn({
      id: "guest-3",
      redirect: "",
      guestSecret: "n3w",
    });

    await requestSignInAsGuest("guest-3", null);

    expect(bodies).toEqual([{ guestId: "guest-3", guestSecret: null }]);
  });
});
