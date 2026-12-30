import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { getMyPreferences } from "@/shared/api/PreferencesRepository";
import { queryKeys } from "@/shared/api/queryKeys";
import { browserTimeZone, isKnownTimeZone } from "@/shared/domain/TimeZone";
import { unwrapQueryResponse } from "@/shared/infrastructure/queryClient";

const normalizeZone = (zone: string | null | undefined): string | null =>
  zone && isKnownTimeZone(zone) ? zone : null;

/**
 * The time zone to show times in: the one chosen in "My account", else the
 * browser's. Cached with infinite freshness in the query client so preferences
 * are fetched once per session instead of on every mount, while still retrying
 * on a later mount after a transient failure. `isRead` tells when the choice is
 * known, or its read failed: a page that asks the server in this zone waits
 * for it.
 */
export const useTimeZone = () => {
  const queryClient = useQueryClient();
  const { data, isSuccess, isError } = useQuery({
    queryKey: queryKeys.preferences.timeZone(),
    queryFn: async ({ signal }) => {
      const response = unwrapQueryResponse(
        await getMyPreferences(signal),
        "Your preferences could not be loaded.",
      );
      return normalizeZone(response.data?.timeZone);
    },
    staleTime: Number.POSITIVE_INFINITY,
  });

  const setChosen = useCallback(
    (zone: string | null) => {
      queryClient.setQueryData<string | null>(
        queryKeys.preferences.timeZone(),
        normalizeZone(zone),
      );
    },
    [queryClient],
  );

  const chosen = data ?? null;
  const isRead = isSuccess || isError;

  return {
    timeZone: chosen ?? browserTimeZone(),
    chosen,
    setChosen,
    isRead,
  };
};
