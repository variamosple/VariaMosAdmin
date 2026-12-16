import { act, renderHook } from "@testing-library/react";
import type { Bug } from "../domain/Bug";
import { type BugDetailsActions, useBugDetails } from "./useBugDetails";

const TRIAGED: Bug = {
  id: "bug-1",
  title: "Crash on save",
  description: "Saving a model fails.",
  priority: "medium",
  category: "Model",
  status: "triaged",
  statusValid: false,
};

const actionsWith = (
  handleChangeStatus: BugDetailsActions["handleChangeStatus"],
): BugDetailsActions => ({
  fetchNotes: vi.fn().mockResolvedValue(undefined),
  openNotes: vi.fn().mockResolvedValue(undefined),
  handleAddNote: vi.fn(),
  handleSetAssignees: vi.fn(),
  handleChangeStatus,
});

describe("useBugDetails status change", () => {
  // variamos_ms_admin #371: the way out of a status outside the list
  it("shows the new status of the list, no longer flagged", async () => {
    const actions = actionsWith(vi.fn().mockResolvedValue(null));
    const { result } = renderHook(() => useBugDetails(actions));
    act(() => result.current.open(TRIAGED));

    await act(async () => {
      await result.current.changeStatus(TRIAGED, "bug-1", { status: "closed" });
    });

    expect(result.current.bug).toMatchObject({
      status: "closed",
      statusValid: true,
    });
    expect(actions.fetchNotes).toHaveBeenCalledWith("bug-1");
  });

  it("keeps the stored status and its flag when the API refuses", async () => {
    const actions = actionsWith(vi.fn().mockResolvedValue("Refused"));
    const { result } = renderHook(() => useBugDetails(actions));
    act(() => result.current.open(TRIAGED));

    let failure: string | null = null;
    await act(async () => {
      failure = await result.current.changeStatus(TRIAGED, "bug-1", {
        status: "closed",
      });
    });

    expect(failure).toBe("Refused");
    expect(result.current.bug).toMatchObject({
      status: "triaged",
      statusValid: false,
    });
  });
});
