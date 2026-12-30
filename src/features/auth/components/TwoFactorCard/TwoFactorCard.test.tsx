// A base32 test secret
// cspell:ignore JBSWY DPEHPK
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { HttpResponse, http } from "msw";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { server } from "@/shared/tests/mocks/server";
import { renderWithQuery as render } from "@/shared/tests/queryTestUtils";
import { TwoFactorCard } from "./index";

const apiTarget = (path: string) => {
  const base = AppConfig.ADMIN_API_URL || "";
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
};

const CODES = Array.from({ length: 10 }, (_, i) => `aaaa${i}-bbbbb`);

/** A server that turns the factor on and off, as the admin does. */
function mfaServer(
  initial: {
    available?: boolean;
    enabled?: boolean;
    proof?: "password" | "email";
  } = {},
) {
  const state = {
    available: initial.available ?? true,
    enabled: initial.enabled ?? false,
    ...(initial.proof ? { proof: initial.proof } : {}),
  };
  const bodies: Record<string, string>[] = [];
  server.use(
    http.get(apiTarget("/auth/mfa"), () =>
      HttpResponse.json({
        data: {
          ...state,
          recoveryCodesRemaining: state.enabled ? 10 : 0,
        },
      }),
    ),
    http.post(apiTarget("/auth/mfa/enrollment"), async ({ request }) => {
      const body = (await request.json()) as Record<string, string>;
      bodies.push(body);
      if (body.password !== "Right-pass-1" && body.emailCode !== "12345678") {
        return HttpResponse.json(
          { errorCode: "INVALID_INPUT", message: "The password is incorrect." },
          { status: 400 },
        );
      }
      return HttpResponse.json({
        data: {
          otpauthUri: "otpauth://totp/VariaMos:ana%40example.com?secret=ABC",
          secret: "JBSWY3DPEHPK3PXP",
        },
      });
    }),
    http.post(
      apiTarget("/auth/mfa/enrollment/confirm"),
      async ({ request }) => {
        bodies.push((await request.json()) as Record<string, string>);
        state.enabled = true;
        return HttpResponse.json({ data: { recoveryCodes: CODES } });
      },
    ),
    http.post(apiTarget("/auth/mfa/email-code"), async ({ request }) => {
      bodies.push((await request.json()) as Record<string, string>);
      return HttpResponse.json({
        data: { sentTo: "a***@example.test", validForSeconds: 600 },
      });
    }),
    http.post(apiTarget("/auth/mfa/disable"), async ({ request }) => {
      bodies.push((await request.json()) as Record<string, string>);
      state.enabled = false;
      return HttpResponse.json({ data: null });
    }),
  );
  return { state, bodies };
}

