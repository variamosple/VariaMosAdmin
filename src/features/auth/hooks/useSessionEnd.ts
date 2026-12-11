import { useSyncExternalStore } from "react";
import {
  SESSION_END_MESSAGES,
  sessionEndReason,
  subscribeSessionEnd,
} from "../domain/SessionEnd";

/**
 * The message of the sign-in page about the session the admin ended
 * (EV-163), or undefined. Reading it sends no request: the page shows it,
 * and only the session checks that already run can change it.
 */
export const useSessionEndMessage = (): string | undefined => {
  const reason = useSyncExternalStore(subscribeSessionEnd, sessionEndReason);
  return reason ? SESSION_END_MESSAGES[reason] : undefined;
};
