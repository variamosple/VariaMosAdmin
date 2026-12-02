import { useEffect, useState } from "react";
import { getMyPreferences } from "@/shared/api/PreferencesRepository";
import { browserTimeZone, isKnownTimeZone } from "@/shared/domain/TimeZone";

/**
 * The time zone to show times in (EV-115 lot C): the one chosen in "My
 * account", else the browser's. Until the choice is read, or if it cannot
 * be, the browser's. `isRead` tells when the choice is known, or its read
 * failed: a page that asks the server in this zone waits for it (FEA-06).
 */
export const useTimeZone = () => {
  const [chosen, setChosen] = useState<string | null>(null);
  const [isRead, setIsRead] = useState(false);

  useEffect(() => {
    let current = true;
    // The repository turns every failure into an answer: nothing to catch
    void getMyPreferences().then((response) => {
      const zone = response.data?.timeZone ?? null;
      // A zone this browser does not know would fail every conversion
      if (!current) return;
      setChosen(zone && isKnownTimeZone(zone) ? zone : null);
      setIsRead(true);
    });
    return () => {
      current = false;
    };
  }, []);

  return {
    timeZone: chosen ?? browserTimeZone(),
    chosen,
    setChosen,
    isRead,
  };
};
