import {
  ACTIVITY_ACTIONS,
  AccessFilter,
  ActivityFilter,
  ENTITY_TYPES,
} from "./JournalEntry";

describe("journal filters", () => {
  it("start on the first page, 50 entries per page", () => {
    for (const filter of [new ActivityFilter(), new AccessFilter()]) {
      expect(filter.pageNumber).toBe(1);
      expect(filter.pageSize).toBe(50);
    }
  });

  it("keep 50 entries per page whatever the values they are built from", () => {
    const activity = new ActivityFilter({ pageNumber: 3, pageSize: 500 });
    const access = new AccessFilter({ pageNumber: 2, pageSize: 500 });

    expect(activity).toMatchObject({ pageNumber: 3, pageSize: 50 });
    expect(access).toMatchObject({ pageNumber: 2, pageSize: 50 });
  });
});

describe("the filters of the activity journal (FEA-08)", () => {
  it("offer what variamos_ms_admin writes for settings and alerts", () => {
    expect(ACTIVITY_ACTIONS).toEqual(
      expect.arrayContaining([
        "configuration.create",
        "configuration.schedule",
        "configuration.schedule.update",
        "configuration.schedule.cancel",
        "configuration.schedule.apply",
        "security.alert",
      ]),
    );
    expect(ENTITY_TYPES).toEqual(
      expect.arrayContaining([
        "scheduled_configuration_change",
        "security-alert",
      ]),
    );
    expect(new Set(ACTIVITY_ACTIONS).size).toBe(ACTIVITY_ACTIONS.length);
  });
});
