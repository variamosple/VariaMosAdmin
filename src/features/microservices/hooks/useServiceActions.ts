import type { ResponseModel } from "@variamosple/variamos-components";
import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/shared/context/ToastContext";
import {
  queryMicroServices,
  restartMicroservice,
  startMicroservice,
  stopMicroservice,
  triggerMicroServicesCheck,
} from "../api/MicroServiceRepository";
import {
  type ActionReceipt,
  FOLLOW_UP_POLL_MS,
  FOLLOW_UP_TIMEOUT_MS,
  type FollowUp,
  type FollowUpStep,
  followUpOutcome,
  isWaitingForService,
  serviceKeyOf,
} from "../domain/actionFollowUp";
import type { MicroService } from "../domain/Entity/MicroService";
import { MicroServiceFilter } from "../domain/Entity/MicroServiceFilter";

const nameOf = (microService: MicroService) =>
  microService.displayName || microService.serviceName;

type SetFollowUp = (serviceKey: string, followUp: FollowUp | undefined) => void;
type ServicesByKey = Record<string, MicroService>;

// A followed service as listed when read by its name: the page on screen
// may not hold it, once the operator has moved to another page
const readByName = (serviceKey: string): Promise<MicroService | undefined> =>
  queryMicroServices(new MicroServiceFilter(serviceKey)).then((response) =>
    response.errorCode
      ? undefined
      : response.data?.find(
          (candidate) => serviceKeyOf(candidate) === serviceKey,
        ),
  );

interface PendingChecks {
  followUps: Record<string, FollowUp>;
  microServices: MicroService[] | undefined;
  refreshList: () => Promise<void>;
  setOffPage: (update: (current: ServicesByKey) => ServicesByKey) => void;
}

// While a start or a restart is pending, check that service again and
// reload the page every FOLLOW_UP_POLL_MS; a followed service the page does
// not hold is read by its name (FEA-12)
const usePendingChecks = ({
  followUps,
  microServices,
  refreshList,
  setOffPage,
}: PendingChecks) => {
  const shownRef = useRef(microServices);
  shownRef.current = microServices;
  const waitingKeys = Object.entries(followUps)
    .filter(([, followUp]) => isWaitingForService(followUp))
    .map(([serviceKey]) => serviceKey)
    .join(",");
  useEffect(() => {
    if (!waitingKeys) return;
    const keys = waitingKeys.split(",");
    const readOffPage = () =>
      Promise.all(
        keys
          .filter(
            (key) =>
              !shownRef.current?.some(
                (microService) => serviceKeyOf(microService) === key,
              ),
          )
          .map((key) =>
            readByName(key).then((microService) => {
              if (microService) {
                setOffPage((current) => ({ ...current, [key]: microService }));
              }
            }),
          ),
      );
    const timer = setInterval(() => {
      void Promise.all(
        keys.map((serviceKey) =>
          triggerMicroServicesCheck(serviceKey).catch(() => undefined),
        ),
      )
        .then(() => refreshList())
        .then(readOffPage)
        .catch(() => undefined);
    }, FOLLOW_UP_POLL_MS);
    return () => clearInterval(timer);
  }, [waitingKeys, refreshList, setOffPage]);
};

interface Settling {
  microServices: MicroService[] | undefined;
  offPage: ServicesByKey;
  followUps: Record<string, FollowUp>;
  setFollowUp: SetFollowUp;
}

// Settles the pending starts and restarts against the services listed
const useFollowUpOutcomes = ({
  microServices,
  offPage,
  followUps,
  setFollowUp,
}: Settling) => {
  const { pushToast } = useToast();
  useEffect(() => {
    const now = Date.now();
    for (const [serviceKey, followUp] of Object.entries(followUps)) {
      const microService =
        microServices?.find(
          (candidate) => serviceKeyOf(candidate) === serviceKey,
        ) ?? offPage[serviceKey];
      const outcome = followUpOutcome(followUp, microService, now);
      const name = microService ? nameOf(microService) : serviceKey;
      if (outcome === "running") {
        setFollowUp(serviceKey, undefined);
        pushToast({
          title: `${name} is running`,
          message: "Its health check answers again.",
          variant: "success",
        });
      } else if (outcome === "failed") {
        setFollowUp(serviceKey, { ...followUp, step: "failed" });
        pushToast({
          title: `${name} did not come back`,
          message: `No health check answered within ${FOLLOW_UP_TIMEOUT_MS / 1000} s. Look at its logs.`,
          variant: "danger",
        });
      }
    }
  }, [microServices, offPage, followUps, setFollowUp, pushToast]);
};

/** Start, restart and stop under way, by service key (EV-86 lot 3). */
export const useServiceActions = (
  microServices: MicroService[] | undefined,
  refreshList: () => Promise<void>,
) => {
  const { pushToast } = useToast();
  const [followUps, setFollowUps] = useState<Record<string, FollowUp>>({});
  const [offPage, setOffPage] = useState<ServicesByKey>({});

  const setFollowUp: SetFollowUp = useCallback(
    (serviceKey, followUp) =>
      setFollowUps((current) => {
        const { [serviceKey]: _previous, ...others } = current;
        return followUp ? { ...others, [serviceKey]: followUp } : others;
      }),
    [],
  );

  // The time of the server, on the follow-up of this action only: one the
  // time limit already ended, or a newer action, keeps its own
  const setActedAt = useCallback(
    (serviceKey: string, since: number, actedAt: number) =>
      setFollowUps((current) => {
        const followUp = current[serviceKey];
        return followUp?.since === since && isWaitingForService(followUp)
          ? { ...current, [serviceKey]: { ...followUp, actedAt } }
          : current;
      }),
    [],
  );

  /**
   * Runs a container action and follows it on the row: a stop ends with the
   * answer; a start or a restart waits for a check that finds the service
   * back, or fails after FOLLOW_UP_TIMEOUT_MS.
   */
  const performAction = (
    microService: MicroService,
    step: FollowUpStep,
    action: (serviceKey: string) => Promise<ResponseModel<ActionReceipt>>,
    verb: string,
  ) => {
    const serviceKey = serviceKeyOf(microService);
    const name = nameOf(microService);
    const since = Date.now();
    setFollowUp(serviceKey, { step, since });
    setOffPage(({ [serviceKey]: _previous, ...others }) => others);
    return action(serviceKey).then((response) => {
      if (response.errorCode) {
        setFollowUp(serviceKey, undefined);
        pushToast({
          title: `${name} could not be ${verb}`,
          message: response.message || "The action failed.",
          variant: "danger",
        });
        return response;
      }
      if (step === "stopping") {
        setFollowUp(serviceKey, undefined);
        pushToast({
          title: `${name} stopped`,
          message: "The container is stopped.",
          variant: "success",
        });
      } else {
        // An older server does not say when it acted: the browser's time
        setActedAt(serviceKey, since, response.data?.actedAt ?? since);
      }
      // The pending service is checked again on its own, below
      void refreshList();
      return response;
    });
  };

  usePendingChecks({ followUps, microServices, refreshList, setOffPage });
  useFollowUpOutcomes({ microServices, offPage, followUps, setFollowUp });

  return {
    followUps,
    performMicroSerViceStart: (microService: MicroService) =>
      performAction(microService, "starting", startMicroservice, "started"),
    performMicroSerViceRestart: (microService: MicroService) =>
      performAction(
        microService,
        "restarting",
        restartMicroservice,
        "restarted",
      ),
    performMicroSerViceStop: (microService: MicroService) =>
      performAction(microService, "stopping", stopMicroservice, "stopped"),
  };
};
