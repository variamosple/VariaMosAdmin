import { accessEntriesSchema, activityEntriesSchema } from "./journalSchemas";

const access = {
  id: "12",
  occurredAt: "2026-10-27T10:00:00.000Z",
  userId: null,
  user: null,
  event: "sign-in",
  outcome: "failed",
  reason: "wrong-password",
  ip: "203.0.113.4",
  method: "POST",
  path: "/auth/sign-in",
  statusCode: 401,
};

// A security alert (EV-88, EV88-journal-warn)
const activity = {
  id: "4",
  occurredAt: "2026-12-21T10:00:00.000Z",
  actorId: null,
  actor: null,
  action: "security.alert",
  entityType: "security-alert",
  entityId: "account:u-1",
  outcome: "warning",
  errorCode: null,
  before: null,
  after: { rule: "failed-sign-ins" },
  transactionId: null,
};

describe("journal answers (EV-97 phase 2)", () => {
  it("reads an access entry of an unknown account", () => {
    expect(accessEntriesSchema.safeParse([access]).success).toBe(true);
  });

  it("refuses an outcome the tables do not allow", () => {
    expect(
      accessEntriesSchema.safeParse([{ ...access, outcome: "ok" }]).success,
    ).toBe(false);
  });

  it("refuses a warning in the access journal, which has none", () => {
    expect(
      accessEntriesSchema.safeParse([{ ...access, outcome: "warning" }])
        .success,
    ).toBe(false);
  });

  it.each(["success", "failed", "warning"])(
    "reads an activity entry whose outcome is %s",
    (outcome) => {
      expect(
        activityEntriesSchema.safeParse([{ ...activity, outcome }]).success,
      ).toBe(true);
    },
  );

  it("refuses an activity outcome the table does not allow", () => {
    expect(
      activityEntriesSchema.safeParse([{ ...activity, outcome: "ok" }]).success,
    ).toBe(false);
  });

  it("keeps the values before and after a change as they are", () => {
    const [entry] = activityEntriesSchema.parse([
      {
        id: "3",
        occurredAt: "2026-10-27T10:00:00.000Z",
        actorId: "u-1",
        actor: { id: "u-1", name: null, email: "ana@example.com" },
        action: "configuration.update",
        entityType: "configuration",
        entityId: "security.lockout",
        outcome: "success",
        errorCode: null,
        before: { attempts: 5 },
        after: { attempts: 3 },
        transactionId: null,
      },
    ]);
    expect(entry?.after).toEqual({ attempts: 3 });
  });
});
