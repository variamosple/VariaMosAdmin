import type { QueryClient } from "@tanstack/react-query";
import type { Menu } from "@variamosple/variamos-components";
import { queryKeys } from "@/shared/api/queryKeys";
import { fetchPagedResponse, plainFilterOf } from "@/shared/hooks/usePagedList";
import { unwrapQueryResponse } from "@/shared/infrastructure/queryClient";

const ROLES_PREFETCH_STALE_TIME_MS = 2 * 60_000;
const BUG_PAGE_SIZE = 20;

/** Extracts an internal admin route path (e.g. "/users") from a menu location. */
export const routePathFromMenuLocation = (location: string): string | null => {
  const trimmed = location.trim();
  if (!trimmed) return null;
  const hashIndex = trimmed.indexOf("#");
  const candidate = hashIndex >= 0 ? trimmed.slice(hashIndex + 1) : trimmed;
  if (/^https?:\/\//i.test(candidate)) return null;
  const [withoutQuery = ""] = candidate.split("?");
  if (!withoutQuery) return null;
  const normalized = withoutQuery.startsWith("/")
    ? withoutQuery
    : `/${withoutQuery}`;
  return normalized.length > 1 && normalized.endsWith("/")
    ? normalized.slice(0, -1)
    : normalized;
};

/** Builds a lookup map from menu button labels to normalized internal routes. */
export const indexMenuLocations = (menu: Menu): Map<string, string> => {
  const map = new Map<string, string>();
  const register = (title?: string, location?: string) => {
    if (!title || !location) return;
    const path = routePathFromMenuLocation(location);
    if (path) map.set(title.trim(), path);
  };
  const items = menu.items ?? [];
  for (const item of items) {
    register(item.title, item.location);
    const children = item.children ?? [];
    for (const child of children) {
      register(child.title, child.location);
    }
  }
  return map;
};

interface PrefetchSpec {
  permission: string;
  run: (queryClient: QueryClient) => Promise<void>;
}

// Dynamic imports keep feature repositories and Zod schemas inside their lazy
// route chunks instead of pulling them into the initial shell bundle.
const PREFETCH_BY_ROUTE: Record<string, PrefetchSpec> = {
  "/users": {
    permission: "users::query",
    run: async (queryClient) => {
      const [{ queryUsers }, { UsersFilter }] = await Promise.all([
        import("@/features/user-management/api/UserRepository"),
        import("@/features/user-management/domain/Entity/UsersFilter"),
      ]);
      const filter = new UsersFilter();
      await queryClient.prefetchQuery({
        queryKey: [...queryKeys.users.listAll, plainFilterOf(filter)],
        queryFn: ({ signal }) => fetchPagedResponse(queryUsers, filter, signal),
      });
    },
  },
  "/roles": {
    permission: "roles::query",
    run: async (queryClient) => {
      const [{ queryRoles }, { RolesFilter }] = await Promise.all([
        import("@/features/role-management/api/RoleRepository"),
        import("@/features/role-management/domain/Entity/RolesFilter"),
      ]);
      const filter = new RolesFilter();
      await queryClient.prefetchQuery({
        queryKey: [...queryKeys.roles.listAll, plainFilterOf(filter)],
        queryFn: ({ signal }) => fetchPagedResponse(queryRoles, filter, signal),
        staleTime: ROLES_PREFETCH_STALE_TIME_MS,
      });
    },
  },
  "/permissions": {
    permission: "permissions::query",
    run: async (queryClient) => {
      const [{ queryPermissions }, { PermissionsFilter }] = await Promise.all([
        import("@/features/permission-management/api/PermissionRepository"),
        import(
          "@/features/permission-management/domain/Entity/PermissionsFilter"
        ),
      ]);
      const filter = new PermissionsFilter();
      await queryClient.prefetchQuery({
        queryKey: [...queryKeys.permissions.listAll, plainFilterOf(filter)],
        queryFn: ({ signal }) =>
          fetchPagedResponse(queryPermissions, filter, signal),
        staleTime: ROLES_PREFETCH_STALE_TIME_MS,
      });
    },
  },
  "/monitoring": {
    permission: "micro-services::query",
    run: async (queryClient) => {
      const [{ queryMicroServices }, { MicroServiceFilter }] =
        await Promise.all([
          import("@/features/microservices/api/MicroServiceRepository"),
          import("@/features/microservices/domain/Entity/MicroServiceFilter"),
        ]);
      const filter = new MicroServiceFilter();
      await queryClient.prefetchQuery({
        queryKey: [...queryKeys.microservices.listAll, plainFilterOf(filter)],
        queryFn: ({ signal }) =>
          fetchPagedResponse(queryMicroServices, filter, signal),
      });
    },
  },
  "/bugs": {
    permission: "bugs::query",
    run: async (queryClient) => {
      const { queryBugs } = await import(
        "@/features/bug-tracker/api/BugRepository"
      );
      await queryClient.prefetchQuery({
        queryKey: queryKeys.bugs.list("github", "", 1),
        queryFn: async ({ signal }) => {
          const response = unwrapQueryResponse(
            await queryBugs({ pageNumber: 1, pageSize: BUG_PAGE_SIZE }, signal),
            "Failed to load bugs",
          );
          const items = response.data ?? [];
          return { items, totalCount: response.totalCount ?? items.length };
        },
      });
    },
  },
};

/**
 * Warms the query cache for a primary admin route on hover/focus intent,
 * strictly gated by the user's permissions and existing cache freshness.
 */
export const prefetchRoute = (
  queryClient: QueryClient,
  path: string,
  can: (permission: string) => boolean,
): void => {
  const spec = PREFETCH_BY_ROUTE[path];
  if (!spec || !can(spec.permission)) return;
  void spec.run(queryClient);
};
