import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSearchAsTyped } from "./useSearchAsTyped";

describe("useSearchAsTyped", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const renderTyping = (initial = "") => {
    const search = vi.fn(() => Promise.resolve());
    const hook = renderHook(
      ({ typed }) => useSearchAsTyped({ typed }, search),
      {
        initialProps: { typed: initial },
      },
    );
    const type = (typed: string) => hook.rerender({ typed });
    return { search, type, hook };
  };

  it("does not search the values on arrival", () => {
    const { search } = renderTyping("restored");

    vi.advanceTimersByTime(1000);

    expect(search).not.toHaveBeenCalled();
  });

  it("searches once the typing pauses", () => {
    const { search, type } = renderTyping();

    type("a");
    vi.advanceTimersByTime(499);
    expect(search).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(search).toHaveBeenCalledTimes(1);
  });

  // FRS-20: each key waits the pause again, so typing a word sends one
  // search, not one every half second
  it("waits again after each key, and searches once for a word", () => {
    const { search, type } = renderTyping();

    for (const typed of ["r", "ro", "rol", "role", "roles"]) {
      type(typed);
      vi.advanceTimersByTime(400);
    }
    expect(search).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(search).toHaveBeenCalledTimes(1);
  });

  it("searches again when the values come back to those on arrival", () => {
    const { search, type } = renderTyping();
    type("a");
    vi.advanceTimersByTime(500);

    type("");
    vi.advanceTimersByTime(500);

    expect(search).toHaveBeenCalledTimes(2);
  });

  it("calls the latest search, without waiting again for a new one", () => {
    const first = vi.fn(() => Promise.resolve());
    const second = vi.fn(() => Promise.resolve());
    const { rerender } = renderHook(
      ({ typed, search }) => useSearchAsTyped({ typed }, search),
      { initialProps: { typed: "", search: first } },
    );

    rerender({ typed: "a", search: first });
    vi.advanceTimersByTime(300);
    rerender({ typed: "a", search: second });
    vi.advanceTimersByTime(200);

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("does not search again what was just submitted", async () => {
    const { search, type, hook } = renderTyping();
    type("admin");

    await hook.result.current.searchNow();
    vi.advanceTimersByTime(1000);

    expect(search).toHaveBeenCalledTimes(1);
  });

  it("does not search the values a reset already searched", () => {
    const { search, type, hook } = renderTyping("admin");

    hook.result.current.markSearched({ typed: "" });
    type("");
    vi.advanceTimersByTime(1000);

    expect(search).not.toHaveBeenCalled();
  });

  it("does not search after the form is gone", () => {
    const { search, type, hook } = renderTyping();
    type("a");

    hook.unmount();
    vi.advanceTimersByTime(1000);

    expect(search).not.toHaveBeenCalled();
  });
});
