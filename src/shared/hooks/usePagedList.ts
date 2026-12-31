import {
  focusManager,
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ResponseModel } from "@variamosple/variamos-components";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { SYSTEM_ERROR_MESSAGE } from "@/shared/api/errorMessages";
import type { PagedModel } from "@/shared/domain/Entity/PagedModel";
import {
  ApiQueryError,
  unwrapQueryResponse,
} from "@/shared/infrastructure/queryClient";

/** What a list table needs to tell loading, failure and emptiness apart. */
export interface ListState {
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  // A search or a filter is applied: an empty list means "no match"
  isFiltered: boolean;
}

export interface PagedQueryResult<Item> {
  items: Item[];
  totalItems: number;
  response: ResponseModel<Item[]>;
}

const PAGING_KEYS = new Set(["pageNumber", "pageSize"]);

/**
 * Normalizes a PagedModel filter into a plain serializable record so class
 * instances with identical active fields share the exact same query cache key.
 */
export const plainFilterOf = (
  filter: PagedModel,
): Record<string, string | number | boolean> => {
  const result: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(filter)) {
    if (value === undefined || value === null || value === "") continue;
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      result[key] = value;
    }
  }
  return result;
};

/** Executes a paginated repository query and unwraps errors for React Query. */
export const fetchPagedResponse = async <Filter extends PagedModel, Item>(
  queryFunction: (
    filter: Filter,
    signal?: AbortSignal,
  ) => Promise<ResponseModel<Item[]>>,
  filter: Filter,
  signal?: AbortSignal,
): Promise<PagedQueryResult<Item>> => {
  const response = await queryFunction(filter, signal);
  if (response.errorCode && !response.message) {
    response.message = SYSTEM_ERROR_MESSAGE;
  }
  unwrapQueryResponse(response, SYSTEM_ERROR_MESSAGE);
  return {
    items: response.data ?? [],
    totalItems: response.totalCount ?? 0,
    response,
  };
};

// The same filter on another page, with its class kept
const onPage = <Filter extends PagedModel>(
  filter: Filter,
  page: number,
): Filter => {
  const copy: Filter = Object.create(Object.getPrototypeOf(filter));
  return Object.assign(copy, filter, { pageNumber: page });
};

const pageCountOf = (totalItems: number, pageSize: number): number => {
  if (totalItems <= 0) return 0;
  return pageSize > 0 ? Math.ceil(totalItems / pageSize) : 1;
};

/**
 * The last page that exists, when the page read is past it: after the only
 * item of the last page was deleted, the list answers an empty page and a
 * count of the items before it. Null when the page is right.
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

const errorResponseFrom = <Item>(
  error: Error | null,
): ResponseModel<Item[]> => {
  if (error instanceof ApiQueryError) {
    return new ResponseModel<Item[]>("error").withError(
      typeof error.errorCode === "number" ? error.errorCode : 500,
      error.message,
    );
  }
  return new ResponseModel<Item[]>("error").withError(
    500,
    error?.message || SYSTEM_ERROR_MESSAGE,
  );
};

const messageOfError = (error: Error | null): string =>
  error instanceof Error && error.message
    ? error.message
    : SYSTEM_ERROR_MESSAGE;

const useEmptyPageFallback = <Filter extends PagedModel, Item>({
  filter,
  isReady,
  itemCount,
  totalItems,
  loadData,
}: {
  filter: Filter | null;
  isReady: boolean;
  itemCount: number;
  totalItems: number;
  loadData: (nextFilter: Filter) => Promise<ResponseModel<Item[]>>;
}) => {
  useEffect(() => {
    if (!isReady || !filter) return;
    const page = pageToFallBackTo(
      filter.pageNumber,
      filter.pageSize,
      itemCount,
      totalItems,
    );
    if (page !== null) void loadData(onPage(filter, page));
  }, [isReady, filter, itemCount, totalItems, loadData]);
};

const useVisiblePolling = (
  isActive: boolean,
  intervalMs: number | false | undefined,
  onTick: () => void,
) => {
  const tickRef = useRef(onTick);
  tickRef.current = onTick;

  useEffect(() => {
    if (!isActive || !intervalMs || intervalMs <= 0) return;
    const id = window.setInterval(() => {
      if (focusManager.isFocused()) tickRef.current();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isActive, intervalMs]);
};

const sameFilter = (current: PagedModel | null, next: PagedModel): boolean =>
  current !== null &&
  JSON.stringify(plainFilterOf(current)) ===
    JSON.stringify(plainFilterOf(next));

const idlePagedResult = <Item>(): PagedQueryResult<Item> => ({
  items: [],
  totalItems: 0,
  response: new ResponseModel<Item[]>("idle"),
});

export interface UsePagedListOptions<Filter extends PagedModel, Item> {
  queryFunction: (
    filter: Filter,
    signal?: AbortSignal,
  ) => Promise<ResponseModel<Item[]>>;
  initialFilter: Filter;
  /** Stable query key prefix enabling shared caching, invalidation, and prefetching. */
  queryKeyPrefix?: readonly string[];
  /** Freshness window override in ms. */
  staleTime?: number;
  /** Tab-aware polling interval in ms (`false` or `0` disables). */
  refetchInterval?: number | false;
}

