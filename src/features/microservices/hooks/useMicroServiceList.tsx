import type { ResponseModel } from "@variamosple/variamos-components";
import { useCallback, useMemo, useState } from "react";
import { queryKeys } from "@/shared/api/queryKeys";
import { readPage, useListQueryState } from "@/shared/hooks/useListQueryState";
import { usePagedList } from "@/shared/hooks/usePagedList";
import {
  queryMicroServices,
  triggerMicroServicesCheck,
} from "../api/MicroServiceRepository";
import type { MicroService } from "../domain/Entity/MicroService";
import { MicroServiceFilter } from "../domain/Entity/MicroServiceFilter";
import { useServiceActions } from "./useServiceActions";

// The page shown by the address
const microServicesFromParams = (params: URLSearchParams) =>
  new MicroServiceFilter(undefined, readPage(params));

// The page reloads every 30 s unless the operator turns it off
const DEFAULT_REFRESH_INTERVAL_MS = 30_000;

// The start, restart and stop confirmations, and the service each is about
const useServiceDialogs = () => {
  const [showStart, setShowStart] = useState(false);
  const [showRestart, setShowRestart] = useState(false);
  const [showStop, setShowStop] = useState(false);
  const [toStartMicroService, setToStartMicroService] =
    useState<MicroService>();
  const [toRestartMicroService, setToRestartMicroService] =
    useState<MicroService>();
  const [toStopMicroService, setToStopMicroService] = useState<MicroService>();

  return {
    showStart,
    setShowStart,
    showRestart,
    setShowRestart,
    showStop,
    setShowStop,
    toStartMicroService,
    setToStartMicroService,
    toRestartMicroService,
    setToRestartMicroService,
    toStopMicroService,
    setToStopMicroService,
    setToDeleteMicroService: setToStopMicroService,
    onMicroServiceStart: (microService: MicroService) => {
      setToStartMicroService(microService);
      setShowStart(true);
    },
    onMicroServiceRestart: (microService: MicroService) => {
      setToRestartMicroService(microService);
      setShowRestart(true);
    },
    onMicroServiceStop: (microService: MicroService) => {
      setToStopMicroService(microService);
      setShowStop(true);
    },
  };
};

interface ShownPage {
  loadData: (
    filter: MicroServiceFilter,
  ) => Promise<ResponseModel<MicroService[]>>;
  filter: MicroServiceFilter | null;
  initialFilter: MicroServiceFilter;
  dataUpdatedAt: number;
}

// Manual refresh and last successful reading timestamp; periodic tab-aware
// polling is driven directly by React Query's `refetchInterval`.
const useRefresh = (page: ShownPage) => {
  const { loadData, filter, initialFilter, dataUpdatedAt } = page;
  const [initialDate] = useState(() => new Date());
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const lastRefreshedAt = useMemo(
    () => (dataUpdatedAt > 0 ? new Date(dataUpdatedAt) : initialDate),
    [dataUpdatedAt, initialDate],
  );

  const refreshList = useCallback(
    (triggerCheck = false) => {
      setIsRefreshing(true);
      const preAction = triggerCheck
        ? triggerMicroServicesCheck().catch(() => undefined)
        : Promise.resolve();

      return preAction
        .then(() => loadData(filter ?? initialFilter))
        .then(() => undefined)
        .finally(() => {
          setIsRefreshing(false);
        });
    },
    [loadData, filter, initialFilter],
  );

  return {
    lastRefreshedAt,
    refreshList,
    isRefreshing,
  };
};

export const useMicroServiceList = (
  initialRefreshInterval: number = DEFAULT_REFRESH_INTERVAL_MS,
) => {
  const dialogs = useServiceDialogs();
  const [initialFilter] = useState(() => new MicroServiceFilter());
  const [refreshInterval, setRefreshInterval] = useState<number>(
    initialRefreshInterval,
  );

  const {
    data: microServices,
    currentPage,
    loadData,
    filter,
    totalPages,
    onPageChange,
    dataUpdatedAt,
    listState,
  } = usePagedList<MicroServiceFilter, MicroService>({
    queryFunction: queryMicroServices,
    initialFilter,
    queryKeyPrefix: queryKeys.microservices.listAll,
    staleTime: 0,
    refetchInterval: refreshInterval > 0 ? refreshInterval : false,
  });

  useListQueryState({ filter, currentPage, loadData }, microServicesFromParams);
  const refresh = useRefresh({
    loadData,
    filter,
    initialFilter,
    dataUpdatedAt,
  });
  const actions = useServiceActions(microServices, refresh.refreshList);

  return {
    listState,
    ...dialogs,
    microServices,
    currentPage,
    totalPages,
    onPageChange,
    ...actions,
    refreshInterval,
    setRefreshInterval,
    ...refresh,
  };
};
