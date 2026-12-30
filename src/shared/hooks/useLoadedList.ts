import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ResponseModel } from "@variamosple/variamos-components";
import { useCallback, useId, useRef } from "react";
import { unwrapQueryResponse } from "@/shared/infrastructure/queryClient";

export interface LoadedListOptions {
  /** Cache key for deduplication and invalidation across screens. */
  queryKey?: readonly (string | number)[];
  /** Freshness window; when fresh, `load()` returns cached items without refetching. */
  staleTime?: number;
}

interface LoadedListData<Item> {
  items: Item[];
  total: number;
}

/**
 * A list read in one call, with its total, its loading and its error. The
 * caller decides when to call `load`. Backed by the query cache so shared
 * lookup lists stay fresh across openings and can be invalidated on mutation.
 * `query` must be stable (a module function): it is a dependency.
 */
export const useLoadedList = <Item>(
  query: (signal?: AbortSignal) => Promise<ResponseModel<Item[]>>,
  failure: string,
  options?: LoadedListOptions,
) => {
  const instanceId = useId();
  const queryClient = useQueryClient();
  const staleTime = options?.staleTime ?? 0;

  // Keep a referentially stable queryKey when callers pass an inline array
  // with identical elements so `load` remains stable for useEffect consumers.
  const rawKey = options?.queryKey ?? (["loaded-list", instanceId] as const);
  const keyHash = JSON.stringify(rawKey);
  const stableKeyRef = useRef<{
    hash: string;
    key: readonly (string | number)[];
  }>({ hash: keyHash, key: rawKey });
  if (stableKeyRef.current.hash !== keyHash) {
    stableKeyRef.current = { hash: keyHash, key: rawKey };
  }
  const queryKey = stableKeyRef.current.key;

  const { data, isFetching, isError, error, refetch } = useQuery<
    LoadedListData<Item>
  >({
    queryKey,
    queryFn: async ({ signal }) => {
      const response = unwrapQueryResponse(await query(signal), failure);
      const items = response.data ?? [];
      return {
        items,
        total: response.totalCount ?? items.length,
      };
    },
    enabled: false,
    staleTime,
  });

  const load = useCallback(async () => {
    if (staleTime > 0) {
      const state = queryClient.getQueryState(queryKey);
      const isFresh =
        state?.status === "success" &&
        !state.isInvalidated &&
        Date.now() - state.dataUpdatedAt < staleTime;
      if (isFresh) return;
    }
    await refetch();
  }, [queryClient, queryKey, refetch, staleTime]);

  const items = isError ? [] : (data?.items ?? []);
  const total = isError ? 0 : (data?.total ?? 0);
  const rawError =
    error instanceof Error && error.message ? error.message : failure;
  const errorMessage = isError ? rawError : null;

  return { items, total, loading: isFetching, error: errorMessage, load };
};
