import { render, screen } from "@testing-library/react";
import * as AxiosConfig from "@/shared/infrastructure/AxiosConfig";
import { SecurityWrapper } from "./index";

const mockCheckSession = vi.hoisted(() => vi.fn().mockResolvedValue(true));
const sessionState = vi.hoisted(() => ({ isReadOnly: false }));

vi.mock("@variamosple/variamos-components", () => ({
  hasUnsavedInput: () => false,
  useSession: () => ({
    checkSession: mockCheckSession,
    isReadOnly: sessionState.isReadOnly,
  }),
}));

describe("SecurityWrapper Component", () => {
  let setupSpy: import("vitest").MockInstance;

  beforeEach(() => {
    sessionState.isReadOnly = false;
    setupSpy = vi
      .spyOn(AxiosConfig, "setupAxiosInterceptors")
      .mockReturnValue({ requestId: 101, responseId: 999 });
  });

  afterEach(() => {
    setupSpy.mockRestore();
  });

  it("renders children, forwards read-only state and ejects both interceptors on unmount", () => {
    const { rerender, unmount } = render(
      <SecurityWrapper>
        <div data-testid="child">Protected Content</div>
      </SecurityWrapper>,
    );

    expect(screen.getByTestId("child").textContent).toBe("Protected Content");

    for (const client of [
      AxiosConfig.ADMIN_CLIENT,
      AxiosConfig.PROJECTS_CLIENT,
      AxiosConfig.LANGUAGES_CLIENT,
    ]) {
      expect(setupSpy).toHaveBeenCalledWith(
        client,
        mockCheckSession,
        expect.any(Function),
      );
    }

    const isReadOnlyCallback = setupSpy.mock.calls[0]?.[2] as () => boolean;
    expect(isReadOnlyCallback()).toBe(false);

    sessionState.isReadOnly = true;
    rerender(
      <SecurityWrapper>
        <div data-testid="child">Protected Content</div>
      </SecurityWrapper>,
    );
    expect(isReadOnlyCallback()).toBe(true);

    const requestEjectSpies = [
      AxiosConfig.ADMIN_CLIENT,
      AxiosConfig.PROJECTS_CLIENT,
      AxiosConfig.LANGUAGES_CLIENT,
    ].map((client) => vi.spyOn(client.interceptors.request, "eject"));

    const responseEjectSpies = [
      AxiosConfig.ADMIN_CLIENT,
      AxiosConfig.PROJECTS_CLIENT,
      AxiosConfig.LANGUAGES_CLIENT,
    ].map((client) => vi.spyOn(client.interceptors.response, "eject"));

    unmount();

    for (const ejectSpy of requestEjectSpies) {
      expect(ejectSpy).toHaveBeenCalledWith(101);
    }
    for (const ejectSpy of responseEjectSpies) {
      expect(ejectSpy).toHaveBeenCalledWith(999);
    }
  });
});
