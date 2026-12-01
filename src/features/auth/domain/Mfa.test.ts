import { describe, expect, it } from "vitest";
import { trustedDeviceDaysOf } from "./Mfa";

// FRS-14: the duration read in the address after a Google sign-in
describe("trustedDeviceDaysOf", () => {
  it("keeps a whole number of days from 1 to 365", () => {
    expect(trustedDeviceDaysOf("1")).toBe(1);
    expect(trustedDeviceDaysOf("30")).toBe(30);
    expect(trustedDeviceDaysOf("365")).toBe(365);
  });

  it("gives 0, which hides the choice, for anything else", () => {
    for (const value of ["0", "366", "1000000000", "0.5", "-3", "x", ""]) {
      expect(trustedDeviceDaysOf(value)).toBe(0);
    }
    expect(trustedDeviceDaysOf(null)).toBe(0);
    expect(trustedDeviceDaysOf(undefined)).toBe(0);
  });
});
