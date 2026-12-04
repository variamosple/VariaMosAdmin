import type { ResponseModel } from "@variamosple/variamos-components";
import { useCallback, useEffect, useState } from "react";
import { readPage, useListQueryState } from "@/shared/hooks/useListQueryState";
import { usePagedList } from "@/shared/hooks/usePagedList";
import {
  queryMicroServices,
  triggerMicroServicesCheck,
} from "../api/MicroServiceRepository";
import type { MicroService } from "../domain/Entity/MicroService";
import { MicroServiceFilter } from "../domain/Entity/MicroServiceFilter";
import { useServiceActions } from "./useServiceActions";

// The page shown by the address (UX-26)
const microServicesFromParams = (params: URLSearchParams) =>
  new MicroServiceFilter(undefined, readPage(params));

// The page reloads every 30 s unless the operator turns it off (EV-86 lot 2)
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
}

// The page read again on demand, and every refreshInterval ms
const useRefresh = (page: ShownPage, initialRefreshInterval: number) => {
  const { loadData, filter, initialFilter } = page;
  const [refreshInterval, setRefreshInterval] = useState<number>(
    initialRefreshInterval,
  );
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date>(new Date());
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const refreshList = useCallback(
    (triggerCheck = false) => {
      setIsRefreshing(true);
      const preAction = triggerCheck
        ? triggerMicroServicesCheck().catch(() => undefined)
        : Promise.resolve();

      return (
        preAction
          // The page on screen, which the address may have chosen
          .then(() => loadData(filter ?? initialFilter))
          .then((response) => {
            // A failed reload leaves older statuses on screen
            if (!response?.errorCode) setLastRefreshedAt(new Date());
          })
          .finally(() => {
            setIsRefreshing(false);
          })
      );
    },
    [loadData, filter, initialFilter],
  );

  // Periodic Auto-refresh
  useEffect(() => {
    if (refreshInterval <= 0) return;

    const timer = setInterval(() => {
      void refreshList();
    }, refreshInterval);

    return () => clearInterval(timer);
  }, [refreshInterval, refreshList]);

  return {
    refreshInterval,
    setRefreshInterval,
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

  const {
    data: microServices,
    currentPage,
    loadData,
    filter,
    totalPages,
    onPageChange,
    listState,
  } = usePagedList<MicroServiceFilter, MicroService>({
    queryFunction: queryMicroServices,
    initialFilter,
  });

  useListQueryState({ filter, currentPage, loadData }, microServicesFromParams);
  const refresh = useRefresh(
    { loadData, filter, initialFilter },
    initialRefreshInterval,
  );
  const actions = useServiceActions(microServices, refresh.refreshList);

  return {
    listState,
    ...dialogs,
    microServices,
    currentPage,
    totalPages,
    onPageChange,
    ...actions,
    ...refresh,
  };
};
