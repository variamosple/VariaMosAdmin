import { apiPath } from "./apiPath";

describe("apiPath", () => {
  it("encodes path traversal and query delimiters in interpolated values", () => {
    const userId = "A/../../permissions/3?force=1#top";
    const built = apiPath`/v1/users/${userId}/roles`;

    expect(built).toBe(`/v1/users/${encodeURIComponent(userId)}/roles`);
    expect(built.split("/")).toHaveLength(5);
    expect(built).not.toContain("?");
    expect(built).not.toContain("#");
  });

  it("handles multiple string and numeric segments", () => {
    const permission = "admin::roles::read";
    expect(apiPath`/v1/roles/${42}/permissions/${permission}`).toBe(
      `/v1/roles/42/permissions/${encodeURIComponent(permission)}`,
    );
  });

  it("leaves static paths unchanged", () => {
    expect(apiPath`/v1/configurations`).toBe("/v1/configurations");
  });
});
