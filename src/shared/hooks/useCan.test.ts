import { renderHook } from "@testing-library/react";
import { useSession } from "@variamosple/variamos-components";
import { useCan } from "./useCan";

const sessionWith = (permissions: string[] | undefined) =>
  (useSession as import("vitest").Mock).mockReturnValue({
    user: permissions ? { id: "u1", permissions } : null,
  });

describe("useCan", () => {
  it("allows what the account holds", () => {
    sessionWith(["users::query", "users::update"]);
    const { result } = renderHook(() => useCan());

    expect(result.current("users::update")).toBe(true);
    expect(result.current("users::delete")).toBe(false);
  });

  it("allows when at least one of the permissions is held, as the server", () => {
    sessionWith(["roles::assign"]);
    const { result } = renderHook(() => useCan());

    expect(result.current("users::update", "roles::assign")).toBe(true);
    expect(result.current("users::update", "users::delete")).toBe(false);
  });

  it("allows nothing without a session", () => {
    sessionWith(undefined);
    const { result } = renderHook(() => useCan());

    expect(result.current("users::query")).toBe(false);
  });
});
