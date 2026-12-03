import { describe, expect, it } from "vitest";
import {
  configurationsSchema,
  scheduledChangesSchema,
} from "./configurationSchemas";

// As ConfigurationRouter of variamos_ms_admin sends it
const configuration = {
  id: 1,
  key: "general.site_name",
  value: "VariaMos",
  type: "string",
  category: "general",
  requiresMfa: false,
  isSecret: false,
  environmentScope: "all",
  isReadOnly: false,
  isApplied: true,
  accepts: { text: "A name", unit: null },
  targetServices: ["all"],
  description: null,
  updatedBy: "admin",
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-02T10:00:00.000Z",
};

const change = {
  id: 7,
  key: "general.site_name",
  previousValue: "VariaMos",
  newValue: { name: "VariaMos 2" },
  dueAt: "2026-12-10T10:00:00.000Z",
  status: "scheduled",
  reason: null,
  createdBy: "admin",
  updatedBy: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  resolvedAt: null,
};

describe("configuration responses (FEB-18)", () => {
  it("reads the configurations, null texts as absent", () => {
    const [read] = configurationsSchema.parse([configuration]);
    expect(read?.description).toBeUndefined();
    expect(read?.accepts?.unit).toBeUndefined();
    expect(read?.value).toBe("VariaMos");
  });

  it("refuses a configuration without its key or with an unknown type", () => {
    const { key: _key, ...withoutKey } = configuration;
    expect(configurationsSchema.safeParse([withoutKey]).success).toBe(false);
    expect(
      configurationsSchema.safeParse([{ ...configuration, type: "date" }])
        .success,
    ).toBe(false);
    // A page of a proxy in place of the list
    expect(configurationsSchema.safeParse("<html>").success).toBe(false);
  });

  it("reads the planned changes, whatever their values", () => {
    expect(scheduledChangesSchema.parse([change])[0]?.newValue).toEqual({
      name: "VariaMos 2",
    });
    expect(
      scheduledChangesSchema.safeParse([{ ...change, status: "done" }]).success,
    ).toBe(false);
  });
});
