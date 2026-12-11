import { HttpResponse, http } from "msw";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { server } from "@/shared/tests/mocks/server";
import { requestSignIn } from "./AuthRepository";
import {
  confirmMfaEnrollment,
  disableMfa,
  getMfaStatus,
  getPendingSignIn,
  requestSignInMfa,
  sendMfaEmailCode,
  startMfaEnrollment,
} from "./MfaRepository";

const apiTarget = (path: string) => {
  const base = AppConfig.ADMIN_API_URL || "";
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
};

describe("MfaRepository", () => {
  it("reads the status", async () => {
    const response = await getMfaStatus();

    expect(response.data).toEqual({
      available: true,
      enabled: false,
      recoveryCodesRemaining: 0,
    });
  });

  it("sends the password, then the code, then both to turn off", async () => {
    const bodies: Record<string, string>[] = [];
    const record =
      (data: object) =>
      async ({ request }: { request: Request }) => {
        bodies.push((await request.json()) as Record<string, string>);
        return HttpResponse.json({ data });
      };
    server.use(
      http.post(
        apiTarget("/auth/mfa/enrollment"),
        record({ otpauthUri: "otpauth://totp/x", secret: "ABC" }),
      ),
      http.post(
        apiTarget("/auth/mfa/enrollment/confirm"),
        record({ recoveryCodes: ["aaaaa-bbbbb"] }),
      ),
      http.post(apiTarget("/auth/mfa/disable"), record({})),
    );

    expect((await startMfaEnrollment({ password: "pass" })).data?.secret).toBe(
      "ABC",
    );
    expect((await confirmMfaEnrollment("123456")).data?.recoveryCodes).toEqual([
      "aaaaa-bbbbb",
    ]);
    await disableMfa({ password: "pass" }, "654321");

    expect(bodies).toEqual([
      { password: "pass" },
      { code: "123456" },
      { password: "pass", code: "654321" },
    ]);
  });

  it("asks a code by email, then sends it in place of the password (AUTH-06)", async () => {
    const bodies: Record<string, string>[] = [];
    const record =
      (data: object) =>
      async ({ request }: { request: Request }) => {
        bodies.push((await request.json()) as Record<string, string>);
        return HttpResponse.json({ data });
      };
    server.use(
      http.post(
        apiTarget("/auth/mfa/email-code"),
        record({ sentTo: "a***@example.test", validForSeconds: 600 }),
      ),
      http.post(
        apiTarget("/auth/mfa/enrollment"),
        record({ otpauthUri: "otpauth://totp/x", secret: "ABC" }),
      ),
      http.post(apiTarget("/auth/mfa/disable"), record({})),
    );

    expect((await sendMfaEmailCode("enrollment")).data).toEqual({
      sentTo: "a***@example.test",
      validForSeconds: 600,
    });
    await startMfaEnrollment({ emailCode: "12345678" });
    await disableMfa({ emailCode: "87654321" }, "654321");

    expect(bodies).toEqual([
      { purpose: "enrollment" },
      { emailCode: "12345678" },
      { emailCode: "87654321", code: "654321" },
    ]);
  });

  it("reads which proof the account gives", async () => {
    server.use(
      http.get(apiTarget("/auth/mfa"), () =>
        HttpResponse.json({
          data: {
            available: true,
            enabled: false,
            recoveryCodesRemaining: 0,
            proof: "email",
          },
        }),
      ),
    );

    expect((await getMfaStatus()).data?.proof).toBe("email");
  });

  it("gives the error of the server", async () => {
    server.use(
      http.post(apiTarget("/auth/sign-in/mfa"), () =>
        HttpResponse.json(
          { errorCode: "INVALID_INPUT", message: "The code is incorrect." },
          { status: 400 },
        ),
      ),
    );

    const response = await requestSignInMfa("000000");

    expect(response.errorCode).toBe("INVALID_INPUT");
    expect(response.message).toBe("The code is incorrect.");
  });
});

describe("requestSignIn", () => {
  it("gives back a sign-in that waits for the code, without an error", async () => {
    server.use(
      http.post(apiTarget("/auth/sign-in"), () =>
        HttpResponse.json({ data: { mfaRequired: true } }),
      ),
    );

    const response = await requestSignIn({ email: "a@b.c", password: "x" });

    expect(response.errorCode).toBeFalsy();
    expect(response.data?.mfaRequired).toBe(true);
  });

  it("leaves a normal sign-in as it is", async () => {
    server.use(
      http.post(apiTarget("/auth/sign-in"), () =>
        HttpResponse.json({ data: { redirect: "http://home" } }),
      ),
    );

    const response = await requestSignIn({ email: "a@b.c", password: "x" });

    expect(response.errorCode).toBeFalsy();
    expect(response.data?.redirect).toBe("http://home");
  });
});

describe("getPendingSignIn", () => {
  it("reads the days a browser may skip the code", async () => {
    server.use(
      http.get(apiTarget("/auth/sign-in/mfa"), () =>
        HttpResponse.json({
          data: { mfaRequired: true, trustedDeviceDays: 30 },
        }),
      ),
    );

    const response = await getPendingSignIn();

    expect(response.errorCode).toBeFalsy();
    expect(response.data).toEqual({ mfaRequired: true, trustedDeviceDays: 30 });
  });

  it("gives the refusal when no sign-in waits for a code", async () => {
    server.use(
      http.get(apiTarget("/auth/sign-in/mfa"), () =>
        HttpResponse.json(
          {
            errorCode: "UNAUTHORIZED_ACCESS",
            message: "No sign-in waits for a code.",
          },
          { status: 401 },
        ),
      ),
    );

    const response = await getPendingSignIn();

    expect(response.errorCode).toBe("UNAUTHORIZED_ACCESS");
  });

  it("refuses an answer without its days", async () => {
    server.use(
      http.get(apiTarget("/auth/sign-in/mfa"), () =>
        HttpResponse.json({ data: { mfaRequired: true } }),
      ),
    );

    const response = await getPendingSignIn();

    expect(response.errorCode).toBeTruthy();
    expect(response.data).toBeFalsy();
  });
});
