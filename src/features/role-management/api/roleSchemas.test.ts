import { userRoleSchema } from "@/features/user-management/api/userRoleSchemas";
import {
  foundRoleSchema,
  roleDetailsSchema,
  rolePermissionSchema,
  roleSchema,
  rolesSchema,
} from "./roleSchemas";

describe("access answers (EV-97 phase 2)", () => {
  it("reads a role that does not exist as null", () => {
    expect(foundRoleSchema.parse(null)).toBeNull();
  });

  it("reads the permissions of a role in the details of an account", () => {
    const [role] = roleDetailsSchema.parse([
      { id: 1, name: "Admin", permissions: [{ id: 2, name: "users::query" }] },
    ]);

    expect(role?.permissions?.[0]?.name).toBe("users::query");
  });

  it.each([
    [
      "a role permission",
      rolePermissionSchema,
      { roleId: "5", permissionId: 2 },
    ],
    ["an account role", userRoleSchema, { userId: "u-1", roleId: [5] }],
  ])("refuses %s with an id that is not a number", (_name, schema, value) => {
    expect(schema.safeParse(value).success).toBe(false);
  });
});

// ADR-0151: a name stored outside the rule is listed as stored, flagged
describe("tolerant role names", () => {
  it("reads a name outside the rule with its flag", () => {
    expect(
      rolesSchema.parse([{ id: 7, name: "Student_x", nameValid: false }]),
    ).toEqual([{ id: 7, name: "Student_x", nameValid: false }]);
    expect(
      foundRoleSchema.parse({ id: 7, name: "x", nameValid: false }),
    ).toMatchObject({ nameValid: false });
  });

  // A create or a rename answers without the flag
  it("reads a role without the flag", () => {
    expect(
      roleSchema.parse({ id: 1, name: "Admin" }).nameValid,
    ).toBeUndefined();
  });

  it("refuses a flag that is not a boolean", () => {
    expect(
      roleSchema.safeParse({ id: 1, name: "Admin", nameValid: "no" }).success,
    ).toBe(false);
  });
});
