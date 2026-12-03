import {
  type ResponseModel,
  usePaginatedQuery,
} from "@variamosple/variamos-components";
import { useCallback, useEffect, useMemo } from "react";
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

// The same filter on another page, with its class kept
const onPage = <Filter extends PagedModel>(
  filter: Filter,
  page: number,
): Filter => {
  const copy: Filter = Object.create(Object.getPrototypeOf(filter));
  return Object.assign(copy, filter, { pageNumber: page });
};

/**
 * The last page that exists, when the page read is past it: after the only
 * item of the last page was deleted, the list answers an empty page and a
 * count of the items before it (FEB-05). Null when the page is right.
 */
const pageToFallBackTo = (
  page: number,
  pageSize: number,
  itemCount: number,
  totalCount: number,
): number | null => {
  if (page <= 1 || itemCount > 0 || totalCount <= 0) return null;
  const lastPage = Math.ceil(totalCount / pageSize);
  return lastPage < page ? lastPage : null;
};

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
  // A mocked library hook may leave them out
  const error = paged.error ?? null;
  const itemCount = paged.data?.length ?? 0;
  const totalItems = paged.totalItems ?? 0;

  // A page emptied by a deletion: show the last page that still has items
  useEffect(() => {
    if (isLoading || error !== null || !filter) return;
    const page = pageToFallBackTo(
      filter.pageNumber,
      filter.pageSize,
      itemCount,
      totalItems,
    );
    if (page !== null) {
      void loadData(onPage(filter, page));
    }
  }, [isLoading, error, filter, itemCount, totalItems, loadData]);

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
