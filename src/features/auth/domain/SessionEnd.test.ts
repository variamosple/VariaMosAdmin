import {
  dismissSessionEnd,
  noteSessionAnswer,
  sessionEndReason,
  subscribeSessionEnd,
} from "./SessionEnd";

describe("SessionEnd", () => {
  afterEach(() => dismissSessionEnd());

  it("keeps the last reason the admin gave", () => {
    noteSessionAnswer("session-too-old");
    expect(sessionEndReason()).toBe("session-too-old");

    noteSessionAnswer(null);
    expect(sessionEndReason()).toBeNull();
  });

  it("tells its listeners of a change, once, and stops when asked", () => {
    const listener = vi.fn();
    const stop = subscribeSessionEnd(listener);

    noteSessionAnswer("session-ended");
    // The same reason on the next check is no change: no new render
    noteSessionAnswer("session-ended");
    expect(listener).toHaveBeenCalledTimes(1);

    dismissSessionEnd();
    expect(listener).toHaveBeenCalledTimes(2);

    stop();
    noteSessionAnswer("session-expired");
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
