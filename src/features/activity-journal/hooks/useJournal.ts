import type { ResponseModel } from "@variamosple/variamos-components";
import { useCallback, useEffect, useState } from "react";
import type { PagedModel } from "@/shared/domain/Entity/PagedModel";
import { usePagedList } from "@/shared/hooks/usePagedList";

const JOURNAL_FAILURE = "The journal could not be read.";

/**
 * One page of a journal at a time, reloaded on each search. The error is
 * shown in the page, since an empty journal and a failed read look alike.
 * Both arguments must be stable (module functions): they are dependencies.
 */
export const useJournal = <Filter extends PagedModel, Entry>(
  queryFunction: (
    filter: Filter,
    signal?: AbortSignal,
  ) => Promise<ResponseModel<Entry[]>>,
  initialFilter: () => Filter,
  queryKeyPrefix?: readonly string[],
) => {
  const [defaultFilter] = useState(initialFilter);
  const query = useCallback(
    (filter: Filter, signal?: AbortSignal) =>
      queryFunction(filter, signal).then((response) => {
        if (response.errorCode && !response.message) {
          response.message = JOURNAL_FAILURE;
        }
        return response;
      }),
    [queryFunction],
  );
  const {
    data: entries,
    error,
    loadData,
    currentPage,
    totalPages,
    totalItems,
    isLoading,
    onPageChange,
  } = usePagedList<Filter, Entry>({
    queryFunction: query,
    initialFilter: defaultFilter,
    queryKeyPrefix,
    staleTime: 0,
  });

  const search = useCallback(
    (filter: Filter) => {
      void loadData(filter);
    },
    [loadData],
  );

  useEffect(() => {
    search(initialFilter());
  }, [search, initialFilter]);

  return {
    entries: error ? [] : entries,
    error: error ?? undefined,
    currentPage,
    totalPages,
    totalItems,
    isLoading,
    onPageChange,
    search,
  };
};
