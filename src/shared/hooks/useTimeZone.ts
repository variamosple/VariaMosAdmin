import { useEffect, useSyncExternalStore } from "react";
import { getMyPreferences } from "@/shared/api/PreferencesRepository";
import { browserTimeZone, isKnownTimeZone } from "@/shared/domain/TimeZone";

interface TimeZoneSnapshot {
  chosen: string | null;
  isRead: boolean;
}

const INITIAL_SNAPSHOT: TimeZoneSnapshot = { chosen: null, isRead: false };

let snapshot: TimeZoneSnapshot = INITIAL_SNAPSHOT;
let loaded = false;
let fetching = false;
let generation = 0;
const listeners = new Set<() => void>();

const emit = () => {
  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const getSnapshot = (): TimeZoneSnapshot => snapshot;

const normalizeZone = (zone: string | null | undefined): string | null =>
  zone && isKnownTimeZone(zone) ? zone : null;

const setChosen = (zone: string | null) => {
  const next = normalizeZone(zone);
  loaded = true;
  if (snapshot.chosen === next && snapshot.isRead) return;
  snapshot = { chosen: next, isRead: true };
  emit();
};

const loadTimeZone = () => {
  if (loaded || fetching) return;
  const currentGeneration = generation;
  fetching = true;
  // The repository turns every failure into an answer: nothing to catch
  void getMyPreferences()
    .then((response) => {
      if (currentGeneration !== generation) return;
      // A zone this browser does not know would fail every conversion
      const zone = normalizeZone(response.data?.timeZone);
      // Only mark loaded on a successful answer so a later mount can retry
      // after a transient failure while still unblocking waiting screens now
      loaded = !response.errorCode;
      snapshot = { chosen: zone, isRead: true };
      emit();
    })
    .finally(() => {
      if (currentGeneration === generation) fetching = false;
    });
};

/** Clears the cached time zone (e.g. on sign-out or between tests). */
export const resetTimeZone = (): void => {
  generation += 1;
  loaded = false;
  fetching = false;
  snapshot = INITIAL_SNAPSHOT;
  emit();
};

/**
 * The time zone to show times in: the one chosen in "My account", else the
 * browser's. Shared across screens via an external store so preferences are
 * fetched once instead of on every mount. `isRead` tells when the choice is
 * known, or its read failed: a page that asks the server in this zone waits
 * for it.
 */
export const useTimeZone = () => {
  const { chosen, isRead } = useSyncExternalStore(subscribe, getSnapshot);

  useEffect(() => {
    loadTimeZone();
  }, []);

  return {
    timeZone: chosen ?? browserTimeZone(),
    chosen,
    setChosen,
    isRead,
  };
};
