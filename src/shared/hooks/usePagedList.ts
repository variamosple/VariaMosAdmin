import {
  type ResponseModel,
  usePaginatedQuery,
} from "@variamosple/variamos-components";
import { useCallback, useMemo } from "react";
import { SYSTEM_ERROR_MESSAGE } from "@/shared/api/errorMessages";
import type { PagedModel } from "@/shared/domain/Entity/PagedModel";

/** What a list table needs to tell loading, failure and emptiness apart. */
export interface ListState {
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  // A search or a filter is applied: an empty list means "no match"
  isFiltered: boolean;
}

const PAGING_KEYS = new Set(["pageNumber", "pageSize"]);

// No filter yet is undefined at the first render, null after a reset
const isFilterApplied = (filter: object | null | undefined) =>
  filter !== null &&
  filter !== undefined &&
  Object.entries(filter).some(
    ([key, value]) =>
      !PAGING_KEYS.has(key) &&
      value !== undefined &&
      value !== null &&
      value !== "",
  );

/**
 * usePaginatedQuery, plus a retry of the last load and the state a list
 * table reads (UX-23). The error is the library's (0.14): that of the
 * latest request only, never of a slower one answered after it (FRS-06).
 * The query function must be stable (a module function): it is a
 * dependency.
 */
export const usePagedList = <Filter extends PagedModel, Item>({
  queryFunction,
  initialFilter,
}: {
  queryFunction: (filter: Filter) => Promise<ResponseModel<Item[]>>;
  initialFilter: Filter;
}) => {
  // A failure without a message gets the one of the admin, not the
  // library's
  const query = useCallback(
    (nextFilter: Filter) =>
      queryFunction(nextFilter).then((response) => {
        if (response.errorCode && !response.message) {
          response.message = SYSTEM_ERROR_MESSAGE;
        }
        return response;
      }),
    [queryFunction],
  );
  const paged = usePaginatedQuery<Filter, Item>({
    queryFunction: query,
    initialFilter,
  });
  const { filter, loadData, isLoading } = paged;
  // A mocked library hook may leave it out
  const error = paged.error ?? null;

  const onRetry = useCallback(() => {
    if (filter) {
      void loadData(filter);
    }
  }, [filter, loadData]);

  const listState: ListState = useMemo(
    () => ({
      isLoading,
      error,
      onRetry,
      isFiltered: isFilterApplied(filter),
    }),
    [isLoading, error, onRetry, filter],
  );

  return { ...paged, listState };
};
