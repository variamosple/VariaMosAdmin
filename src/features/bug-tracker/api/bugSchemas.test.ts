import { bugsSchema, notesSchema, userRefsSchema } from "./bugSchemas";

const bug = {
  id: "b-1",
  title: "Crash",
  description: "On save",
  priority: "high",
  status: "pending",
};

describe("bug answers (EV-97 phase 2)", () => {
  it("reads a report without category as an empty category", () => {
    expect(bugsSchema.parse([bug])[0]?.category).toBe("");
  });

  it("keeps a component outside the list, from older reports", () => {
    expect(
      bugsSchema.safeParse([{ ...bug, component: "editor" }]).success,
    ).toBe(true);
  });

  // The name of an account may be NULL in the database
  it("reads an administrator without name as an empty name", () => {
    expect(userRefsSchema.parse([{ id: "u-1", name: null }])[0]?.name).toBe("");
  });

  // EV-19: sent to bug moderators only
  it("reads the original report and whether it was reworded", () => {
    const [read] = bugsSchema.parse([
      {
        ...bug,
        originalTitle: "crash!!",
        originalDescription: "it crashes",
        reworded: true,
      },
    ]);
    expect(read).toMatchObject({
      originalTitle: "crash!!",
      originalDescription: "it crashes",
      reworded: true,
    });
  });

  it("reads an original sent as null as not known", () => {
    const [read] = bugsSchema.parse([
      {
        ...bug,
        originalTitle: null,
        originalDescription: null,
        reworded: true,
      },
    ]);
    expect(read?.originalTitle).toBeUndefined();
    expect(read?.originalDescription).toBeUndefined();
  });

  it("reads a report without the original fields", () => {
    const [read] = bugsSchema.parse([bug]);
    expect(read?.originalTitle).toBeUndefined();
    expect(read?.reworded).toBeUndefined();
  });

  it.each([
    ["an unknown priority", { priority: "urgent" }],
    ["a reworded flag given as text", { reworded: "true" }],
    ["a missing title", { title: undefined }],
  ])("refuses a report with %s", (_name, change) => {
    expect(bugsSchema.safeParse([{ ...bug, ...change }]).success).toBe(false);
  });

  it("refuses a note id given as text", () => {
    expect(
      notesSchema.safeParse([
        { id: "note-1", body: "Hi", createdAt: "2026-10-27T10:00:00Z" },
      ]).success,
    ).toBe(false);
  });
});

// REP-2026-12-15-008: a status stored outside the list is read as stored
describe("tolerant bug statuses", () => {
  it("reads a status outside the list with its flag", () => {
    const [read] = bugsSchema.parse([
      { ...bug, status: "triaged", statusValid: false },
    ]);

    expect(read).toMatchObject({ status: "triaged", statusValid: false });
  });

  it("reads a bug without the flag", () => {
    expect(bugsSchema.parse([bug])[0]?.statusValid).toBeUndefined();
  });

  it("reads a malformed reporter address with its flag", () => {
    const [read] = bugsSchema.parse([
      { ...bug, reporterEmail: "guest at uni", reporterEmailValid: false },
    ]);

    expect(read).toMatchObject({
      reporterEmail: "guest at uni",
      reporterEmailValid: false,
    });
  });

  it("reads the flag without the address a guest of the list is not sent", () => {
    const [read] = bugsSchema.parse([{ ...bug, reporterEmailValid: false }]);

    expect(read?.reporterEmail).toBeUndefined();
    expect(read?.reporterEmailValid).toBe(false);
  });

  it("accepts a bug whose creator has a null email without failing the list", () => {
    const [read] = bugsSchema.parse([
      {
        ...bug,
        createdBy: { id: "u-1", name: "Alice", email: null },
      },
    ]);

    expect(read?.createdBy).toEqual({
      id: "u-1",
      name: "Alice",
      email: undefined,
    });
  });
});
