import { githubEffect, nextStatuses, statusLabel } from "./BugStatus";

describe("BugStatus", () => {
  it("names the statuses after the specification", () => {
    expect(statusLabel("in_progress")).toBe("In Progress");
    expect(statusLabel("rejected")).toBe("Invalid");
    expect(statusLabel("custom")).toBe("custom");
    expect(statusLabel(undefined)).toBe("Unknown");
  });

  it("offers only the transitions the API accepts", () => {
    expect(nextStatuses("open")).toEqual(["in_progress", "resolved", "closed"]);
    expect(nextStatuses("closed")).toEqual(["open"]);
    // Approval has its own form; the trash has its own actions
    expect(nextStatuses("pending")).toEqual([]);
    expect(nextStatuses("rejected")).toEqual([]);
    expect(nextStatuses("purged")).toEqual([]);
    expect(nextStatuses(undefined)).toEqual([]);
    expect(nextStatuses("")).toEqual([]);
  });

  // variamos_ms_admin #371: the way out of a status stored outside the list
  it("leaves a status outside the list to a status of an approved bug only", () => {
    expect(nextStatuses("triaged")).toEqual([
      "open",
      "in_progress",
      "resolved",
      "closed",
    ]);
    // A name of the prototype chain is not a status of the list
    expect(nextStatuses("toString")).toEqual([
      "open",
      "in_progress",
      "resolved",
      "closed",
    ]);
  });

  it.each([
    [
      "open",
      'The GitHub issue will be reopened, without the "in progress" label.',
    ],
    [
      "in_progress",
      'The GitHub issue will be reopened and labelled "in progress".',
    ],
    [
      "resolved",
      'The GitHub issue will be closed, without the "in progress" label.',
    ],
    [
      "closed",
      'The GitHub issue will be closed, without the "in progress" label.',
    ],
  ])(
    "sets the issue to the state of %s from a status outside the list",
    (to, effect) => {
      expect(githubEffect("triaged", to)).toBe(effect);
    },
  );

  it.each([
    ["open", "resolved", "The GitHub issue will be closed."],
    ["closed", "open", "The GitHub issue will be reopened."],
    [
      "resolved",
      "in_progress",
      'The GitHub issue will be reopened and labelled "in progress".',
    ],
    ["open", "in_progress", 'The GitHub issue will be labelled "in progress".'],
    [
      "in_progress",
      "open",
      'The "in progress" label will be removed from the GitHub issue.',
    ],
  ])("tells what %s to %s does on GitHub", (from, to, effect) => {
    expect(githubEffect(from, to)).toBe(effect);
  });
});
