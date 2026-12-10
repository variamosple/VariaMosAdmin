import { HttpResponse, http } from "msw";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { server } from "@/shared/tests/mocks/server";
import { dismissSessionEnd, sessionEndReason } from "../domain/SessionEnd";
import {
  getSessionInfo,
  requestSignInAsGuest,
  requestSignOutEverywhere,
} from "./AuthRepository";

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

/** Answers session-info with a status and a body. */
const answerSessionInfo = (status: number, body: object | string) =>
  server.use(
    http.get(apiTarget("/auth/session-info"), () =>
      typeof body === "string"
        ? new HttpResponse(body, { status })
        : HttpResponse.json(body, { status }),
    ),
  );

const sessionEnd = (reason: string) => ({
  errorCode: "UNAUTHORIZED_ACCESS",
  message: "Your session has ended, please log in again.",
  data: { reason },
});

// EV-163, ADR-0140: the 401 that ends a session says why in data.reason
describe("getSessionInfo and the end of a session", () => {
  afterEach(() => dismissSessionEnd());

  it.each(["session-expired", "session-too-old", "session-ended"])(
    "keeps the reason %s of a 401",
    async (reason) => {
      answerSessionInfo(401, sessionEnd(reason));

      const response = await getSessionInfo();

      expect(response.errorCode).toBe("UNAUTHORIZED_ACCESS");
      expect(sessionEndReason()).toBe(reason);
    },
  );

  it("keeps no reason the front does not know", async () => {
    answerSessionInfo(401, sessionEnd("toString"));
    await getSessionInfo();
    expect(sessionEndReason()).toBeNull();
  });

  it("forgets the reason on a 401 without one: no cookie any more", async () => {
    answerSessionInfo(401, sessionEnd("session-ended"));
    await getSessionInfo();

    answerSessionInfo(401, { errorCode: "UNAUTHORIZED_ACCESS", message: "" });
    await getSessionInfo();

    expect(sessionEndReason()).toBeNull();
  });

  it("forgets the reason once a session is open", async () => {
    answerSessionInfo(401, sessionEnd("session-too-old"));
    await getSessionInfo();

    answerSessionInfo(200, { data: { user: { id: "1" } } });
    await getSessionInfo();

    expect(sessionEndReason()).toBeNull();
  });

  it("keeps the reason when the admin did not answer", async () => {
    answerSessionInfo(401, sessionEnd("session-ended"));
    await getSessionInfo();

    answerSessionInfo(502, "<html>Bad gateway</html>");
    await getSessionInfo();

    expect(sessionEndReason()).toBe("session-ended");
  });
});

describe("requestSignOutEverywhere", () => {
  it("posts to the admin and succeeds", async () => {
    let calls = 0;
    server.use(
      http.post(apiTarget("/auth/sign-out-everywhere"), () => {
        calls += 1;
        return HttpResponse.json({ transactionId: "signOutEverywhere" });
      }),
    );

    const response = await requestSignOutEverywhere();

    expect(calls).toBe(1);
    expect(response.errorCode).toBeFalsy();
  });

  it("gives the refusal of a guest as an error", async () => {
    server.use(
      http.post(apiTarget("/auth/sign-out-everywhere"), () =>
        HttpResponse.json(
          { errorCode: "FORBIDDEN", message: "Forbidden" },
          { status: 403 },
        ),
      ),
    );

    const response = await requestSignOutEverywhere();

    expect(response.errorCode).toBe("FORBIDDEN");
    expect(response.message).toBeTruthy();
  });
});
