import { useCallback, useEffect, useState } from "react";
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
  // Whether the parameters were read: a failed reading is not "no
  // parameters", and adding one before would overwrite an unseen key (FEA-19)
  const [loaded, setLoaded] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Shared by the edit and the addition of a parameter
  const [saveError, setSaveError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    void Promise.all([
      getMicroServiceConfigurations(serviceName),
      getMicroServiceAuditLogs(serviceName),
    ])
      .then(([configRes, auditRes]) => {
        if (configRes.errorCode || !configRes.data) {
          setLoadError("The parameters of this service cannot be read.");
        } else {
          setConfigs(configRes.data);
          setLoaded(true);
        }
        if (auditRes.data) setAuditLogs(auditRes.data);
      })
      .finally(() => setLoading(false));
  }, [serviceName]);

  useEffect(() => {
    if (show && serviceName) load();
  }, [show, serviceName, load]);

  // Read again after each change, which it records
  const refreshAudit = async () => {
    const auditRes = await getMicroServiceAuditLogs(serviceName);
    if (auditRes.data) setAuditLogs(auditRes.data);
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
