import { useCallback, useEffect, useRef, useState } from "react";
import {
  getMicroServiceAuditLogs,
  getMicroServiceConfigurations,
} from "../api/MicroServiceRepository";
import type {
  MicroServiceAuditEntry,
  MicroServiceConfigItem,
} from "../domain/Entity/MicroService";

/** The parameters and the audit trail of a service, read when shown. */
export const useServiceSettings = (show: boolean, serviceName: string) => {
  const [configs, setConfigs] = useState<MicroServiceConfigItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<MicroServiceAuditEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  // Whether the parameters were read for the active service: a failed read
  // must never leave another service's parameters editable under the new title
  const [loaded, setLoaded] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Shared by the edit and the addition of a parameter
  const [saveError, setSaveError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const load = useCallback(() => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setLoadError(null);
    void Promise.all([
      getMicroServiceConfigurations(serviceName),
      getMicroServiceAuditLogs(serviceName),
    ])
      .then(([configRes, auditRes]) => {
        if (requestId !== requestIdRef.current) return;
        if (configRes.errorCode || !configRes.data) {
          setConfigs([]);
          setLoaded(false);
          setLoadError("The parameters of this service cannot be read.");
        } else {
          setConfigs(configRes.data);
          setLoaded(true);
        }
        if (auditRes.data) setAuditLogs(auditRes.data);
      })
      .finally(() => {
        if (requestId === requestIdRef.current) {
          setLoading(false);
        }
      });
  }, [serviceName]);

  useEffect(() => {
    // Reset state whenever the modal closes or targets a different service
    // so stale configurations cannot bleed across services
    requestIdRef.current += 1;
    setConfigs([]);
    setAuditLogs([]);
    setLoaded(false);
    setLoadError(null);
    setSaveError(null);
    setLoading(false);

    if (show && serviceName) {
      load();
    }

    return () => {
      requestIdRef.current += 1;
    };
  }, [show, serviceName, load]);

  // Read again after each change, ignoring stale responses if the modal
  // closed or switched service while the audit request was in flight
  const refreshAudit = async () => {
    const requestId = requestIdRef.current;
    const auditRes = await getMicroServiceAuditLogs(serviceName);
    if (requestId === requestIdRef.current && auditRes.data) {
      setAuditLogs(auditRes.data);
    }
  };

  return {
    serviceName,
    configs,
    setConfigs,
    auditLogs,
    loading,
    loaded,
    loadError,
    reload: load,
    saveError,
    setSaveError,
    refreshAudit,
  };
};

export type ServiceSettings = ReturnType<typeof useServiceSettings>;