describe("TwoFactorCard", () => {
  it("turns the factor on: password, QR code, first code, recovery codes", async () => {
    const user = userEvent.setup();
    const { bodies } = mfaServer();
    render(<TwoFactorCard />);

    await user.click(await screen.findByRole("button", { name: "Turn on" }));
    await user.type(
      screen.getByLabelText("Confirm your password"),
      "Right-pass-1",
    );
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(
      await screen.findByTitle("QR code of the authenticator app"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("mfa-secret")).toHaveTextContent(
      "JBSWY3DPEHPK3PXP",
    );

    await user.type(screen.getByLabelText("Code from the app"), "123456");
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Turn on",
      }),
    );

    const codes = await screen.findByTestId("recovery-codes");
    expect(within(codes).getAllByRole("listitem")).toHaveLength(10);
    expect(codes).toHaveTextContent("aaaa0-bbbbb");

    await user.click(screen.getByRole("button", { name: "I have saved them" }));

    expect(await screen.findByText("On")).toBeInTheDocument();
    expect(screen.getByText(/10 recovery code\(s\) left/)).toBeInTheDocument();
    expect(bodies).toEqual([{ password: "Right-pass-1" }, { code: "123456" }]);
  });

  // FRS-17: the file address must outlive the click, or some browsers write
  // no file
  it("keeps the file of the recovery codes reachable after the click", async () => {
    const user = userEvent.setup();
    mfaServer();
    const createObjectURL = vi.fn(() => "blob:codes");
    const revokeObjectURL = vi.fn();
    // jsdom has no blob addresses: both are put in place for this test
    const { createObjectURL: created, revokeObjectURL: revoked } = URL;
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    let linkInPage = false;
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        linkInPage = document.body.contains(this);
      });
    try {
      render(<TwoFactorCard />);
      await user.click(await screen.findByRole("button", { name: "Turn on" }));
      await user.type(
        screen.getByLabelText("Confirm your password"),
        "Right-pass-1",
      );
      await user.click(screen.getByRole("button", { name: "Continue" }));
      await user.type(
        await screen.findByLabelText("Code from the app"),
        "123456",
      );
      await user.click(
        within(screen.getByRole("dialog")).getByRole("button", {
          name: "Turn on",
        }),
      );
      await screen.findByTestId("recovery-codes");

      vi.useFakeTimers();
      fireEvent.click(screen.getByRole("button", { name: "Download" }));

      expect(click).toHaveBeenCalledTimes(1);
      expect(linkInPage).toBe(true);
      expect(revokeObjectURL).not.toHaveBeenCalled();

      vi.advanceTimersByTime(10_000);
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:codes");
      expect(document.querySelector("a[download]")).toBeNull();
    } finally {
      vi.useRealTimers();
      click.mockRestore();
      Object.assign(URL, {
        createObjectURL: created,
        revokeObjectURL: revoked,
      });
    }
  });

  it("shows the error of a wrong password and stays on the step", async () => {
    const user = userEvent.setup();
    mfaServer();
    render(<TwoFactorCard />);

    await user.click(await screen.findByRole("button", { name: "Turn on" }));
    await user.type(screen.getByLabelText("Confirm your password"), "wrong");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(
      await screen.findByText("The password is incorrect."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm your password")).toBeInTheDocument();
  });

  it("turns the factor off with the password and a code", async () => {
    const user = userEvent.setup();
    const { bodies } = mfaServer({ enabled: true });
    render(<TwoFactorCard />);

    await user.click(await screen.findByRole("button", { name: "Turn off" }));
    await user.type(screen.getByLabelText("Password"), "Right-pass-1");
    await user.type(
      screen.getByLabelText("Code from the app, or a recovery code"),
      "aaaa3-bbbbb",
    );
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Turn off",
      }),
    );

    await waitFor(() => expect(screen.getByText("Off")).toBeInTheDocument());
    expect(bodies).toEqual([{ password: "Right-pass-1", code: "aaaa3-bbbbb" }]);
  });

  describe("an account without a password (AUTH-06)", () => {
    it("turns the factor on with a code mailed to it", async () => {
      const user = userEvent.setup();
      const { bodies } = mfaServer({ proof: "email" });
      render(<TwoFactorCard />);

      expect(await screen.findByText(/after Google/)).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Turn on" }));
      expect(screen.queryByLabelText("Confirm your password")).toBeNull();
      expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();

      await user.click(screen.getByRole("button", { name: /Email me a code/ }));
      expect(await screen.findByRole("status")).toHaveTextContent(
        "We sent a code to a***@example.test. It works for 10 minutes.",
      );
      await user.type(screen.getByLabelText("Code from the email"), "12345678");
      await user.click(screen.getByRole("button", { name: "Continue" }));

      expect(
        await screen.findByTitle("QR code of the authenticator app"),
      ).toBeInTheDocument();
      expect(bodies).toEqual([
        { purpose: "enrollment" },
        { emailCode: "12345678" },
      ]);
    });

    it("turns the factor off with a mailed code and a code from the app", async () => {
      const user = userEvent.setup();
      const { bodies } = mfaServer({ enabled: true, proof: "email" });
      render(<TwoFactorCard />);

      await user.click(await screen.findByRole("button", { name: "Turn off" }));
      const dialog = within(screen.getByRole("dialog"));
      expect(screen.queryByLabelText("Password")).toBeNull();
      await user.click(dialog.getByRole("button", { name: /Email me a code/ }));
      await user.type(
        await screen.findByLabelText("Code from the email"),
        " 12345678 ",
      );
      await user.type(
        screen.getByLabelText("Code from the app, or a recovery code"),
        "123456",
      );
      await user.click(dialog.getByRole("button", { name: "Turn off" }));

      await waitFor(() => expect(screen.getByText("Off")).toBeInTheDocument());
      expect(bodies).toEqual([
        { purpose: "disable" },
        { emailCode: "12345678", code: "123456" },
      ]);
    });

    it("shows why the code could not be sent", async () => {
      const user = userEvent.setup();
      mfaServer({ proof: "email" });
      server.use(
        http.post(apiTarget("/auth/mfa/email-code"), () =>
          HttpResponse.json(
            {
              errorCode: "TOO_MANY_REQUESTS",
              message: "Too many attempts. Please try again later.",
            },
            { status: 429 },
          ),
        ),
      );
      render(<TwoFactorCard />);

      await user.click(await screen.findByRole("button", { name: "Turn on" }));
      await user.click(screen.getByRole("button", { name: /Email me a code/ }));

      expect(
        await screen.findByText("Too many attempts. Please try again later."),
      ).toBeInTheDocument();
      expect(screen.queryByLabelText("Code from the email")).toBeNull();
    });

    it("asks another code once one was sent", async () => {
      const user = userEvent.setup();
      const { bodies } = mfaServer({ proof: "email" });
      render(<TwoFactorCard />);

      await user.click(await screen.findByRole("button", { name: "Turn on" }));
      await user.click(screen.getByRole("button", { name: /Email me a code/ }));
      await user.click(
        await screen.findByRole("button", { name: "Send another code" }),
      );

      await waitFor(() =>
        expect(bodies).toEqual([
          { purpose: "enrollment" },
          { purpose: "enrollment" },
        ]),
      );
    });
  });

  it("says when the server cannot offer it yet", async () => {
    mfaServer({ available: false });
    render(<TwoFactorCard />);

    expect(
      await screen.findByText(
        "Two-factor authentication is not available yet.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Turn on" })).toBeNull();
  });

  it.each([
    ["a guest (FORBIDDEN)", "FORBIDDEN"],
    ["an account without my-account rights (403)", 403],
  ])("stays hidden for %s", async (_label, errorCode) => {
    server.use(
      http.get(apiTarget("/auth/mfa"), () =>
        HttpResponse.json({ errorCode, message: "no" }, { status: 403 }),
      ),
    );

    const { container } = render(<TwoFactorCard />);

    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it("says when the status cannot be read, and tries again", async () => {
    let calls = 0;
    server.use(
      http.get(apiTarget("/auth/mfa"), () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { errorCode: "SYSTEM_ERROR", message: "Internal server error" },
              { status: 500 },
            )
          : HttpResponse.json({
              data: {
                available: true,
                enabled: false,
                recoveryCodesRemaining: 0,
              },
            });
      }),
    );
    render(<TwoFactorCard />);

    expect(
      await screen.findByText("Two-factor authentication could not be loaded."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Loading…")).toBeNull();
    expect(screen.queryByText("Off")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("button", { name: "Turn on" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Off")).toBeInTheDocument();
  });

  it("asks for the code again on all browsers", async () => {
    mfaServer({ enabled: true });
    let forgotten = 0;
    server.use(
      http.delete(apiTarget("/auth/mfa/trusted-devices"), () => {
        forgotten += 1;
        return HttpResponse.json({ data: { removed: 2 } });
      }),
    );
    render(<TwoFactorCard />);

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Ask for the code again on all my browsers",
      }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Done: every browser will ask for the code again.",
    );
    expect(forgotten).toBe(1);
  });

  it("offers it only once the factor is on", async () => {
    mfaServer({ enabled: false });
    render(<TwoFactorCard />);

    await screen.findByRole("button", { name: "Turn on" });
    expect(
      screen.queryByRole("button", {
        name: "Ask for the code again on all my browsers",
      }),
    ).toBeNull();
  });

  it("asks before dropping a typed password, and closes at once without one (UX-08)", async () => {
    const user = userEvent.setup();
    mfaServer();
    render(<TwoFactorCard />);

    await user.click(await screen.findByRole("button", { name: "Turn on" }));
    await user.keyboard("{Escape}");
    // The dialog leaves after its fade: on a busy machine (CI), not yet
    // when the key is released
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "Turn on" }));
    await user.type(
      screen.getByLabelText("Confirm your password"),
      "Right-pass-1",
    );
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Discard" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });
});