/**
 * Paginated list query backed by React Query with `keepPreviousData`,
 * `AbortSignal` cancellation, automatic empty-last-page fallback, and
 * retention of previously loaded rows when a background refetch fails.
 */
export const usePagedList = <Filter extends PagedModel, Item>({
  queryFunction,
  initialFilter,
  queryKeyPrefix,
  staleTime,
  refetchInterval,
}: UsePagedListOptions<Filter, Item>) => {
  const instanceId = useId();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter | null>(null);
  const filterRef = useRef<Filter | null>(null);

  const prefix = useMemo(
    () => queryKeyPrefix ?? (["paged-list", instanceId] as const),
    [queryKeyPrefix, instanceId],
  );
  const keyOf = useCallback(
    (target: Filter) => [...prefix, plainFilterOf(target)] as const,
    [prefix],
  );
  const activeKey = useMemo(
    () => (filter ? keyOf(filter) : ([...prefix, "idle"] as const)),
    [filter, keyOf, prefix],
  );

  // loadData drives fetches via queryClient.fetchQuery while useQuery observes
  // the cache key, keeps previous rows across pages, and backs tab-aware polling.
  const query = useQuery<PagedQueryResult<Item>>({
    queryKey: activeKey,
    queryFn: ({ signal }) =>
      filter
        ? fetchPagedResponse(queryFunction, filter, signal)
        : Promise.resolve(idlePagedResult<Item>()),
    enabled: false,
    placeholderData: keepPreviousData,
    staleTime,
  });

  useVisiblePolling(filter !== null, refetchInterval, () => {
    void query.refetch();
  });

  const loadData = useCallback(
    async (nextFilter: Filter): Promise<ResponseModel<Item[]>> => {
      const reload = sameFilter(filterRef.current, nextFilter);
      filterRef.current = nextFilter;
      setFilter(nextFilter);
      try {
        const result = await queryClient.fetchQuery({
          queryKey: keyOf(nextFilter),
          queryFn: ({ signal }) =>
            fetchPagedResponse(queryFunction, nextFilter, signal),
          staleTime: reload ? 0 : staleTime,
        });
        return result.response;
      } catch (err) {
        return errorResponseFrom<Item>(err instanceof Error ? err : null);
      }
    },
    [keyOf, queryClient, queryFunction, staleTime],
  );

  const onPageChange = useCallback(
    (page: number) => {
      if (filterRef.current) void loadData(onPage(filterRef.current, page));
    },
    [loadData],
  );
  const onRetry = useCallback(() => {
    if (filterRef.current) void loadData(filterRef.current);
  }, [loadData]);

  const data = query.data?.items ?? [];
  const totalItems = query.data?.totalItems ?? 0;
  const isLoading = filter !== null && query.isFetching;
  const error = query.isError ? messageOfError(query.error) : null;

  useEmptyPageFallback({
    filter,
    isReady: !isLoading && error === null && !query.isPlaceholderData,
    itemCount: data.length,
    totalItems,
    loadData,
  });

  const listState: ListState = useMemo(
    () => ({ isLoading, error, onRetry, isFiltered: isFilterApplied(filter) }),
    [isLoading, error, onRetry, filter],
  );

  return {
    data,
    loadData,
    filter,
    currentPage: filter?.pageNumber || 1,
    totalItems,
    totalPages: query.data
      ? pageCountOf(totalItems, filter?.pageSize ?? initialFilter.pageSize)
      : 1,
    isLoading,
    error,
    onPageChange,
    dataUpdatedAt: query.dataUpdatedAt,
    isRefetchError: query.isRefetchError,
    listState,
  };
};
