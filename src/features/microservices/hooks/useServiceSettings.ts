import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type SetStateAction, useCallback, useState } from "react";
import { queryKeys } from "@/shared/api/queryKeys";
import {
  ApiQueryError,
  unwrapQueryResponse,
} from "@/shared/infrastructure/queryClient";
import {
  getMicroServiceAuditLogs,
  getMicroServiceConfigurations,
} from "../api/MicroServiceRepository";
import type {
  MicroServiceAuditEntry,
  MicroServiceConfigItem,
} from "../domain/Entity/MicroService";

const CONFIG_LOAD_ERROR = "The parameters of this service cannot be read.";

/**
 * The parameters and the audit trail of a service, isolated strictly by
 * `serviceName` in the query cache so switching services or encountering a
 * failed read can never display another service's configuration.
 */
export const useServiceSettings = (show: boolean, serviceName: string) => {
  const queryClient = useQueryClient();
  const enabled = show && Boolean(serviceName);
  const activeScope = enabled ? serviceName : "";
  const [scopedSaveError, setScopedSaveError] = useState<{
    scope: string;
    message: string | null;
  }>({ scope: "", message: null });

  const setSaveError = useCallback(
    (message: string | null) => {
      setScopedSaveError({ scope: activeScope, message });
    },
    [activeScope],
  );
  const saveError =
    scopedSaveError.scope === activeScope ? scopedSaveError.message : null;

  const configsQuery = useQuery({
    queryKey: queryKeys.serviceSettings.configs(serviceName),
    queryFn: async ({ signal }) => {
      const response = unwrapQueryResponse(
        await getMicroServiceConfigurations(serviceName, signal),
        CONFIG_LOAD_ERROR,
      );
      if (!response.data) {
        throw new ApiQueryError(CONFIG_LOAD_ERROR, 500);
      }
      return response.data;
    },
    enabled,
    staleTime: 0,
  });

  const auditQuery = useQuery({
    queryKey: queryKeys.serviceSettings.auditLogs(serviceName),
    queryFn: async ({ signal }) => {
      const response = unwrapQueryResponse(
        await getMicroServiceAuditLogs(serviceName, 50, signal),
        "Unexpected error",
      );
      return response.data ?? [];
    },
    enabled,
    staleTime: 0,
  });

  const setConfigs = useCallback(
    (updater: SetStateAction<MicroServiceConfigItem[]>) => {
      if (!serviceName) return;
      queryClient.setQueryData<MicroServiceConfigItem[]>(
        queryKeys.serviceSettings.configs(serviceName),
        (previous = []) =>
          typeof updater === "function" ? updater(previous) : updater,
      );
    },
    [queryClient, serviceName],
  );

  const reload = useCallback(() => {
    if (!enabled) return;
    void configsQuery.refetch();
    void auditQuery.refetch();
  }, [enabled, configsQuery.refetch, auditQuery.refetch]);

  const refreshAudit = useCallback(async () => {
    if (!enabled) return;
    await auditQuery.refetch();
  }, [enabled, auditQuery.refetch]);

  const configs: MicroServiceConfigItem[] =
    enabled && configsQuery.isSuccess ? configsQuery.data : [];
  const auditLogs: MicroServiceAuditEntry[] =
    enabled && auditQuery.isSuccess ? auditQuery.data : [];
  const loading =
    enabled &&
    (configsQuery.isLoading ||
      auditQuery.isLoading ||
      (configsQuery.isFetching && !configsQuery.isSuccess));
  const loaded = enabled && configsQuery.isSuccess;
  const loadError = enabled && configsQuery.isError ? CONFIG_LOAD_ERROR : null;

  return {
    serviceName,
    configs,
    setConfigs,
    auditLogs,
    loading,
    loaded,
    loadError,
    reload,
    saveError,
    setSaveError,
    refreshAudit,
  };
};

export type ServiceSettings = ReturnType<typeof useServiceSettings>;
