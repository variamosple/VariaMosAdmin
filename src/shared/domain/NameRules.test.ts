import { describe, expect, it } from "vitest";
import { NAME_MAX_LENGTH, nameRules } from "./NameRules";

describe("nameRules (FEB-22)", () => {
  const rules = nameRules("Project");

  it("refuses a name made of spaces", () => {
    expect(rules.validate("   ")).toBe("Project name is required");
    expect(rules.validate("Cars")).toBe(true);
    expect(rules.validate(undefined)).toBe("Project name is required");
  });

  it("sends the name trimmed", () => {
    expect(rules.setValueAs("  Cars ")).toBe("Cars");
  });

  it("bounds the name as the administration service does", () => {
    expect(rules.maxLength.value).toBe(NAME_MAX_LENGTH);
    expect(rules.maxLength.message).toBe(
      "Project name may hold 255 characters at most",
    );
  });
});
