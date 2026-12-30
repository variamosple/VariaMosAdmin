import { act, renderHook, waitFor } from "@testing-library/react";
import { ResponseModel } from "@variamosple/variamos-components";
import * as PreferencesRepository from "@/shared/api/PreferencesRepository";
import { browserTimeZone } from "@/shared/domain/TimeZone";
import { createQueryWrapper } from "@/shared/tests/queryTestUtils";
import { useTimeZone } from "./useTimeZone";

const answer = (timeZone: string | null) => {
  const response = new ResponseModel<{ timeZone: string | null }>("t");
  response.data = { timeZone };
  return response;
};

describe("useTimeZone", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uses the time zone chosen in My account", async () => {
    vi.spyOn(PreferencesRepository, "getMyPreferences").mockResolvedValue(
      answer("America/Bogota"),
    );
    const { Wrapper } = createQueryWrapper();

    const { result } = renderHook(() => useTimeZone(), { wrapper: Wrapper });
    expect(result.current.isRead).toBe(false);

    await waitFor(() => expect(result.current.timeZone).toBe("America/Bogota"));
    expect(result.current.chosen).toBe("America/Bogota");
    expect(result.current.isRead).toBe(true);
  });

  it.each([
    ["none was chosen", answer(null)],
    ["the browser does not know it", answer("Mars/Base")],
    [
      "it cannot be read",
      new ResponseModel<{ timeZone: string | null }>("t").withError(
        500,
        "Your preferences could not be loaded.",
      ),
    ],
  ])("uses the browser's when %s", async (_, response) => {
    const read = vi
      .spyOn(PreferencesRepository, "getMyPreferences")
      .mockResolvedValue(response);
    const { Wrapper } = createQueryWrapper();

    const { result } = renderHook(() => useTimeZone(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isRead).toBe(true));
    expect(read).toHaveBeenCalledOnce();
    expect(result.current.timeZone).toBe(browserTimeZone());
    expect(result.current.chosen).toBeNull();
  });

  it("shares a single preference request across concurrent and subsequent mounts", async () => {
    const read = vi
      .spyOn(PreferencesRepository, "getMyPreferences")
      .mockResolvedValue(answer("Europe/Paris"));
    const { Wrapper } = createQueryWrapper();

    const first = renderHook(() => useTimeZone(), { wrapper: Wrapper });
    const second = renderHook(() => useTimeZone(), { wrapper: Wrapper });

    await waitFor(() => expect(first.result.current.isRead).toBe(true));
    expect(second.result.current.timeZone).toBe("Europe/Paris");
    expect(read).toHaveBeenCalledOnce();

    // A later consumer receives the cached value immediately without refetching
    const third = renderHook(() => useTimeZone(), { wrapper: Wrapper });
    expect(third.result.current.isRead).toBe(true);
    expect(third.result.current.timeZone).toBe("Europe/Paris");
    expect(read).toHaveBeenCalledOnce();
  });

  it("propagates setChosen updates to every subscribed consumer", async () => {
    vi.spyOn(PreferencesRepository, "getMyPreferences").mockResolvedValue(
      answer("Europe/Paris"),
    );
    const { Wrapper } = createQueryWrapper();

    const first = renderHook(() => useTimeZone(), { wrapper: Wrapper });
    const second = renderHook(() => useTimeZone(), { wrapper: Wrapper });
    await waitFor(() => expect(first.result.current.isRead).toBe(true));

    await act(async () => {
      first.result.current.setChosen("America/New_York");
    });

    expect(first.result.current.timeZone).toBe("America/New_York");
    expect(second.result.current.timeZone).toBe("America/New_York");
  });

  it("retries reading preferences on a later mount after a failed read", async () => {
    const read = vi
      .spyOn(PreferencesRepository, "getMyPreferences")
      .mockResolvedValueOnce(
        new ResponseModel<{ timeZone: string | null }>("t").withError(
          500,
          "Temporary error",
        ),
      )
      .mockResolvedValueOnce(answer("Asia/Tokyo"));
    const { Wrapper } = createQueryWrapper();

    const first = renderHook(() => useTimeZone(), { wrapper: Wrapper });
    await waitFor(() => expect(first.result.current.isRead).toBe(true));
    expect(first.result.current.chosen).toBeNull();

    const second = renderHook(() => useTimeZone(), { wrapper: Wrapper });
    await waitFor(() =>
      expect(second.result.current.timeZone).toBe("Asia/Tokyo"),
    );
    expect(read).toHaveBeenCalledTimes(2);
  });
});
