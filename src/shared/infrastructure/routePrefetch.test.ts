import { ResponseModel } from "@variamosple/variamos-components";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as RoleRepository from "@/features/role-management/api/RoleRepository";
import * as UserRepository from "@/features/user-management/api/UserRepository";
import { createTestQueryClient } from "@/shared/infrastructure/queryClient";
import {
  indexMenuLocations,
  prefetchRoute,
  routePathFromMenuLocation,
} from "./routePrefetch";

describe("routePrefetch", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("extracts internal routes from hash and relative menu locations", () => {
    expect(routePathFromMenuLocation("/variamos_admin/#/users")).toBe("/users");
    expect(routePathFromMenuLocation("#/roles?page=2")).toBe("/roles");
    expect(routePathFromMenuLocation("/monitoring/")).toBe("/monitoring");
    expect(
      routePathFromMenuLocation("https://external.example/docs"),
    ).toBeNull();
    expect(routePathFromMenuLocation("")).toBeNull();
  });

  it("indexes leaf menu items by title recursively", () => {
    const map = indexMenuLocations({
      items: [
        {
          title: "Administration",
          type: "menu",
          children: [
            {
              title: "Users",
              type: "location",
              location: "/variamos_admin/#/users",
            },
            {
              title: "Roles",
              type: "location",
              location: "/variamos_admin/#/roles",
            },
          ],
        },
        {
          title: "Monitoring",
          type: "location",
          location: "/variamos_admin/#/monitoring",
        },
      ],
    } as never);

    expect(map.get("Users")).toBe("/users");
    expect(map.get("Roles")).toBe("/roles");
    expect(map.get("Monitoring")).toBe("/monitoring");
    expect(map.has("Administration")).toBe(false);
  });

  it("skips prefetch when the account lacks the route permission", () => {
    const queryUsers = vi.spyOn(UserRepository, "queryUsers");
    const queryClient = createTestQueryClient();

    prefetchRoute(queryClient, "/users", () => false);

    expect(queryUsers).not.toHaveBeenCalled();
  });

  it("prefetches once when permitted and skips redundant fetches while fresh", async () => {
    const response = new ResponseModel<never[]>("ok");
    response.data = [];
    response.totalCount = 0;
    const queryRoles = vi
      .spyOn(RoleRepository, "queryRoles")
      .mockResolvedValue(response);
    const queryClient = createTestQueryClient();
    const canAll = () => true;

    prefetchRoute(queryClient, "/roles", canAll);
    await vi.waitFor(() => expect(queryRoles).toHaveBeenCalledTimes(1));

    // Second hover within staleTime makes no extra GET request
    prefetchRoute(queryClient, "/roles", canAll);
    await Promise.resolve();
    expect(queryRoles).toHaveBeenCalledTimes(1);
  });
});
