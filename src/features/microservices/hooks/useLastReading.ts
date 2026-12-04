import type { ResponseModel } from "@variamosple/variamos-components";
import { useEffect, useState } from "react";

interface Reading<T> {
  data: T;
  // The list refresh it came with, the "now" of its relative times
  readAt: Date;
}

/**
 * A state read again with the list. A reading that fails keeps the last
 * value read, and says so: an alert that vanished when its reading failed
 * looked like a problem solved (FEA-15).
 */
export const useLastReading = <T>(
  read: () => Promise<ResponseModel<T>>,
  refreshedAt: Date,
) => {
  const [reading, setReading] = useState<Reading<T> | null>(null);
  const [failed, setFailed] = useState(false);
  const refreshedAtMs = refreshedAt.getTime();

  useEffect(() => {
    let current = true;
    void read().then((response) => {
      if (!current) return;
      if (response.errorCode || response.data === undefined) {
        setFailed(true);
        return;
      }
      setFailed(false);
      setReading({ data: response.data, readAt: new Date(refreshedAtMs) });
    });
    return () => {
      current = false;
    };
  }, [read, refreshedAtMs]);

  return { reading, failed };
};

/** Said after a value the last reading could not refresh. */
export const notReadAgainSince = (readAt: Date): string =>
  `State not read again since ${readAt.toLocaleTimeString()}: the last reading failed.`;
