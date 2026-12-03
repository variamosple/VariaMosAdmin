import { describe, expect, it } from "vitest";
import { commonFilterOf } from "./JournalCommon";

describe("commonFilterOf (FEA-16)", () => {
  it("reads the times in the zone given, To with its whole minute", () => {
    const filter = commonFilterOf(
      { from: "2026-10-01T08:30", to: "2026-10-01T10:30", user: " ana " },
      "America/Bogota",
    );

    expect(filter).toEqual({
      from: "2026-10-01T13:30:00.000Z",
      to: "2026-10-01T15:30:59.999Z",
      user: "ana",
      outcome: undefined,
    });
  });

  it("takes the widest reading of an hour that comes twice", () => {
    // Paris goes back from 03:00 to 02:00 on 25 October 2026
    const filter = commonFilterOf(
      { from: "2026-10-25T02:30", to: "2026-10-25T02:30" },
      "Europe/Paris",
    );

    expect(filter.from).toBe("2026-10-25T00:30:00.000Z");
    expect(filter.to).toBe("2026-10-25T01:30:59.999Z");
  });

  it("reads an hour skipped as the time after it", () => {
    // Paris goes forward from 02:00 to 03:00 on 29 March 2026
    expect(
      commonFilterOf({ from: "2026-03-29T02:30" }, "Europe/Paris").from,
    ).toBe("2026-03-29T01:30:00.000Z");
  });

  it("leaves out a time it cannot read", () => {
    expect(commonFilterOf({ from: "", to: "soon" }, "UTC")).toMatchObject({
      from: undefined,
      to: undefined,
    });
  });
});
